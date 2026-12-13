// The OpenCall Desk page: renders the calls, the eligibility check, deadlines and the
// visitor's shortlist. It exports App.page, which the page's own buttons and the agent
// actions (site-actions.js) both call, so they share one set of rules.
import { CALLS, VERIFIED_ON } from "./calls-data.js";
import { checkAll, deadlinesIn, formatIn } from "./eligibility.js";

const STORAGE_KEY = "opencall-desk-shortlist-v1";

class DeskPage {
  constructor() {
    this.shortlist = [];
    this.version = 0;
    this.lastCheck = null;
    this.timeZone = DeskPage.defaultZone();
    this.load();
  }

  static defaultZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch (error) {
      return "UTC";
    }
  }

  /** Read the saved shortlist, keeping only ids that still exist. */
  load() {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || "[]");
      this.shortlist = Array.isArray(saved) ? saved.filter((id) => App.catalogIds().includes(id)) : [];
    } catch (error) {
      this.shortlist = [];
    }
  }

  save() {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.shortlist));
    } catch (error) {
      // Private mode or no storage: the shortlist lasts for this tab only.
    }
  }

  catalogIds() {
    return App.catalogIds();
  }

  /** The page's data and state as plain JSON, for the agent. */
  getState() {
    const now = App.now();
    return {
      today: now.toISOString(),
      verifiedOn: VERIFIED_ON,
      pageTimeZone: this.timeZone,
      calls: CALLS.map((c) => ({
        id: c.id, name: c.name, platform: c.platform, url: c.url, rulesUrl: c.rulesUrl,
        deadlineUtc: c.deadlineUtc, deadlineAsWritten: c.deadlineAsWritten,
        open: Date.parse(c.deadlineUtc) > now.getTime(),
        prizes: c.prizes, whatToBuild: c.build, toolsAndCosts: c.paidToolNote,
      })),
      shortlist: { version: this.version, ids: [...this.shortlist] },
      lastCheck: this.lastCheck ? this.lastCheck.profile : null,
      notes: "Data copied from each call's official pages on verifiedOn. The rules page decides. This desk takes no entries and stores nothing outside this browser.",
    };
  }

  /** Check a profile against every call without changing the page (agents and partner sites). */
  eligibilityFor(args) {
    return checkAll(args, App.now());
  }

  /** Deadlines of open calls in a time zone, without changing the page. */
  deadlinesFor(zone) {
    return deadlinesIn(zone, App.now());
  }

  /** Check a profile against every call and show the result on the page. */
  checkEligibility(args) {
    const result = checkAll(args, App.now());
    if (result.ok) {
      this.lastCheck = result;
      this.renderCheck();
    }
    return result;
  }

  /** Deadlines of open calls in a time zone; also switches the page to that zone. */
  showDeadlines(zone) {
    const result = deadlinesIn(zone, App.now());
    if (result.ok) {
      this.timeZone = zone;
      this.renderCalls();
    }
    return result;
  }

  addToShortlist(id) {
    if (!App.catalogIds().includes(id)) return { ok: false, reason: "No call has that id.", field: "id" };
    if (this.shortlist.includes(id)) return { ok: false, reason: "That call is already on the shortlist.", field: "id" };
    this.shortlist.push(id);
    return this.changed();
  }

  removeFromShortlist(id) {
    if (!this.shortlist.includes(id)) return { ok: false, reason: "That call is not on the shortlist.", field: "id" };
    this.shortlist = this.shortlist.filter((x) => x !== id);
    return this.changed();
  }

  /** Read-only check that clearShortlist runs first; site.js shows its details. */
  checkClear(expectedVersion) {
    if (expectedVersion !== this.version) return { ok: false, reason: "The shortlist changed since it was read. Read it again." };
    if (!this.shortlist.length) return { ok: false, reason: "The shortlist is already empty." };
    return { ok: true, names: this.shortlist.map((id) => App.byId(id).name) };
  }

  /** Remove every call from the shortlist. It cannot be undone in one step. */
  clearShortlist(args) {
    const check = this.checkClear(args.expectedVersion);
    if (!check.ok) return check;
    this.shortlist = [];
    const state = this.changed();
    return { ...state, removed: check.names };
  }

  changed() {
    this.version += 1;
    this.save();
    this.renderShortlist();
    this.renderCalls();
    return { ok: true, shortlist: { version: this.version, ids: [...this.shortlist] } };
  }

  // ---- Rendering. Only getElementById and createElement, so the tests' stand-ins work.

  el(id) {
    return typeof document === "undefined" ? null : document.getElementById(id);
  }

  make(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  link(href, text) {
    const a = this.make("a", text);
    a.setAttribute("href", href);
    a.setAttribute("rel", "noopener");
    a.setAttribute("target", "_blank");
    return a;
  }

  render() {
    const note = this.el("data-note");
    if (note) note.textContent = "Rules copied from each call's official pages on " + VERIFIED_ON + ". Always confirm on the rules page.";
    this.renderCalls();
    this.renderShortlist();
    this.renderCheck();
  }

  renderCalls() {
    const list = this.el("calls-list");
    if (!list) return;
    const zoneLabel = this.el("zone-label");
    if (zoneLabel) zoneLabel.textContent = this.timeZone;
    const now = App.now();
    const items = [...CALLS].sort((a, b) => Date.parse(a.deadlineUtc) - Date.parse(b.deadlineUtc)).map((c) => {
      const open = Date.parse(c.deadlineUtc) > now.getTime();
      const li = this.make("li", undefined, open ? "call" : "call closed");
      li.append(this.make("h3", c.name));
      li.append(this.make("p", (open ? "Deadline " : "Closed ") + formatIn(c.deadlineUtc, this.timeZone) + " · " + c.platform, "deadline"));
      li.append(this.make("p", c.prizes));
      li.append(this.make("p", c.build, "muted"));
      const row = this.make("p", undefined, "links");
      row.append(this.link(c.url, "Overview"), this.link(c.rulesUrl, "Official rules"));
      li.append(row);
      const on = this.shortlist.includes(c.id);
      const button = this.make("button", on ? "Remove from shortlist" : "Add to shortlist");
      button.setAttribute("type", "button");
      button.addEventListener("click", () => (on ? this.removeFromShortlist(c.id) : this.addToShortlist(c.id)));
      li.append(button);
      return li;
    });
    list.replaceChildren(...items);
  }

  renderShortlist() {
    const list = this.el("shortlist-list");
    if (!list) return;
    const count = this.el("shortlist-count");
    if (count) count.textContent = String(this.shortlist.length);
    const items = this.shortlist.map((id) => {
      const c = App.byId(id);
      const li = this.make("li");
      li.append(this.link(c.rulesUrl, c.name), this.make("span", " · due " + formatIn(c.deadlineUtc, this.timeZone)));
      return li;
    });
    if (!items.length) items.push(this.make("li", "Nothing saved yet.", "muted"));
    list.replaceChildren(...items);
    const clear = this.el("clear-shortlist");
    if (clear) clear.disabled = !this.shortlist.length;
  }

  renderCheck() {
    const out = this.el("check-results");
    if (!out) return;
    if (!this.lastCheck) {
      out.replaceChildren(this.make("p", "Fill in the form to see which calls you can enter.", "muted"));
      return;
    }
    const label = { eligible: "Looks eligible", check_rules: "Check the rules", not_eligible: "Not eligible" };
    const rows = this.lastCheck.results.map((r) => {
      const li = this.make("li", undefined, "verdict " + r.verdict);
      li.append(this.make("strong", label[r.verdict] + ": "), this.link(r.rulesUrl, r.name));
      li.append(this.make("p", r.reasons.join(" "), "muted"));
      return li;
    });
    const list = this.make("ul", undefined, "results");
    list.replaceChildren(...rows);
    out.replaceChildren(this.make("p", "For " + this.lastCheck.profile.residence + ", age " + this.lastCheck.profile.age + ":"), list);
  }

  /** A shared link such as ?residence=Hong%20Kong&age=30&student=not_student runs the check. */
  checkFromLink() {
    const search = globalThis.location?.search;
    if (!search) return;
    const params = new URLSearchParams(search);
    if (!params.get("residence")) return;
    const residence = this.el("residence");
    const age = this.el("age");
    const student = this.el("student-status");
    if (residence) residence.value = params.get("residence");
    if (age) age.value = params.get("age") || "";
    if (student && params.get("student")) student.value = params.get("student");
    this.checkEligibility({ residence: params.get("residence"), age: Number.parseInt(params.get("age") || "", 10), studentStatus: params.get("student") || "not_student" });
  }

  /** Wire the page's own form and buttons to the same operations the agent calls. */
  wire() {
    const form = this.el("profile-form");
    const error = this.el("profile-error");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const result = this.checkEligibility({
          residence: this.el("residence").value,
          age: Number.parseInt(this.el("age").value, 10),
          studentStatus: this.el("student-status").value,
        });
        if (error) error.textContent = result.ok ? "" : result.reason;
      });
    }
    const zone = this.el("zone-input");
    const zoneButton = this.el("zone-apply");
    if (zone && zoneButton) {
      zone.value = this.timeZone;
      zoneButton.addEventListener("click", () => {
        const result = this.showDeadlines(zone.value.trim());
        const zoneError = this.el("zone-error");
        if (zoneError) zoneError.textContent = result.ok ? "" : result.reason;
      });
    }
    this.checkFromLink();
    const clear = this.el("clear-shortlist");
    if (clear) {
      clear.addEventListener("click", () => {
        if (globalThis.confirm && !globalThis.confirm("Remove every call from your shortlist?")) return;
        this.clearShortlist({ expectedVersion: this.version });
      });
    }
  }
}

export class App {
  /** The clock. Tests replace it to pin today's date. */
  static now() {
    return new Date();
  }

  static catalogIds() {
    return CALLS.map((c) => c.id);
  }

  static byId(id) {
    return CALLS.find((c) => c.id === id);
  }

  static page = null;

  static start() {
    App.page = new DeskPage();
    App.page.render();
    App.page.wire();
    return App.page;
  }
}

App.start();
