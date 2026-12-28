# App audit: [app name]

**Prepared for:** [client] · **Date:** [date] · **Version audited:** [commit or tag]
**How the app was built:** [tool or model, by whom, how much review it has had]
**Tested on:** [local copy / staging / live], with [invented / copied / real] data

## Verdict

[Two or three sentences a founder can repeat. Is it safe to put in front of paying customers
today? What are the one or two things that decide that?]

| Critical | High | Medium | Low |
|---|---|---|---|
| [n] | [n] | [n] | [n] |

**Critical** = customer data exposed or lost today. **High** = will hurt real users or the
business soon after launch. **Medium** = wrong numbers, support work or abuse as usage grows.
**Low** = polish and hardening.

## By area

| Area | Verdict in one line | Findings |
|---|---|---|
| Security | | |
| Data | | |
| Reliability | | |
| Performance | | |
| Code health | | |
| Operations | | |
| Usability | | |

## What is fine

[Give this as much care as the findings. List what was tested and passed, with the test.
If an area is clean, say so.]

- [What was tested] · [result] · [evidence]

## Findings

Repeat this block for each finding, most serious first.

### [ID] · [severity] · [the problem in the customer's words]

- **What is wrong:** [what happens, in plain language]
- **Business risk:** [who is hurt and how; say if it is unlikely]
- **Evidence:** [file and line, steps to reproduce, screenshot, or command output]
- **Fix:** [what would be changed] · **Effort:** [hours or days]

## Measurements

| Measure | Value | How it was measured |
|---|---|---|
| Automated tests | | |
| Two-account access attempts blocked | [n of n] | |
| Page speed and accessibility scores | | |
| Download size | | |
| Dependencies with known vulnerabilities | | |

## Not verified

[Anything that could not be tested and why: needs the live service, needs real email, out of
scope. If this section is empty, say that everything in scope was tested.]

## Proposed repair

| Included | Not included, and why |
|---|---|
| [finding IDs] | [finding IDs and reasons] |

**Fixed price:** [amount] · **Delivery:** [date] · **You receive:** one commit per finding, a
re-test of every finding, a runbook, and a list of anything left open.

---

Rules this report follows: only problems that were reproduced are reported; every number is a
real count or measurement; nothing is rounded up to look worse.
