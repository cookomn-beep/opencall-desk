# OpenCall Desk

**Which hackathons can you actually enter?** OpenCall Desk is an open agentic website that checks open hackathons and writing challenges against their official rules: who can enter (place of residence, age, student status), what to build, prizes, and the deadline converted to your time zone. A BYOK assistant on the page answers in plain language, and other agentic websites can call its network to ask the same questions.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) on the [open agentic web spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), with the `agentify-website` skill's browser runtime (upstream commit c664b0f).

## Why

Hackathon pages hide the deciding facts in long legal rules: a country list in section 3, "students only" on the overview but not in the rules, a deadline in "Pacific Time" or "IST". Builders outside the US find out they are ineligible after the work is done. OpenCall Desk puts the rule text into data once, runs the same deterministic check for every visitor, and links every verdict to the rules page that decides it.

## What is on the site

| File | What it is |
| --- | --- |
| `index.html`, `styles.css` | The page: eligibility form, open calls, shortlist, assistant |
| `js/calls-data.js` | The calls, copied from each official overview and rules page on 2026-12-14 |
| `js/eligibility.js` | Pure rules: place aliases, allow-lists and exclusion lists, age, student status, deadlines in any IANA time zone |
| `js/desk-page.js` | The page object (`App.page`) that the page's own buttons and the agent both call |
| `site-actions.js` | 6 website actions: `get_desk_state`, `check_eligibility`, `deadlines_in_zone` (reads), `add_to_shortlist`, `remove_from_shortlist` (writes), `clear_shortlist` (irreversible, confirmed in a dialog) |
| `opencall_desk.hocon` | Source of the agent network |
| `opencall_desk.network.json` | The public agent network (spec §2), built from the HOCON |
| `agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/` | Public discovery files (spec §3.3) |
| `bridge/` | Action bridge: shares the three reads (never the shortlist) with any calling agentic site |
| `runtime/` | The browser runtime, copied unchanged from the agentic-web repo (see `runtime/LICENSE.txt`) |
| `tests/` | 24 Node tests with a scripted model; no LLM calls |

Network URL once hosted: `<site URL>/opencall_desk`. Sites that call it get the three public reads and no shortlist access.

## Privacy

The visitor's messages, and the page data the assistant reads, go to the LLM provider the visitor picks in **AI model settings**. The shortlist is stored in this browser's localStorage only. There is no server. To remove a saved key, choose **Delete setup** under Advanced settings and close the tab.

## Run and test locally

From the root of a clone of https://github.com/cognizant-ai-labs/agentic-web, with this folder next to it:

```shell
node skills/agentify-website/scripts/build_network.mjs ../opencall-desk/opencall_desk.hocon --manifest ../opencall-desk/agent-manifest.json --check
node --test "../opencall-desk/tests/*.test.mjs"
node skills/agentify-website/scripts/serve_site.mjs ../opencall-desk --port 8080
```

Then open http://127.0.0.1:8080/ . A link such as `/?residence=Hong%20Kong&age=30&student=not_student` runs the check straight away.

## Limits

- The data is a snapshot (verified 2026-12-14). Verdicts are a triage aid, not legal advice; the rules page decides.
- "Age of majority" varies by place: 18 to 20 gives "check the rules".
- Places the desk does not recognise get "check the rules" for exclusion-list calls.
- Static hosting only; the LLM provider must allow CORS.

## License

MIT for the site code (`LICENSE`). The runtime keeps its own license in `runtime/LICENSE.txt`.
