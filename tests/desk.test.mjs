// Rule checks for OpenCall Desk's eligibility and deadline logic, and the page actions
// that wrap them. Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), "http://localhost:8080/");
globalThis.Option = StubOption;
const { App } = await import("../js/desk-page.js");
const { checkAll, deadlinesIn, canonicalPlace } = await import("../js/eligibility.js");
const { AssistantMount } = await import("../site.js");
const NOW = new Date("2026-12-14T00:00:00Z");
App.now = () => NOW;
const verdicts = (r) => Object.fromEntries(r.results.map((x) => [x.id, x.verdict]));

test("a Hong Kong adult who is not a student", () => {
  const v = verdicts(checkAll({ residence: "Hong Kong", age: 30, studentStatus: "not_student" }, NOW));
  for (const id of ["codegeist-2026", "open-agentic-web", "twilio-voice-ai", "cloud9-jetbrains", "dev-presage-round-two", "dev-sentry-agent-tracing"]) assert.equal(v[id], "eligible", id);
  assert.equal(v["pico-space-program"], "not_eligible");
  assert.equal(v["zyrelyx-2026"], "not_eligible");
  assert.equal(v["hackthefashion-2026"], "check_rules");
  assert.equal(v["hackout-2027"], "not_eligible");
  assert.equal(v["hackstead-winterfest"], "not_eligible");
});

test("aliases and allow-lists", () => {
  assert.equal(canonicalPlace(" hk "), "Hong Kong");
  assert.equal(canonicalPlace("turkey"), "Turkiye");
  const de = verdicts(checkAll({ residence: "germany", age: 25, studentStatus: "university_student" }, NOW));
  assert.equal(de["pico-space-program"], "eligible");
  assert.equal(de["zyrelyx-2026"], "eligible");
  const qc = verdicts(checkAll({ residence: "Quebec", age: 25, studentStatus: "not_student" }, NOW));
  assert.equal(qc["pico-space-program"], "not_eligible");
  assert.equal(qc["open-agentic-web"], "not_eligible");
  assert.equal(qc["dev-sentry-agent-tracing"], "eligible");
  const br = verdicts(checkAll({ residence: "Brazil", age: 25, studentStatus: "not_student" }, NOW));
  assert.equal(br["twilio-voice-ai"], "not_eligible");
  assert.equal(br["dev-presage-round-two"], "eligible");
  const ru = verdicts(checkAll({ residence: "Russia", age: 25, studentStatus: "not_student" }, NOW));
  assert.equal(ru["dev-presage-round-two"], "not_eligible");
});

test("ages, students and unknown places", () => {
  const teen = verdicts(checkAll({ residence: "Singapore", age: 16, studentStatus: "high_school_student" }, NOW));
  assert.equal(teen["hackout-2027"], "eligible");
  assert.equal(teen["hackstead-winterfest"], "eligible");
  assert.equal(teen["open-agentic-web"], "not_eligible");
  assert.equal(teen["dev-sentry-agent-tracing"], "not_eligible");
  const nineteen = verdicts(checkAll({ residence: "Japan", age: 19, studentStatus: "not_student" }, NOW));
  assert.equal(nineteen["open-agentic-web"], "check_rules");
  assert.equal(nineteen["dev-sentry-agent-tracing"], "eligible");
  const odd = checkAll({ residence: "Atlantis", age: 30, studentStatus: "not_student" }, NOW);
  assert.equal(odd.recognisedPlace, false);
  assert.equal(verdicts(odd)["open-agentic-web"], "check_rules");
  assert.equal(verdicts(odd)["pico-space-program"], "not_eligible");
});

test("bad input is refused", () => {
  assert.equal(checkAll({ residence: " ", age: 30, studentStatus: "not_student" }, NOW).field, "residence");
  assert.equal(checkAll({ residence: "x".repeat(61), age: 30, studentStatus: "not_student" }, NOW).field, "residence");
  assert.equal(checkAll({ residence: "x".repeat(60), age: 30, studentStatus: "not_student" }, NOW).ok, true);
  assert.equal(checkAll({ residence: "HK", age: 9, studentStatus: "not_student" }, NOW).field, "age");
  assert.equal(checkAll({ residence: "HK", age: 30, studentStatus: "retired" }, NOW).field, "studentStatus");
});

test("deadlines convert to the visitor's zone and closed calls drop out", () => {
  const hk = deadlinesIn("Asia/Hong_Kong", NOW);
  const cog = hk.deadlines.find((d) => d.id === "open-agentic-web");
  assert.equal(cog.local, "2027-01-12 00:00 (Asia/Hong_Kong)");
  assert.equal(cog.hoursLeft, 28 * 24 + 16);
  assert.equal(hk.deadlines.find((d) => d.id === "codegeist-2026").local, "2026-12-23 04:00 (Asia/Hong_Kong)");
  assert.equal(deadlinesIn("America/Los_Angeles", NOW).deadlines.find((d) => d.id === "twilio-voice-ai").local, "2027-01-25 17:00 (America/Los_Angeles)");
  assert.equal(deadlinesIn("Mars/Base", NOW).ok, false);
  const later = deadlinesIn("UTC", new Date("2027-01-11T16:00:00Z"));
  assert.ok(!later.deadlines.some((d) => d.id === "open-agentic-web"));
  assert.ok(later.deadlines.some((d) => d.id === "cloud9-jetbrains"));
  const all = checkAll({ residence: "HK", age: 30, studentStatus: "not_student", includeClosed: true }, new Date("2027-03-01T00:00:00Z"));
  assert.equal(all.results.length, 11);
  assert.ok(all.results.every((r) => !r.open));
});

test("page reads leave the page alone; the form and the shortlist work", () => {
  const before = JSON.stringify(document.snapshot());
  App.page.eligibilityFor({ residence: "HK", age: 30, studentStatus: "not_student" });
  App.page.deadlinesFor("Asia/Hong_Kong");
  assert.equal(JSON.stringify(document.snapshot()), before);
  document.getElementById("residence").value = "Hong Kong";
  document.getElementById("age").value = "30";
  document.getElementById("student-status").value = "not_student";
  document.getElementById("profile-form").dispatch("submit", { preventDefault() {} });
  assert.equal(App.page.lastCheck.profile.residence, "Hong Kong");
  document.getElementById("age").value = "abc";
  document.getElementById("profile-form").dispatch("submit", { preventDefault() {} });
  assert.match(document.getElementById("profile-error").textContent, /whole number/);
  const v = App.page.version;
  assert.equal(App.page.addToShortlist("open-agentic-web").ok, true);
  assert.equal(App.page.addToShortlist("open-agentic-web").ok, false);
  assert.equal(document.getElementById("shortlist-count").textContent, "1");
  const details = AssistantMount.reviewDetails("clear_shortlist", { expectedVersion: v + 1 });
  assert.equal(details["Calls to remove"], "Open Agentic Web Challenge (Cognizant)");
  assert.equal(details["How many"], 1);
  assert.match(AssistantMount.reviewDetails("clear_shortlist", { expectedVersion: v }).refusal, /changed/);
  assert.deepEqual(App.page.clearShortlist({ expectedVersion: v + 1 }).removed, ["Open Agentic Web Challenge (Cognizant)"]);
  assert.match(AssistantMount.reviewDetails("clear_shortlist", { expectedVersion: v + 2 }).refusal, /already empty/);
  assert.equal(App.page.getState().shortlist.ids.length, 0);
  assert.ok(!JSON.stringify(App.page.getState()).includes("lastCheck\":{\"ok"));
});
