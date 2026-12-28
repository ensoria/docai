# OpenAPI Comparison v3 Calibration Runbook

## Current Status

The current [calibration.7 is frozen](OPENAPI-COMPARISON-V3-CALIBRATION7-PREPARATION.md).
The one-time operator approval was consumed. Keep .7 stopped and preserve
its history and checkpoint. No further Live run is authorized.

## Calibration 7: Frozen, Live Stopped

The first four responses were automatically graded as semantic failures.
The fifth response stopped the batch with unknown accounting. History
passed verification, but the gate failed and 19 requests were not sent.
See the [Live outcome](OPENAPI-COMPARISON-V3-CALIBRATION7-PREPARATION.md#live-outcome).

Run from the repository root without credentials or Live approval:

```sh
runtime=docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/runtime
node "$runtime/check-plan.mjs" --frozen
node "$runtime/freeze.mjs" --check
node "$runtime/freeze.mjs" --check --private-required
node "$runtime/check-parity.mjs"
node "$runtime/check-evidence-ledger.mjs"
node "$runtime/estimate-cost.mjs"
node "$runtime/run-calibration.mjs" --dry-run
node --test --test-concurrency=4 docai-http/tools/tests/openapi-comparison-v3-calibration7-*.test.mjs
```

The package uses January Google rates through January 31, 2027 UTC.
The 24-request budget stops are 648,540 tokens and USD 7.757864.
Readiness checks the frozen plan, private-required freeze, parity and
evidence ledger. Independent publication verification passed at `0eb7a73`.
The maintainer reported TLS OK for all three providers. Settings and rates
were rechecked on 2026-12-28 UTC. To verify the retained result offline:

```sh
node "$runtime/check-runs.mjs"
node "$runtime/check-gate.mjs"
```

The gate is expected to fail. Do not repeat the invocation or clear state.
Keep .6 stopped. Do not reuse its approval or run state.

## Calibration 6: Historical Approval

The [calibration.6 is frozen](OPENAPI-COMPARISON-V3-CALIBRATION6-PREPARATION.md).
The maintainer approved the exact reviewed candidate for publication only.
The maintainer separately approved one Live invocation for .6 only
in the designated local checkout. Keep .5 stopped. The earlier handoffs
below document historical decisions only.

Independent publication verification passed at `75a5a15`. The maintainer
reported TLS OK for all three providers. The model settings and rates
matched on 2026-12-28 UTC. The one-time approval is consumed.

## Calibration 6: Frozen, Live Stopped

The first OpenAI response was received, but the runner stopped with
`accounting-unknown`. The retained history passed verification; the gate
failed with zero automatic decisions and 23 unattempted requests. Preserve
the frozen package and private records. Do not resume, resend or clear state.
See the [diagnosis](OPENAPI-COMPARISON-V3-CALIBRATION6-PREPARATION.md#live-outcome).

Use the following commands from the repository root without real credentials
or Live approval. The published readiness registry checks the frozen plan,
private-required freeze, parity and evidence ledger.

```sh
runtime=docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/runtime
node "$runtime/check-plan.mjs" --frozen
node "$runtime/freeze.mjs" --check --private-required
node "$runtime/check-parity.mjs"
node "$runtime/check-evidence-ledger.mjs"
node "$runtime/estimate-cost.mjs"
node "$runtime/run-calibration.mjs" --dry-run
node --test --test-concurrency=4 docai-http/tools/tests/openapi-comparison-v3-calibration6-*.test.mjs
```

The historical approval covered 24 requests,
with stopping thresholds of 648,540 tokens and USD 7.202513, not invoice
guarantees. The rate window ends on 2026-12-31 UTC. Neither a valid
price window nor a successful dry run authorizes another invocation.

## Calibration 3: Historical Status

`3.0.0-calibration.3` is frozen with the reviewed stopped-resume,
verified-report, and execute-CLI corrections. Current model/cost inputs and
77 artifacts were frozen on 2026-11-10. The freeze and final whole-package
reviews passed with no remaining Critical or Important finding. The final
full v3 suite passed 873 tests. The maintainer approved Live execution on
2026-11-10. All 24 calls received responses, but the verified reliability
gate failed: 16 automatic decisions, eight exceptional runs, including four
incomplete responses. See [Live results and follow-up](OPENAPI-COMPARISON-V3-CALIBRATION3-RESULTS.md).

A passing general readiness check is not authorization for Live execution.
The calibration.3 approval has been consumed by its completed run. The commands
below are retained as the historical operator handoff, not instructions to
send more requests. Keep the Live-used identity unchanged. A successor needs
separate review, freeze and explicit Live approval.

The maintainer selected a structured semantic answer contract for the
successor. The [calibration.4 design](OPENAPI-COMPARISON-V3-CALIBRATION4-DESIGN.md)
was approved on 2026-11-10. The
[implementation plan](OPENAPI-COMPARISON-V3-CALIBRATION4-PLAN.md) and task-by-task
independent review were approved on 2026-11-10.

## Calibration 5: Frozen, Live Stopped

The maintainer chose to preserve .4 unchanged and correct the two lifecycle
assumptions in .5. See the [successor review and publication checklist](OPENAPI-COMPARISON-V3-CALIBRATION5-PREPARATION.md).
calibration.5 is frozen with 94 artifacts. The maintainer approved the exact
candidate for publication and later separately approved the 24-request Live
batch. On 2026-12-27 at 23:26:54 UTC the first OpenAI attempt failed at
transport (`fetch failed`). No provider response was confirmed. The runner
retained one exceptional run and stopped with `accounting-unknown`. The
charge is unknown, not zero. The remaining 23 requests were not attempted.
The approval is consumed. Do not retry, clear the checkpoint or switch
checkouts. A successful dry run is not permission to execute.
The exact-budget correction passed 735/735 before the redundant .1 check
was removed from the .5 suite. The current expectation is **734/734 across
26 test files**. Independent review reproduced this result in isolation and
accepted the draft for freeze preparation at `04239a2`. General readiness
still checks .1 and includes the .5 frozen plan, private-required freeze,
parity and evidence ledger. The .4 package remains blocked.
The post-freeze suite passed 734/734, and general release readiness and
all four shared registration tests passed. The dry run made zero calls.

The approved freeze covers 24 requests, eight per provider, using
`gpt-5.6-sol`, `claude-sonnet-5` and `gemini-3.8-flash` with a
16,384-token output limit per request. The two tasks and four conditions
are unchanged. Input allocation is 255,324 tokens including contingency;
generated allocation is 393,216 tokens. The stops are 648,540 reported
tokens, USD 7.202513 and 100 attempts per work step. These are stopping
thresholds, not invoice guarantees. There is no additional retry allocation.
Unknown charges stop execution. The reliability gate requires all 24 runs,
at least 23 automatic decisions and at most one exceptional run. Incomplete
responses fail the gate. The pricing window ends 2026-12-31 UTC; never
extend it on a frozen identity. Use only one designated local checkout.

Offline verification from the repository root:

```sh
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/check-plan.mjs --frozen
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/freeze.mjs --check --private-required
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/check-parity.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/check-evidence-ledger.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/run-calibration.mjs --dry-run
```

The retained evidence passed `check-runs.mjs`. The gate failed with zero
automatic decisions: incomplete schedule and condition pairs, terminal
transport error, unknown accounting and insufficient coverage. Check the
provider's usage records for the first attempt without resending it.
The maintainer found no matching OpenAI request or usage around
2026-12-27 23:26:54 UTC. That does not prove a zero charge. The local
terminal saw all three keys and reached the OpenAI TLS endpoint. The
agent environment separately failed DNS lookup. This is consistent with
an environment-specific issue, not proof of the original failure cause.
The .5 history checker defaults missing invocation metadata to `absent`;
it does not establish whether keys were present during the original run.
The transport message alone does not establish the cause or billing status.
Any future Live attempt requires a separately reviewed successor and new
approval. No primary work is authorized.

## Calibration 4: Frozen, Execution Blocked

calibration.4 is frozen at 2026-12-24T23:55:50.220Z. The independent
review accepted draft `9929a60`; the exact manifest was independently
checked before publication. All 94 artifacts passed private-required
verification. No Live call is authorized for .4. The post-freeze suite exposed
two draft-only assertions in the cost tests. Do not edit frozen files,
rebaseline the manifest, or start Live while this is unresolved. See the
[review record](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md).

The frozen envelope is 24 requests (eight per provider), using
`gpt-5.6-sol`, `claude-sonnet-5` and `gemini-3.8-flash`. The two tasks
and four conditions use a 16,384 generated-token limit per request.
The input allocation is 255,324 tokens including contingency, plus
393,216 generated tokens. Stops: 648,540 reported tokens, USD 7.202513
and 100 attempts per work step. These are not invoice caps. No retry
allocation is included. The gate requires at least 23 automatic decisions,
at most one exceptional run and all 24 identities; incomplete responses
fail the gate. The rate window ends 2026-12-31 UTC. Do not extend or
replace rates in the frozen package. A later execution needs a separately
reviewed successor if the window expires. No primary schedule is authorized.

Offline checks only, from the repository root:

```sh
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/check-plan.mjs --frozen
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/freeze.mjs --check --private-required
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/check-parity.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/check-evidence-ledger.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/run-calibration.mjs --dry-run
```

See [preparation checklist](OPENAPI-COMPARISON-V3-CALIBRATION3-PREPARATION.md)
for completed work and remaining gates.

## Calibration 3 Envelope

- Plan identity: `docai-http-openapi-comparison-v3` / `3.0.0-calibration.3`.
- Planned requests: 24, eight for each provider.
- Exact models: `gpt-5.6-sol`, `claude-sonnet-5`, `gemini-3.8-flash`.
- Tasks: `upload-document-request` and `complete-checkout-workflow`.
- Conditions: raw, sliced and enriched OpenAPI, plus selected DocAI context.
- One repetition per task/model/condition.
- Catalog check date: 2026-11-10.
- Combined estimated input: 114,678 tokens; input allocation with contingency:
  126,162 tokens; requested output total at the per-call maximum: 196,608.
- Combined reported-usage token stop threshold: 322,770.
- Combined USD cost stop threshold: 2.4957045, using the frozen standard rates.
- Reliability gate: at least 23 automatic decisions and at most one
  exceptional run, with all 24 canonical identities present.

Per-provider allocation and estimated USD envelope:

| Provider | Model | Requests | Token allocation | Estimated USD |
|---|---|---:|---:|---:|
| OpenAI | `gpt-5.6-sol` | 8 | 107,590 | 1.478936 |
| Anthropic | `claude-sonnet-5` | 8 | 107,590 | 0.739468 |
| Google | `gemini-3.8-flash` | 8 | 107,590 | 0.2773005 |

Provider rows are estimate allocations, not separately enforced caps. The
runtime monitors the combined reported token and USD thresholds.

The frozen [cost packet](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/cost-estimate.json)
and [model resolutions](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/model-resolutions.json)
are the authoritative preparation values. Input counts are estimates based on
characters with a contingency. Output is limited to 8,192 requested tokens
per call. Reported-usage stop thresholds are not a provider-side billing cap;
tax, retries, unreported usage and later price changes are not included.
OpenAI's retained promotion runs through 2026-11-30 and Google's through
2026-12-31. Recheck rates before execution after those dates.

Only a pre-response transport failure may retry once. Thus 24 logical
requests can require up to 48 send attempts; the work-step configuration
additionally enforces a 100-attempt ceiling. Fatal stops remain terminal on
re-entry. A failed calibration requires a reviewed follow-up, not an override
that silently resumes the stopped run.

This is non-primary reliability evidence. The 24-request calibration remains
the planned exception to the normal 50-to-100 request work step. No primary
schedule or public accuracy claim follows until calibration review passes.

## Public Preflight And Dry Run

Run from the repository root. These public checks omit `--private-required`
and need no retained provider responses, runs, checkpoints or adjudication.

```sh
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-plan.mjs --frozen
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/freeze.mjs --check
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-parity.mjs
node docai-http/tools/check-release-readiness.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/run-calibration.mjs --dry-run
```

The public plan and freeze checks validate the three exact models and the
frozen token/cost packet. Confirm separately that the dry run reports the
plan identity, 24-request ceiling, 100-attempt ceiling, key presence without
values, and zero provider calls. Local integrity does not prove current
provider availability or account access.

## Approval-Gated Live Execution

Only after the final review and the maintainer's explicit confirmation for
this exact identity, model panel and budget:

```sh
DOCAI_LIVE_LLM_APPROVED_CALIBRATION=3.0.0-calibration.3 \
  node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/run-calibration.mjs --execute
```

The runner validates private frozen inputs and exact approval before transport.
Stop and report any integrity, provider, budget or attempt-limit failure.
Do not clear stopped checkpoints, remove retained records or change model IDs.

## Verified Results And Gate

After the approved run stops or completes:

```sh
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-runs.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-gate.mjs
```

`check-runs` re-derives retained results before producing its report. Read
`usage.complete` and `usage.unknown_attempts` alongside numeric usage; unknown
usage does not mean a request was free. The gate consumes only verified
evidence. Semantic task pass rate is diagnostic in this reliability calibration.

## Conditional Adjudication

Only verified automatic `inconclusive` records enter manual review. After
the run check succeeds, create a blinded packet from the same verified
evidence in one process:

```sh
node --input-type=module <<'NODE'
import path from "node:path";
const base = new URL("./docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/", import.meta.url);
const load = (name) => import(new URL(`${name}.mjs`, base));
const { readPlan, PRIVATE_DIR } = await load("paths");
const { readTaskPacket } = await load("contract");
const { buildCalibrationPrompts } = await load("prompt");
const { verifyCalibrationEvidence } = await load("evidence-verifier");
const { FileRunStore, buildRunnerRevision } = await load("runner");
const { buildBlindedAdjudicationPacket, writeBlindedAdjudicationPacket } = await load("adjudication");
const plan = readPlan();
const taskPacket = readTaskPacket(plan);
const tasks = taskPacket.tasks.filter((task) => plan.calibration.task_ids.includes(task.id));
const prompts = buildCalibrationPrompts({ plan, packet: taskPacket });
const store = new FileRunStore({
  runsDir: path.join(PRIVATE_DIR, "runs", plan.plan_version),
  checkpointsDir: path.join(PRIVATE_DIR, "checkpoints", plan.plan_version),
});
const verified = verifyCalibrationEvidence({
  plan, prompts, tasks, attempts: store.listAttempts(), runs: store.listRuns(),
  checkpoint: store.readCheckpoint(), expectedRunnerRevision: buildRunnerRevision(),
});
if (verified.evidence === null) throw new Error(verified.failures.join("\n"));
const packet = buildBlindedAdjudicationPacket(verified.evidence, tasks);
if (packet.case_count > 0) {
  console.log(writeBlindedAdjudicationPacket({ evidence: verified.evidence, tasks, packet }));
} else {
  console.log("No inconclusive records; no review packet needed.");
}
NODE
```

The writer refuses to replace an existing packet. When a packet was created,
validate it, have the single reviewer enter decisions and rationales, then
require completeness:

```sh
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-adjudication.mjs
node docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-adjudication.mjs --require-complete
```

Manual decisions are secondary evidence. They do not rewrite automatic
results or replace the verified gate. Preserve failed evidence and design a
reviewed successor if calibration fails; design `3.0.0-frozen.1` only if it passes.

## Historical Execution Blocks

**Execution blocked:** `3.0.0-calibration.1` remains blocked from Live execution.
Its frozen validator does not re-derive all results from provider evidence.

**Execution blocked:** `3.0.0-calibration.2` remains blocked from Live execution.
The 2026-11-09 review reproduced fatal-stop resume, missing CLI clock and
unverified reporting defects. Google also redirects its frozen
`gemini-3.7-flash` model to `gemini-3.8-flash`, as documented in the
[official model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.7-flash)
and [deprecation schedule](https://ai.google.dev/gemini-api/docs/deprecations).

Historical v2/.1/.2 artifacts stay intact. Ordinary readiness retains their
integrity checks. Calibration.2's 578-test historical v3 checkpoint and
USD 2.4957045 estimate did not establish executable or approved Live status.
Do not reuse an old approval variable or historical Live command.

### Historical Integrity And Runtime Reproduction

The maintainer approved separate historical integrity and runtime reproduction
statuses on 2026-12-22 UTC. Current release readiness requires complete frozen
file/inventory agreement for calibration.2 and calibration.3, including static
private prompt and metrics inputs, not retained private responses. Missing
inputs or changed files fail the integrity check. The original manifests and
strict versioned validators are unchanged.

```sh
node docai-http/tools/check-openapi-comparison-v3-historical-integrity.mjs 3.0.0-calibration.2
node docai-http/tools/check-openapi-comparison-v3-historical-integrity.mjs 3.0.0-calibration.3
```

`artifact_integrity: pass` means the checked-in historical manifest and all
declared files/inventory match. `runtime_reproduction: not-reproduced` means
the current Ruby identity differs from the recorded one: no successful strict
historical freeze check is claimed. On a matching host the checker also runs
the original strict private-required freeze check and fails if it fails.
Public-only historical commands remain available with their original limitations.
Current calibration publication and Live validation retain their strict runtime
and separate approval requirements.
