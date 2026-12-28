# KSW development workflow

## Task order and authority

The owner defines the outcome and authorizes work in the authorized conversation.
ChatGPT translates it into one canonical GitHub issue and reviews scope, risk
and delivery evidence there. Summarize approval in public-safe terms. Comments
can clarify findings or request review; expanding scope or release authority
requires owner authorization and an update to the task order.

Before issuing a work order, ChatGPT resolves material analysis, design
recommendations, options, tradeoffs and necessary clarifications with the owner.
After selection, record the complete approved scope in the actual GitHub issue
and send one short, copyable Thai instruction referencing it. Do not ask the
owner to relay a long specification, offer a shorter version afterward, or add
routine proposals after the order. Codex implements, tests and releases within
the recorded authority. Raise newly discovered material risks with evidence;
Owner UAT remains a separate gate.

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

### Write-path evidence

For database-backed submissions, run the exact migration and end-to-end writes
on isolated data through the same API role and connection safeguards as
Production. Fail the check if a required guard is absent. For example, exercise
[the intake RPC with safeupdate](../evidence/issue-156/INCIDENT.md#reproduction)
through PostgREST. Test the negative control, persisted state, retries and limits;
an HTTP receipt or a privileged SQL-console test alone is not acceptance.

Before sending public invitations through an in-app browser, require a real
device submission, Admin readback, deduplication and the applicable permission
flow on each supported target (Android and iPhone LINE for intake). Label
emulation separately. Live pilot writes and grants require explicit authority.

## Review and release

### Tier A: one-pass visual fixes

For a narrow presentation fix with no behavior or access changes, record
development through Production in the original task order by default. Respect
any narrower Owner instruction, including review-only or no-deploy orders.
Verify the KSW target, implement, run focused layout and regression checks,
commit, push and open a PR with evidence. Once checks and scoped review pass
on the same candidate, merge and verify one normal Git deployment, its SHA,
READY status and a minimal Production smoke. No second routine Owner GO.

Stop on failed checks, target or candidate drift, a change in scope or higher
risk. Reclassify by the highest affected tier. This is not standing authority
for unrelated work, activation, data changes or Tier B/C releases. Keep Owner
UAT separate. Carry release notes with the next delivery, without a docs-only
deployment. [Decision](https://github.com/kswlawclub/ksw-web/pull/177#issuecomment-8152641243).

### Other releases

For other Tier A work and Tier B, release only within the recorded authority.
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
