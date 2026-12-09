# KSW development workflow

## Task order and authority

The owner defines the outcome and authorizes work in the authorized conversation.
ChatGPT translates it into one canonical GitHub issue and reviews scope, risk
and delivery evidence there. Summarize approval in public-safe terms. Comments
can clarify findings or request review; expanding scope or release authority
requires owner authorization and an update to the task order.

Each issue specifies the objective, scope, invariants, risk tier, observable
acceptance criteria, validation and permitted release actions. Use one scoped
task and one acceptance cycle. Codex chooses routine implementation details,
implements, runs targeted checks, stages explicit files, commits, pushes and
opens the PR. Codex carries out release steps within the recorded authority.
Stop the affected step for an identity mismatch, unsafe operation or scope
change and continue any independent authorized work.

## Proportionate checks

| Tier | Changes | Evidence before release |
| --- | --- | --- |
| A | Presentation or documentation | Inspect the changed surface. Check affected layouts for UI work, or links, file manifest, whitespace and disclosure for docs. |
| B | Workflow or read semantics | Exercise the changed path and relevant regressions with representative data. Check compatibility with existing callers. |
| C | Schema, security, financial writes or destructive changes | Document impact, safeguards, recovery and verification. Obtain separate explicit owner approval before production SQL, permission changes, financial changes or destructive operations. |

Use the highest tier implicated by the change. Repeat a build or audit when a
change or missing evidence makes its result relevant.

## Isolated synthetic Local Test

Under the [standing Owner decision](https://github.com/kswlawclub/ksw-web/pull/50#issuecomment-7540498632),
local layout, interaction and screenshot checks may use disposable headless
Chromium without further consent. Bind the fixture to loopback; use an
env-file-free build, synthetic records and session, and a fresh temporary
browser profile/context. Block external requests from both the browser and
fixture. Do not sign into an account, load existing cookies, import project
secrets or reach live services. Close contexts and owned processes, release
ports and remove temporary profiles and fixtures. Label results as local.

This does not authorize hosted authenticated testing or Production UAT. For
real accounts, dashboards and computer use on real services, verify the
designated KSW Chrome profile and target first; stop that step on mismatch.

## Review and release

For Tiers A and B, release only within the authority recorded for the task.
For Tier C, development approval covers development only. Record separate,
explicit owner authorization before a production release, including application
changes affecting authentication, security or schema-dependent behavior.
When a released feature also needs operational activation, record separate
owner approval before enabling it.

Report each stage separately with its evidence: local checks and candidate SHA;
review and merge commit; deployment READY and its source SHA; production smoke
on the intended target; owner UAT and acceptance of the observed behavior.
Mark stages pending or inapplicable when appropriate. Keep the issue open for
outstanding acceptance. Update the [handoff](HANDOFF_CURRENT.md) and
[decision log](DECISION_LOG.md) at completion and link the review record.

## Public disclosure

Review staged content, commit metadata, links, screenshots and issue/PR text
before publication. Keep credentials, personal data, machine paths, private
account or infrastructure identifiers, private logs, financial plans and
other projects' material out of public artifacts. Store operational bindings
in owner-controlled private settings. Use a placeholder in documentation when
a binding is needed. Stage only reviewed paths; ignore rules alone cannot
protect tracked files or text pasted into GitHub.
