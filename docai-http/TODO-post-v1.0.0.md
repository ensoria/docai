# DocAI HTTP TODO After v1.0.0

This backlog starts after publication of Stable `v1.0.0`. Items here are not
part of the `1.0.0` compatibility promise and must be assigned an appropriate
future version before publication.

## P0: Documentation Follow-Up

- [ ] Create or refresh `README.ja.md` from the final English `1.0.0` text.
- [ ] Define how translations record the English source version and how stale
  translations are identified.
- [ ] Add a short maintenance note that distinguishes normative English text
  from translations.

## P1: Release Maintenance

- [ ] Define the first post-1.0 release objective before choosing `1.0.1`,
  `1.1.0`, or `2.0.0`.
- [ ] Apply README section 3.1 compatibility analysis to every proposed
  normative, fixture, or checker change.
- [ ] Keep the `v1.0.0` tag and conformance corpus immutable; version later
  conformance evidence when meaning or required structure changes.
- [ ] Decide whether hosted CI should run
  `node docai-http/tools/check-release-readiness.mjs`.

## P1: Validator And Generator Tooling

- [ ] Evaluate a public validator API or CLI only after defining its input,
  diagnostics, versioning, and compatibility boundary.
- [ ] Evaluate a source-to-projection validator separately from document
  conformance validation.
- [ ] Decide whether a reference generator is useful without making one part of
  the stable format contract by implication.

## P2: OpenAPI Comparison Benchmark v2

### Claims And Fairness

- [x] Create a versioned benchmark plan before sending provider requests and
  freeze its tasks, prompts, output contracts, graders, conditions, model panel,
  repetition count, exclusion rules, and analysis methods.
- [x] Create the human-readable and machine-readable pre-registration draft in
  `benchmarks/openapi-comparison/v2/`; keep Live execution locked until its
  freeze manifest passes `tools/check-openapi-comparison-v2-plan.mjs --frozen`.
- [x] Separate the practical claim, DocAI HTTP versus raw/task-sliced OpenAPI,
  from the representation claim, DocAI HTTP versus OpenAPI enriched with the
  same authoritative behavior facts.
- [x] Require identical user tasks, system instructions, output contracts, and
  grading rules across context conditions; vary only the documentation context.
- [x] Keep raw OpenAPI size out of direct efficiency headlines when it omits
  facts required by the task.
- [x] Predefine primary outcomes as automated task pass rate and provider input
  tokens; treat latency, output tokens, cost, and failure categories as
  secondary outcomes.

### Fixtures And Tasks

- [x] Include the existing complete API for continuity plus at least two newly
  authored, unpublished holdout APIs to reduce training-contamination risk.
- [x] Define and validate the six `complete-commerce` continuity tasks against
  Stable `1.0.0`, including one positive and one targeted negative grader case
  per task.
- [x] Define six condition-neutral output contracts and a generic assertion
  grader that keeps expected outcomes outside public prompt fields.
- [x] Author and privately validate the `holdout-field-service` source bundle,
  full/compact DocAI projections, six-task packet, and grader cases.
- [x] Author and privately validate the `holdout-media-processing` source
  bundle, full/compact DocAI projections, six-task packet, and grader cases.
- [x] Hash and timestamp holdout source inputs, tasks, expected outcomes, and
  graders before live execution; publish them only after the run set is closed.
- [x] Cover materially different API surfaces: ordinary JSON CRUD and
  pagination, authentication and errors, idempotent multi-step workflows,
  webhooks, multipart/non-JSON transfer, and polymorphic bodies.
- [x] Define at least six independently gradable tasks per API across request
  construction, response handling, error recovery, workflow completion,
  retrieval selection, and token load.
- [x] Give every condition the same authoritative facts for the enriched
  comparison, and record separately which facts raw OpenAPI cannot express.

### Context Conditions

- [ ] Compare OpenAPI raw, OpenAPI task slice, OpenAPI enriched, and DocAI HTTP
  selected profile as the four primary conditions.
- [ ] Add a DocAI full-versus-compact ablation for compact-eligible tasks without
  mixing that ablation into the primary OpenAPI comparison.
- [x] Build a reusable OpenAPI slicer or document clearly where fixture-mapped
  slicing remains part of the benchmark setup.
- [ ] Measure deterministic UTF-8 bytes and characters, provider-reported input
  tokens, and tokenizer-specific counts where a stable tokenizer is available.

### Pilot Execution

- [ ] Use the recommended pilot matrix: three APIs, six tasks per API, three
  provider/model targets, three repetitions, and four primary conditions, for
  exactly 648 primary live requests plus a separately approved limited
  full/compact ablation.
- [x] Retain the four diagnostic `2.0.0-frozen.2` attempts as superseded
  evidence, repair semantic header grading and the batch-boundary review gate,
  and freeze the corrected pipeline as `2.0.0-frozen.3`.
- [x] Execute `b01` under `2.0.0-frozen.3` after renewed approval; do not count
  the four superseded attempts in the 648 primary requests.
- [x] Complete the `b01` stop/go review: preserve the automated outcomes as
  primary, adjudicate the 51 inconclusive records with condition-blinded
  identifiers, and assess the 12 malformed outputs (including 9 from Google)
  as a provider/output-format reliability signal.
- [x] Select one reviewer and implement the condition/provider/model-blinded
  adjudication packet, decision template, and reproducibility checker.
- [x] Generate the deterministic `b01` packet containing all 51 inconclusive
  records and verify that all decisions begin as `pending`.
- [x] Complete and validate all 51 `b01` adjudication decisions, then record
  that inter-rater agreement was not measured because one reviewer was used.
- [x] Record the `b01` stop/go decision: v2 is closed as diagnostic evidence
  and cannot support an accuracy headline.
- [x] Cancel `b02` through `b09`; they must not execute.
- [x] Split the 648 primary requests into nine batches of 72 requests. One batch
  is one API, one repetition, six tasks, three models, and four conditions.
- [x] Treat 100 attempted provider requests as a hard maximum for one work step;
  target 72 and never begin another batch in the same step.
- [x] Count successful calls, blocked calls, malformed responses, rate-limited
  calls, and transport retries toward the per-step request maximum.
- [x] Stop after every batch and wait for explicit user approval before starting
  the next batch; do not automatically continue across batches.
- [x] At every batch boundary, report requests attempted, completed, blocked,
  failed, and retried; provider-reported token usage; available account or cost
  signals; grader pass/fail/inconclusive counts; and the remaining batch plan.
- [x] Run the benchmark checker after every batch and persist an idempotent
  checkpoint so a resumed batch skips already completed run identities.
- [x] Define batch IDs before execution using API, repetition, and frozen-plan
  identity, and record start/end timestamps and resolved model IDs per batch.
- [x] Stop the current batch early on a billing/credit error, repeated rate
  limit, unavailable model, grader/fixture defect, unexpected prompt expansion,
  or spend materially above the approved batch estimate.
- [ ] Keep the full/compact ablation outside the nine primary batches and split
  it into separately estimated steps of at most 100 attempted requests.
- [x] Verify current model IDs in official provider catalogs immediately before
  execution and record exact resolved model or snapshot identifiers.
- [x] Define deterministic rotation of condition order within API/task/model
  blocks; keep
  the execution window short enough to limit provider drift.
- [x] Require blocked and malformed-output attempts to be recorded instead of
  silently rerunning; predefine when a transport-only retry is allowed.
- [x] Export all prompts and compute estimated token/cost ceilings for the whole
  pilot and for each 72-request batch before the first live request; obtain
  explicit approval for the first concrete batch ceiling.
- [ ] Stop after the pilot if fixture gaps, grader ambiguity, provider parsing
  failures, or unexpectedly high cost make the comparison unreliable.

### Statistical Analysis

- [ ] Report pass-rate differences in percentage points with 95% confidence
  intervals, not pass counts alone.
- [ ] Use paired analysis by API/task/model/repetition, such as paired bootstrap
  intervals or McNemar tests, and use a mixed-effects logistic model when the
  sample supports API, task, and model variation.
- [ ] Report median and mean input-token differences with bootstrap confidence
  intervals and include successful tasks per million input tokens as an
  efficiency measure.
- [ ] Report consistency across repetitions, including all-runs-pass rate and
  per-condition failure-category distributions.
- [ ] Keep provider-specific token and cost results separate unless a normalized
  pricing and token-accounting model is defined in advance.
- [ ] Require blinded manual adjudication only for grader-inconclusive records
  and report the adjudication rule and inter-rater agreement when multiple
  reviewers are used.

### Expansion And Publication

- [x] Set a pilot stop/go rule before execution; expand only if the pipeline is
  reliable and the effect estimate justifies additional provider cost.
- [ ] For a broader follow-up, target at least five APIs, eight tasks per API,
  three models, and five repetitions; calculate the exact request and cost
  budget before approval rather than treating this as an automatic requirement.
- [ ] Store Stable `1.0.0` benchmark artifacts separately from historical
  `0.12.0` evidence and add a checker for run completeness and frozen-plan
  identity.
- [ ] Update `OPENAPI-COMPARISON-EVIDENCE.md` with methods, run dates, model IDs,
  confidence intervals, limitations, raw aggregate tables, and failure analysis.
- [ ] Update the top-level README only with claims supported by the completed
  benchmark scope; do not generalize to all APIs, models, or implementation
  tasks.

## P2: OpenAPI Comparison Benchmark v3 Calibration

Current status: calibration.3 Live is complete and its gate failed. The
[offline audit](OPENAPI-COMPARISON-V3-CALIBRATION3-AUDIT.md) records its findings.
Current status: calibration.4 is frozen with 94 verified artifacts, but
post-freeze test failures block Live. The maintainer selected Option A:
preserve .4 and correct the lifecycle tests in a new successor.
Current status: calibration.5 is frozen and its approved Live batch stopped
on the first attempt with unknown accounting. Do not resend.
Current status: [calibration.6 is frozen](OPENAPI-COMPARISON-V3-CALIBRATION6-PREPARATION.md)
and its one-time Live batch stopped on the first OpenAI response. Do not resend.
Current status: [calibration.7 is frozen](OPENAPI-COMPARISON-V3-CALIBRATION7-PREPARATION.md).
The one-time Live invocation stopped at the fifth response. Do not resend.
See the [successor checklist](OPENAPI-COMPARISON-V3-CALIBRATION5-PREPARATION.md),
[runbook](OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md) and
[review record](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md).
No additional Live call is approved.

Earlier preparation: the calibration.4 design and implementation method were approved. Tasks1-3
are complete and independently reviewed. Task4 provider accounting is complete
and independently reviewed with74/74 covering tests for the approved bounded
single-request policy. Unexpected Anthropic iterations must retain evidence
and stop execution; Task5's durable enforcement is implemented and independently
reviewed. Phase6A model/cost/prompt preparation is also independently reviewed.
Phase7A offline freeze construction/closure/transaction tests use disposable
synthetic fixtures only. At that stage production was a prepared draft with null target
IDs and anchor, no manifest or dynamic stores. The approved strong manifest
authority is implemented: affected285/285 and fresh authority10/10 tests passed
on2026-11-19. The independent fix2 review was interrupted by an automated tool
restriction before a verdict. Subsequent external reviews resolved that gate.

2026-12-21 UTC follow-up: the complete calibration.4 suite initially reported
657/665. Three successor-only test files were corrected (isolated adjudication
test inputs and dated offline model/cost validation); focused21/21 and full
665/665 passed afterward. Draft plan, parity, ledger and zero-call dry-run
checks passed. General release readiness still fails because the historical
calibration.2/.3 Ruby identity records bind darwin25, while this host reports
darwin26. All 66 and 74 public artifact hashes respectively match; this is
only a partial historical integrity check, not a successful freeze check.
The candidate catalog/pricing validity ended on 2026-11-30; refresh it before
freezing. No historical manifest or production runtime was changed.

2026-12-22 UTC follow-up: policy B is approved and implemented. General
readiness passes with complete historical artifact/inventory checks (69/69
and 77/77); both historical runtime reproduction results are explicitly
`not-reproduced` on darwin26. The new integration/negative tests passed18/18.
The historical policy implementation received independent review approval;
that approval does not close the outstanding calibration.4 freeze-authority
or whole-package review gates.

2026-12-22 UTC pricing follow-up: the December candidate was regenerated,
preserving the approved model panel,24 requests and646827 projected token stop.
Its projected cost stop is USD7.19266325, valid through2026-12-31 UTC.
The scoped pricing review passed; full665/665 and release readiness passed
after updating the exact-cost boundary fixture. Recheck the candidate again
before publication. The authority and whole-package review remain outstanding;
see the independent reviewer handoff in the preflight follow-up.
Historical preparation:
[`calibration.3 checklist`](OPENAPI-COMPARISON-V3-CALIBRATION3-PREPARATION.md).
Historical calibration.2 Live/gate/adjudication items below remain unexecuted
audit entries; calibration.3 supersedes them. They are not instructions to
execute the blocked historical package.

Implementation plan:
[`../docs/superpowers/plans/2026-08-27-openapi-comparison-v3-calibration.md`](../docs/superpowers/plans/2026-08-27-openapi-comparison-v3-calibration.md).

- [x] Close v2 outside its frozen boundary and define the
  `3.0.0-calibration.1` v3 calibration draft.
- [x] Verify the exact catalog model IDs for the three v3 targets without
  changing the calibration matrix.
- [x] Build, validate, and freeze the 24-request calibration packet before
  requesting separate explicit approval for any provider request.
- [x] Add frozen v3 plan, freeze, and parity checks to ordinary release
  readiness, and record the preflight and calibration status
  in `OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md`.
- [x] Supersede `3.0.0-calibration.1` without modifying its frozen artifacts:
  recompute retained run results from provider responses and canonical tasks,
  reject response/run mismatches, add tamper regressions, and freeze a new
  calibration identity before any provider request.
- [x] Freeze `3.0.0-calibration.2` with its package-local verified-evidence
  runtime, exact model panel, 24-request matrix, 322,770-token ceiling, and USD
  2.4957045 cost ceiling.
- [x] Add frozen `3.0.0-calibration.2` plan, public freeze, and parity checks
  to ordinary release readiness without requiring private provider responses
  or granting Live authorization.
- [x] Run the final deterministic v3 suite and public/private freeze checks
  before Live approval: 578 tests passed on 2026-11-09.
- [x] Recheck current provider catalogs before requesting Live approval;
  identify Google's automatic `gemini-3.7-flash` to `gemini-3.8-flash`
  redirection as a calibration.2 execution blocker on 2026-11-09.
- [x] Decide the replacement model panel: retain `gpt-5.6-sol` and
  `claude-sonnet-5`, update only Google to `gemini-3.8-flash` (user decision,
  2026-11-09).
- [x] Prepare the builder-reviewed calibration.3 design and implementation
  plan while preserving calibration.2's frozen artifacts:
  [`calibration.3 preparation`](OPENAPI-COMPARISON-V3-CALIBRATION3-PREPARATION.md).
- [x] Create and independently review calibration.3's isolated draft and
  inherited baseline: 173 offline tests passed at the initial checkpoint.
- [x] Carry the Task 8 adversarial-review fixes into the replacement runtime:
  preserve fatal stopped state across resume with zero further calls, supply
  the production clock through the actual execute CLI, and require verified
  evidence for result-bearing reports.
- [x] Correct calibration.3 fatal-stop verification, stopped re-entry and
  crash recovery; independently review the correction. Calibration.3 tests
  passed 214/214 at that checkpoint.
- [x] Add successor regressions for every fatal stop reason, complete execute
  CLI wiring with injected transports, and fabricated/mismatched/copied
  evidence passed to reporting. Retain the original verifier exploit tests.
- [x] Freeze and independently verify the replacement calibration and
  recalculate its provider costs: 77 artifacts, 294 calibration.3 tests;
  post-rename rollback fix passed scoped independent re-review.
- [x] Complete the final whole-package review: no unresolved Critical or
  Important finding; full v3 suite passed 873 tests on 2026-11-10.
- [x] Obtain explicit Live approval for the frozen calibration.3 envelope
  (maintainer approval, 2026-11-10).
- [x] Execute `3.0.0-calibration.3` Live only after separate explicit approval
  of its reviewed model, request, token and cost envelope.
- [x] Record the verified `3.0.0-calibration.3` gate result; preserve all
  stopped/failed evidence and do not override terminal checkpoints.
- [x] Resolve conditional calibration.3 adjudication: no run requires manual
  review. Do not replace automatic results or the reliability gate.
- [x] Document the failed gate, output-budget/contract diagnostics and Google
  thinking-token cost caveat in
  [calibration.3 results](OPENAPI-COMPARISON-V3-CALIBRATION3-RESULTS.md).
- [x] Audit answer instructions and semantic assertions offline, including
  equivalent wire/placeholder representations, false-positive containment,
  source vocabulary and schema metadata confusion; record 18 grading probes
  and three usage probes in the
  [offline audit](OPENAPI-COMPARISON-V3-CALIBRATION3-AUDIT.md).
- [x] Obtain the maintainer's successor grading-method choice: approach A,
  explicit structured semantic contract with deterministic grading
  (2026-11-10).
- [x] Write and builder-review the
  [calibration.4 design](OPENAPI-COMPARISON-V3-CALIBRATION4-DESIGN.md); clarify
  answer-language leakage, partial collection knowledge and the grading-layer
  boundary. Builder recheck found no important unanswered question.
- [x] Obtain maintainer approval of the detailed calibration.4 design,
  including scored validation constraints and proposed generated-token limits.
- [x] Write and self-review the
  [successor implementation plan](OPENAPI-COMPARISON-V3-CALIBRATION4-PLAN.md)
  after design approval: seven testable work units with explicit interfaces,
  regression checks and separate Live-approval handoff.
- [x] Obtain maintainer review of the implementation plan and confirm the
  execution method before creating the successor package.
- [x] Complete implementation-plan Task 1: isolated public .4 draft,
  actual-CLI zero-fetch guard and preserved successor regression inventory;
  focused8/8, independent spec/quality review clean. Full successor tests are
  not yet green; recorded migration baseline193 passed/84 failed, no skips.
- [x] Complete implementation-plan Task 2: structured schemas, source ledger
  and neutral public prompts; independent review fixes verified on 2026-11-11.
  Initial scoped42/42, fix covering23/23;89 measured predicates and two
  contextual-only rows. Whole-runtime readiness is not implied.
- [x] Implement permanent positive/negative successor regressions for the
  audit cases; review each scored fact against public instructions and source
  evidence, including size-limit scope and condition-neutral state vocabulary.
  Task 3 completed and independently reviewed on 2026-11-11;207/207 covering
  tests, including89 own-predicate negative controls. Provider/runtime work
  and whole-package acceptance remain pending.
- [x] Design and test successor Google output/thinking allocation and
  complete provider billing-token normalization before another freeze.
  Task4 accepted on2026-11-13:74/74 covering tests, independent review clean
  for the maintainer-approved single-request domain. Unexpected Anthropic
  iterations remain unpriced/unknown. This item covers the standalone billing
  policy; Task5's separate item below records durable-stop/native-evidence tests.
- [x] Complete phase6A candidate model/cost/prompt preparation and independent
  review. Preserve dated offline integrity and current-UTC send eligibility;
  this is not a frozen envelope or spending approval.
- [x] Complete Task5 verified execution/accounting integration and independent
  review. Earlier covering566/566, final-guard subset206/206 and subsequent
  native-shape fix covering246/246. Unknown charges stop durably; native model,
  policy and pricing are rederived from retained evidence. Whole-package
  acceptance and freeze remain separate.
- [x] Implement the maintainer-approved strong manifest authority in the .4
  draft and its same-ID/time reseal regressions. No signature key is needed;
  production root stays null. Verification: affected285/285 and fresh10/10.
  Independent acceptance remains part of the next unchecked gate, not implied
  by this implementation checkbox.
- [x] Run the complete calibration.4 test inventory and correct successor-only
  fixture setup and offline validity-date assumptions. Full665/665 and
  draft plan/parity/ledger/zero-call checks passed on2026-12-21 UTC.
- [x] Resolve historical verification on the changed Ruby/OS environment
  without changing historical manifests or claiming a partial hash check is
  equivalent to full freeze verification. Approved separate readiness status,
  full artifact and inventory checks,18/18 focused tests, scoped review passed.
- [x] Recheck current published model/rate evidence and historical declared
  file hashes (69/69 and 77/77), and document the historical verification
  policy decision and December/January cost scenarios in the
  [preflight follow-up](OPENAPI-COMPARISON-V3-CALIBRATION4-PREFLIGHT-FOLLOWUP.md).
- [x] Refresh expired candidate model/pricing evidence and recompute the cost
  envelope using current official sources; independently review affected bytes.
  December candidate reviewed; full665/665. Recheck before publication as
  validity ends2026-12-31 UTC.
- [x] Conduct independent offline methodology/grading and provider/retained
  execution reviews of calibration.4 (2026-12-22 UTC). Neither scope passed
  acceptance: six methodology and five execution findings. See the
  [review findings and remediation checklist](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md).
- [x] Resolve and independently rereview the eleven cross-module review findings;
  retain their focused and full offline regression evidence. All eleven scoped
  findings accepted, 719/719 offline tests and release readiness passed;
  regenerated prompts and five draft checks verified with zero provider calls
  (2026-12-24 UTC). Reliability threshold unchanged.
- [x] Complete the independent authority/transaction and final integration
  review using the [external reviewer handoff](OPENAPI-COMPARISON-V3-CALIBRATION4-PREFLIGHT-FOLLOWUP.md#outstanding-authority-review-procedure).
  External review of 83babfefc7e5e700c8ad6485683ae524f4875399 completed with
  six findings. Re-review of 8639042e6ed5e62855a56466b101a26147b38f7c
  reproduced 727/727 tests and closed four findings; I2 and M1 had residual
  issues F1 and F2. Both corrections are implemented and 729/729 successor
  offline tests passed. Independent scoped review accepted F1 and F2 at
  `8067324de7b8d584513e52b1e63c9e9f3f0799e8`. The final review of
  `6514470` confirmed both and reproduced 729/729, but found a new blocker:
  contradictory native success and error signals. The completion fix and
  README clarification are implemented and independently reviewed in scope.
  All 732 offline tests passed. The final independent review accepted
  `9929a60` and closed G1 and G2 without new findings.
  See the [final review follow-up](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md#final-integration-review-follow-up).
- [x] Recheck the model catalog, settings and prices, independently verify
  the exact candidate, and publish the one-time calibration.4 freeze.
- [x] Run the post-freeze suite and readiness checks. Readiness passed;
  730/732 successor tests passed. The two draft-only cost assertions
  passed in the reviewed draft context but failed against the frozen plan.
- [x] Preserve the .4 freeze and prepare calibration.5 with isolated
  draft-only cost assertions and a disposable sealed cost-suite regression.
- [x] Resolve the .5 exact-budget boundary failure (732/733 initial suite).
  The synthetic batch now stops at nine attempts with integer nanodollar
  accounting. All 735 corrected draft tests passed before dependency cleanup. The published .4
  package remains unchanged.
- [x] Remove the .1 CLI dependency from .5 tests, retain .1 in general
  readiness and verify all 734 successor tests in isolation.
- [x] Independently review the .5 draft and confirm current pricing.
  The review of `04239a2` accepted freeze preparation and reproduced
  734/734 isolated tests. Pricing was rechecked on 2026-12-25 UTC.
- [x] Independently verify the 94-entry offline candidate and manifest digest.
- [x] Obtain formal freeze approval and recheck current rates before publication.
- [x] Publish the reviewed .5 candidate once and verify all 94 artifacts
  with private inputs required.
- [x] Verify the complete published suite and readiness: 734/734 tests on
  the frozen package, four shared registration tests and all deterministic
  readiness checks passed. Independent publication review confirmed the
  exact candidate bytes and runner revision.
- [x] Obtain separate explicit approval for the frozen .5 envelope and
  execute once. One OpenAI transport failure, zero confirmed responses,
  23 unattempted requests. Retained verification passed; the gate failed.
- [x] Check .5 provider records and transport availability without resending.
  No matching OpenAI usage was visible. The charge remains unknown. The
  operator's TLS check passed; the agent's DNS lookup failed separately.
- [x] Obtain approval to prepare .6 only. Preserve the stopped .5 batch.
- [x] Regenerate all five .6 inputs and verify their bytes, private exclusions
  and 94-entry inventory. Add a TLS preflight, safe transport diagnostics and
  distinguish unobserved key status from absent keys.
- [x] Verify the full .6 offline suite, draft checks and release readiness.
  The isolated rerun passed 735/735 after correcting message assertions and
  extending the mock CLI timeout. No provider calls were made.
- [x] Record the independent review of `ff21c50` and correct the transport
  diagnostic leak. Check single reads, safe fallbacks and retained evidence.
- [x] Address the recurring dependency parser wait and rerun all 736 tests.
  Two isolated attempts passed 735/736 after terminating stalled subprocesses
  in different CLI tests. No freeze preparation until an uninterrupted pass.
  The revised parser avoids bulk stdin, binds the source snapshot and has a
  15-second deadline. The isolated rerun passed 738/738 including two new
  regressions. The original cause remains unconfirmed.
- [x] Obtain independent follow-up acceptance of .6 and recheck models,
  settings and rates.
  Refresh the packet and review the new numbers if the window expires.
- [x] Prepare the exact candidate for the accepted `0f74526` draft.
  Rebuild at the recorded UTC timestamp and compare bytes.
- [x] Independently verify all 94 entries and all 28,444 candidate bytes
  at `12797ab`. Both digests and the draft runner revision matched.
- [x] Obtain explicit approval for this exact candidate. Recheck models and
  rates, publish once and verify the frozen plan and 94 artifacts.
- [x] Verify the complete post-publication suite and release readiness.
  All 738 tests in 26 files, general readiness and four registration tests
  passed. The frozen dry run made zero provider calls.
- [x] Obtain independent post-publication verification at `75a5a15`.
  All 94 entries matched, 738 tests and 33 readiness checks passed.
- [x] Confirm TLS for all three providers from the operator's terminal
  and recheck the official model settings and rates on 2026-12-28 UTC.
- [x] Obtain separate Live approval for one .6 invocation in the
  maintainer's terminal only.
- [x] Record the operator's batch outcome. History passed, the gate failed.
  One confirmed response, unknown accounting, 23 unattempted requests.
- [ ] Reconcile the .6 first attempt with OpenAI account records separately.
- [x] Obtain approval for .7 preparation only. Preserve .6 and its history.
- [x] Regenerate the five inputs, verify the 94-entry inventory and pass
  the five draft checks. Use the January budget basis through 2027-01-31 UTC.
- [x] Reproduce the .6 response failure with synthetic data and correct
  the OpenAI adapter and accounting checks. Verify the mock gate and no replay.
- [x] Verify the full isolated .7 suite and general release readiness.
  All 739 tests, 33 readiness checks and four registration tests passed.
- [x] Record review of `650a694`. Correct OpenAI message attribution and
  reject ambiguous message sequences. Verify the new regression.
- [x] Rerun all 740 tests in isolation after correcting the missing role
  in the unknown-billing fixture. All passed.
- [x] Obtain independent draft acceptance at `ab2f2d2`, recheck rates and
  prepare the exact offline candidate. Verify byte-for-byte regeneration.
- [x] Independently verify all 94 entries and 28,444 candidate bytes at
  `e9d8d3a`. Confirm both digests, the artifact-set seal and runner revision.
- [x] Obtain explicit approval for the exact candidate. Recheck the model
  and rate basis, publish once and verify the frozen package.
- [x] Verify the complete post-publication suite and general readiness.
  All 740 tests, 37 readiness checks and four registration tests passed.
  The frozen dry run made zero provider calls.
- [x] Complete independent publication review at `0eb7a73`. All 94 entries
  matched and the reviewer reproduced 740/740 offline tests.
- [x] Confirm TLS for all three providers from the operator's terminal.
- [x] Recheck the frozen package, model settings and rates on 2026-12-28 UTC.
- [x] Obtain separate approval for one .7 Live invocation in the
  maintainer's terminal only.
- [x] Record the operator's batch outcome. History passed; the gate failed.
  Four semantic failures, one Anthropic accounting stop, 19 unattempted.
- [ ] Audit the shared OpenAI grading failures against source and contract.
  Reconcile the unknown Anthropic charge separately. Decide whether to
  prepare a reviewed successor with narrowly scoped response handling.
  Primary work stays blocked until a verified calibration gate passes.
- [ ] Execute `3.0.0-calibration.2` Live only after separate explicit approval
  for its exact frozen envelope;
  currently blocked by provider model redirection. Retain this historical item
  as unexecuted; do not create any primary schedule before calibration review.
- [ ] Record the verified `3.0.0-calibration.2` gate result against the 23
  automated-decision and 1 exceptional-run thresholds before proposing any
  primary benchmark work.
- [ ] Record any conditional `3.0.0-calibration.2` adjudication result as
  secondary evidence without replacing automatic results.
- [ ] Design and freeze `3.0.0-frozen.1` only after a passing verified
  calibration gate and a new reviewed plan.
- [ ] Execute primary batch `b01` only after its own explicit approval.
- [ ] Execute primary batch `b02` only after its own explicit approval.
- [ ] Execute primary batch `b03` only after its own explicit approval.
- [ ] Execute primary batch `b04` only after its own explicit approval.
- [ ] Execute primary batch `b05` only after its own explicit approval.
- [ ] Execute primary batch `b06` only after its own explicit approval.
- [ ] Execute primary batch `b07` only after its own explicit approval.
- [ ] Execute primary batch `b08` only after its own explicit approval.
- [ ] Execute primary batch `b09` only after its own explicit approval.

## P2: Additional Adoption Evidence

- [ ] Consider optional target models and additional task classes only when
  their review and provider costs are justified.
- [ ] Define a normalized cost model before publishing provider-cost or
  cross-provider token comparisons.
- [ ] Consider provider latency measurements only with a reproducible sampling
  and reporting policy.

## P2: Future Format Work

- [ ] Treat finite recursive-schema representation as major-version work by
  default because `1.0.0` requires an explicit `unsupported` fallback.
- [ ] Require normative text, positive and negative fixtures, checker behavior,
  coverage notes, and compatibility analysis for every promoted feature.
- [ ] Keep experimental additions in candidate-only paths until their release
  scope and compatibility impact are explicit.

## Guardrails

- [ ] Do not broaden Stable `1.0.0` claims using candidate-only evidence.
- [ ] Do not send Live LLM provider requests without explicit approval and a
  stated task, target, and cost rationale.
- [ ] Do not choose a future version number until the intended change set is
  classified under the compatibility rules.
