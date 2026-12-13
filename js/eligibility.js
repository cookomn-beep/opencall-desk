// Pure eligibility and deadline rules. No DOM here, so the page, the agent actions and
// the tests share one copy of every rule.
import { CALLS, VERIFIED_ON } from "./calls-data.js";

const ALIASES = {
  "hk": "Hong Kong", "hong kong sar": "Hong Kong", "hksar": "Hong Kong",
  "usa": "United States", "us": "United States", "u.s.": "United States", "united states of america": "United States", "america": "United States",
  "uk": "United Kingdom", "great britain": "United Kingdom", "britain": "United Kingdom", "england": "United Kingdom", "scotland": "United Kingdom", "wales": "United Kingdom", "northern ireland": "United Kingdom",
  "turkey": "Turkiye", "türkiye": "Turkiye",
  "czech republic": "Czechia", "holland": "Netherlands", "the netherlands": "Netherlands",
  "burma": "Myanmar", "dprk": "North Korea", "south korea": "South Korea", "korea": "South Korea", "republic of korea": "South Korea",
  "russian federation": "Russia", "québec": "Quebec", "quebec, canada": "Quebec", "province of quebec": "Quebec",
  "mainland china": "China", "prc": "China", "people's republic of china": "China",
  "moldova, republic of": "Moldova", "republic of moldova": "Moldova", "uae": "United Arab Emirates",
};

// Places a visitor may name that appear in no rule but are common, so the checker can
// say "recognised, not excluded" instead of "unknown".
const OTHER_KNOWN = ["Hong Kong","China","Macau","Taiwan","Singapore","Malaysia","India","Pakistan","Bangladesh","Sri Lanka","Nepal","Japan","South Korea","Philippines","Indonesia","Vietnam","Thailand","Australia","New Zealand","Nigeria","Kenya","Ghana","Egypt","South Africa","Morocco","Mexico","Argentina","Chile","Colombia","Peru","United Arab Emirates","Saudi Arabia","Israel"];

/**
 * Normalise a place name the visitor typed.
 *
 * :param text: The place as typed.
 * :return: The canonical name, or null when the text is empty.
 */
export function canonicalPlace(text) {
  const raw = String(text || "").trim().replace(/\s+/g, " ");
  if (!raw) {
    return null;
  }
  const lower = raw.toLowerCase();
  if (ALIASES[lower]) {
    return ALIASES[lower];
  }
  for (const name of knownPlaces()) {
    if (name.toLowerCase() === lower) {
      return name;
    }
  }
  return raw;
}

/**
 * Every place name this desk recognises: those named in any rule, plus common ones.
 *
 * :return: Sorted unique names.
 */
export function knownPlaces() {
  const names = new Set(OTHER_KNOWN);
  for (const call of CALLS) {
    for (const name of call.who.excluded || []) names.add(name);
    for (const name of call.who.residentsOf || []) names.add(name);
  }
  return [...names].sort();
}

/**
 * Check a visitor profile against the rules of one call.
 *
 * :param call: A call from CALLS.
 * :param profile: {residence, age, studentStatus} already validated.
 * :param now: The current Date.
 * :return: {id, name, verdict, open, reasons, deadlineUtc, rulesUrl}. verdict is
 *   "eligible", "not_eligible" or "check_rules".
 */
export function checkCall(call, profile, now) {
  const reasons = [];
  let verdict = "eligible";
  const lower = (v) => (v === "check_rules" && verdict === "eligible") ? "check_rules" : verdict;
  const fail = (why) => { verdict = "not_eligible"; reasons.push(why); };
  const unsure = (why) => { if (verdict !== "not_eligible") verdict = "check_rules"; reasons.push(why); };
  const place = canonicalPlace(profile.residence);
  const known = knownPlaces().includes(place);
  const who = call.who;

  if (who.residentsOf) {
    if (who.excluded.includes(place)) {
      fail(place + " is excluded by the rules.");
    } else if (who.residentsOf.includes(place)) {
      reasons.push(place + " is on the list of eligible countries.");
    } else {
      fail("Only residents of a listed set of countries can enter, and " + place + " is not on it.");
    }
  } else if (who.excluded.includes(place)) {
    fail("Residents of " + place + " are excluded by the rules.");
  } else if (!known) {
    unsure("This desk does not recognise \"" + place + "\". The rules exclude " + (who.excluded.length ? who.excluded.join(", ") : "no named places") + (who.sanctionsClause ? ", plus places under comprehensive US sanctions" : "") + ".");
  } else {
    reasons.push(place + " is not on the excluded list" + (who.sanctionsClause ? " (the rules also exclude places under comprehensive US sanctions)." : "."));
  }

  const age = profile.age;
  if (typeof who.age === "number") {
    if (age < who.age) fail("You must be at least " + who.age + ".");
  } else if (who.age === "majority") {
    if (age < 18) fail("You must be at least the age of majority where you live.");
    else if (age < 21) unsure("You must be the age of majority where you live; at " + age + " check the age of majority in your place.");
  } else if (who.age && typeof who.age === "object") {
    if (age < who.age.min || age > who.age.max) fail("Only ages " + who.age.min + " to " + who.age.max + " can enter.");
  }

  const s = profile.studentStatus;
  if (who.students === "only" && s === "not_student") fail("Students only.");
  if (who.students === "high_school_only" && s !== "high_school_student") fail("High school students (grades 9 to 12) only.");
  if (who.students === "conflicting" && s === "not_student") unsure(who.conflictNote);
  if (who.teamNote) reasons.push(who.teamNote);

  const open = Date.parse(call.deadlineUtc) > now.getTime();
  if (!open) reasons.push("The deadline has passed.");
  void lower;
  return { id: call.id, name: call.name, verdict: verdict, open: open, reasons: reasons, deadlineUtc: call.deadlineUtc, rulesUrl: call.rulesUrl };
}

/**
 * Validate a profile and check it against every call.
 *
 * :param args: {residence, age, studentStatus, includeClosed}.
 * :param now: The current Date.
 * :return: {ok: true, profile, results, verifiedOn} or {ok: false, reason, field}.
 */
export function checkAll(args, now) {
  const residence = String(args.residence || "").trim();
  if (!residence) return { ok: false, reason: "Say which country or region you live in.", field: "residence" };
  if (residence.length > 60) return { ok: false, reason: "The place name is too long.", field: "residence" };
  if (!Number.isInteger(args.age) || args.age < 10 || args.age > 120) return { ok: false, reason: "Give your age as a whole number from 10 to 120.", field: "age" };
  if (!["not_student", "university_student", "high_school_student"].includes(args.studentStatus)) return { ok: false, reason: "Choose a student status.", field: "studentStatus" };
  const profile = { residence: canonicalPlace(residence), age: args.age, studentStatus: args.studentStatus };
  const results = CALLS.map((call) => checkCall(call, profile, now)).filter((r) => args.includeClosed || r.open);
  const order = { eligible: 0, check_rules: 1, not_eligible: 2 };
  results.sort((a, b) => order[a.verdict] - order[b.verdict] || Date.parse(a.deadlineUtc) - Date.parse(b.deadlineUtc));
  return { ok: true, profile: profile, recognisedPlace: knownPlaces().includes(profile.residence), results: results, verifiedOn: VERIFIED_ON, note: "A triage aid, not legal advice. The official rules page decides." };
}

/**
 * Tell whether a string is an IANA time zone this browser knows.
 *
 * :param zone: The time zone name.
 * :return: True when Intl accepts it.
 */
export function isTimeZone(zone) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Format one instant in a time zone, as "2027-01-12 00:00 (Asia/Hong_Kong)".
 *
 * :param iso: The instant.
 * :param zone: The IANA time zone.
 * :return: The formatted text.
 */
export function formatIn(iso, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return parts.year + "-" + parts.month + "-" + parts.day + " " + parts.hour + ":" + parts.minute + " (" + zone + ")";
}

/**
 * List the deadlines of open calls in a time zone, soonest first.
 *
 * :param zone: The IANA time zone.
 * :param now: The current Date.
 * :return: {ok: true, timeZone, deadlines} or {ok: false, reason, field}.
 */
export function deadlinesIn(zone, now) {
  if (!isTimeZone(zone)) return { ok: false, reason: "Unknown time zone. Use an IANA name such as Asia/Hong_Kong or Europe/London.", field: "timeZone" };
  const deadlines = CALLS.filter((c) => Date.parse(c.deadlineUtc) > now.getTime())
    .sort((a, b) => Date.parse(a.deadlineUtc) - Date.parse(b.deadlineUtc))
    .map((c) => ({ id: c.id, name: c.name, local: formatIn(c.deadlineUtc, zone), asWritten: c.deadlineAsWritten, hoursLeft: Math.floor((Date.parse(c.deadlineUtc) - now.getTime()) / 3600000) }));
  return { ok: true, timeZone: zone, deadlines: deadlines };
}
