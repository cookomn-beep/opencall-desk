// Registers OpenCall Desk's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Each action wraps a method on App.page, which the page's own buttons also call.
import { App } from "./js/desk-page.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.checkEligibilityAction());
    actions.register(SiteActions.deadlinesAction());
    actions.register(SiteActions.addAction());
    actions.register(SiteActions.removeAction());
    actions.register(SiteActions.clearAction());
  }

  static readStateAction() {
    return {
      name: "get_desk_state",
      description: "Read every call this desk tracks (id, name, platform, overview and rules links, deadline in UTC and as the rules write it, whether it is still open, prizes, what to build, tools and costs), today's date, the date the data was verified, the visitor's shortlist with its version, and the profile last checked on the page. Call it before answering about calls, prizes or the shortlist, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static checkEligibilityAction() {
    return {
      name: "check_eligibility",
      description: "Check where someone lives, their age and student status against the official eligibility rules of every call. Returns, for each call, a verdict (eligible, check_rules or not_eligible) with the reasons and the rules link, open calls only unless includeClosed is true, or ok false with a reason. Ask the visitor for any of the three values they have not given; never guess them. Does not change the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["residence", "age", "studentStatus"],
        properties: {
          residence: { type: "string", minLength: 1, maxLength: 60, description: "The country or region the person lives in, as they said it, such as Hong Kong or Quebec." },
          age: { type: "integer", minimum: 10, maximum: 120, description: "Their age in years." },
          studentStatus: { type: "string", enum: ["not_student", "university_student", "high_school_student"], description: "Whether they are a student, and at what level." },
          includeClosed: { type: "boolean", description: "Also list calls whose deadline has passed. Default false." },
        },
      },
      execute: (args) => App.page.eligibilityFor(args),
    };
  }

  static deadlinesAction() {
    return {
      name: "deadlines_in_zone",
      description: "List the deadlines of all open calls, soonest first, converted to an IANA time zone, with hours left and the deadline as the rules write it. Use it whenever you give a deadline, in the visitor's zone if they named a place or zone. Returns ok false for an unknown zone. Does not change the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["timeZone"],
        properties: {
          timeZone: { type: "string", minLength: 1, maxLength: 60, description: "An IANA time zone such as Asia/Hong_Kong, Europe/Berlin or America/New_York." },
        },
      },
      execute: (args) => App.page.deadlinesFor(args.timeZone),
    };
  }

  static addAction() {
    return {
      name: "add_to_shortlist",
      description: "Call it only when the visitor asks to save a call. Adds one call, by id from website_get_desk_state, to the visitor's shortlist in this browser. Returns the shortlist with its new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", enum: App.catalogIds(), description: "Call id from website_get_desk_state." } },
      },
      execute: (args) => App.page.addToShortlist(args.id),
    };
  }

  static removeAction() {
    return {
      name: "remove_from_shortlist",
      description: "Call it only when the visitor asks to remove one call from the shortlist. The visitor can add it back. Returns the shortlist with its new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", enum: App.catalogIds(), description: "Call id on the shortlist, from website_get_desk_state." } },
      },
      execute: (args) => App.page.removeFromShortlist(args.id),
    };
  }

  static clearAction() {
    return {
      name: "clear_shortlist",
      description: "Remove every call from the visitor's shortlist, only when they ask to clear it. In the turn you call it, first call website_get_desk_state and wait for its result: this needs the shortlist's current version, and results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a stale expectedVersion or an empty shortlist. Returns the names removed.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: { expectedVersion: { type: "integer", minimum: 0, description: "The shortlist version from website_get_desk_state in this turn, or from a shortlist change made after that read." } },
      },
      execute: (args) => App.page.clearShortlist(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
