// The reads this site shares with other agent sites, through its action bridge.
// The bridge frame has no desk page, so these reads use the site's data and rules
// modules directly. They return only public facts that the page shows to anyone, and
// never the visitor's shortlist, so every site may call them ("*").
import { CALLS, VERIFIED_ON } from "../js/calls-data.js";
import { checkAll, deadlinesIn } from "../js/eligibility.js";

class BridgeActions {
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.checkAction());
    actions.register(BridgeActions.deadlinesAction());
  }

  static readStateAction() {
    return {
      name: "get_desk_state",
      description: "Read every call this desk tracks (id, name, platform, overview and rules links, deadline in UTC and as the rules write it, whether it is still open, prizes, what to build, tools and costs), today's date and the date the data was verified. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.readState,
    };
  }

  static readState() {
    const now = new Date();
    return {
      today: now.toISOString(),
      verifiedOn: VERIFIED_ON,
      calls: CALLS.map((c) => ({
        id: c.id, name: c.name, platform: c.platform, url: c.url, rulesUrl: c.rulesUrl,
        deadlineUtc: c.deadlineUtc, deadlineAsWritten: c.deadlineAsWritten,
        open: Date.parse(c.deadlineUtc) > now.getTime(),
        prizes: c.prizes, whatToBuild: c.build, toolsAndCosts: c.paidToolNote,
      })),
      notes: "Data copied from each call's official pages on verifiedOn. The rules page decides.",
    };
  }

  static checkAction() {
    return {
      name: "check_eligibility",
      description: "Check where someone lives, their age and student status against the official eligibility rules of every call. Returns a verdict per call (eligible, check_rules or not_eligible) with reasons and the rules link. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["residence", "age", "studentStatus"],
        properties: {
          residence: { type: "string", minLength: 1, maxLength: 60, description: "The country or region the person lives in." },
          age: { type: "integer", minimum: 10, maximum: 120, description: "Their age in years." },
          studentStatus: { type: "string", enum: ["not_student", "university_student", "high_school_student"], description: "Whether they are a student, and at what level." },
          includeClosed: { type: "boolean", description: "Also list calls whose deadline has passed." },
        },
      },
      execute: (args) => checkAll(args, new Date()),
    };
  }

  static deadlinesAction() {
    return {
      name: "deadlines_in_zone",
      description: "List the deadlines of all open calls, soonest first, in an IANA time zone, with hours left. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["timeZone"],
        properties: { timeZone: { type: "string", minLength: 1, maxLength: 60, description: "An IANA time zone such as Asia/Hong_Kong." } },
      },
      execute: (args) => deadlinesIn(args.timeZone, new Date()),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
