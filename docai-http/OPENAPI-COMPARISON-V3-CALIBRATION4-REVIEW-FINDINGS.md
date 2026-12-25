# Calibration 4 Independent Offline Review Findings

Reviewed draft: `30fe9181e7f1bd438b8e34d88dca0e59d704f9ae`, 2026-12-22 UTC.
The two independent reviewer scopes were benchmark methodology and provider
accounting/retained execution. Both require corrections. The separate authority
review remains outstanding. No production freeze or Live inference is approved.

Paths beginning `C4/` below refer to
`docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/`.
Line references identify the reviewed commit, not future edits.

## Methodology And Grading

| ID | Severity | Review finding and reference | Proposed correction |
| --- | --- | --- | --- |
| M1 | High | Checkout authentication omitted or path parameter inconsistent with wire path still passes (`C4/continuity/tasks.json:2149`, `runtime/answer-values.mjs:92`). | Add source-backed authorization and request-parameter checks, including consistency with expanded paths. Map each scored fact to condition availability. |
| M2 | High | Undocumented multipart part or invented metadata filename obligation still passes (`C4/continuity/tasks.json:1018`, `:1046`, `runtime/semantic-predicates.mjs:39`; Stable source `complete-openapi.yaml:179`). | Check closed multipart membership and contradictory validation constraints without inventing requirements. |
| M3 | High | Correct literal payment amount/currency fail when equivalent task-input references are expected (`C4/runtime/semantic-predicates.mjs:81`, `:124`; `contract.mjs:137`). | Resolve known supplied task inputs for value comparison where reference identity itself is not measured; retain reference/dependency checks when they carry execution meaning. |
| M4 | Medium | A documented additional ambiguous-payment recovery is rejected solely because the canonical inventory omits it (`C4/runtime/semantic-predicates.mjs:39`, Stable `valid/full/workflows/checkout.md:36`). | Accept additional source-supported policies when consistent with the answer contract and safety rules; retain rejection of contradictory or undocumented recovery. |
| M5 | Medium | Missing available bearer-auth member is a semantic failure but lacks missed-fact diagnostics (`C4/runtime/semantic-predicates.mjs:51`, `:165`). | Distinguish omitted available required facts from unavailable facts and explicit incomplete collection knowledge. |
| M6 | Medium | Duplicate contradictory JSON member names are silently collapsed before scoring (`C4/runtime/parser.mjs:33`). | Strictly reject duplicate object members before lossy parsing, including escaped-equivalent names; classify as an ambiguous/invalid answer representation, not a semantic pass. Document the layer treatment before Live. |

The methodology reviewer reproduced the six findings using synthetic probes.
Parity passed all six tasks, the ledger reported 89 measured and two contextual
facts, and all 24 rendered prompts had matching system/task/output instruction
segments across conditions. No private expected-answer leakage was identified
in those instruction segments. These checks establish parity for existing
predicates, not their completeness. Focused methodology tests: 250/250 passed.

## Provider Accounting And Retained Execution

| ID | Severity | Review finding and reference | Proposed correction |
| --- | --- | --- | --- |
| E1 | High | Retained graded content is not reconstructed from native response content (`C4/runtime/record.mjs:143`, `evidence-verifier.mjs:310`). | Use common provider-specific answer extraction for adapters and retained-evidence verification. Require consistency and adjust synthetic fixtures to represent their actual native content. |
| E2 | High | Completed responses with invalid/unknown accounting can receive normal semantic scores despite a terminal stop (`C4/runtime/evidence-verifier.mjs:53`, `:310`, `runner.mjs:214`). | Apply the approved implementation/accounting outcome before semantic grading; preserve evidence and terminal stop semantics. |
| E3 | High | Malformed successful native content can throw before charge-bearing raw response/usage is stored (`C4/runtime/openai-adapter.mjs:48`, `anthropic-adapter.mjs:49`, `runner.mjs:209`, `:369`). | Separate retention of the response from answer extraction; safely represent malformed/nonrepresentable bodies and stop conservatively when accounting cannot be established. |
| E4 | Medium | Google modality breakdown can contradict aggregate usage without invalid accounting (`C4/runtime/provider-usage.mjs:144`). | Verify provider documentation for completeness and units of each optional supplied breakdown; reconcile supported aggregates without double counting, stop on unexplained contradictions. |
| E5 | Medium | Per-run sorted attempts do not establish original global serial execution order or nonoverlap (`C4/runtime/evidence-verifier.mjs:458`, `:510`). | Validate the canonical schedule and actual recorded order/timestamps in normal verification and crash reconciliation without changing retry/stop policy. |

The execution reviewer verified supported disjoint accounting, native model
binding, excluded Anthropic iterations, durable stop checks and the numerical
24-case gate thresholds, subject to the above findings. Focused usage, billing,
adapter tests: 75/75 passed. E1-E5 are source-review findings requiring targeted
regression reproductions before correction; the exact provider interpretation
for E4 requires current official evidence. The approved design explicitly states
implementation/accounting defects must stop and preserve evidence without a
model semantic score.

E4 source research (2026-12-22 UTC): the [Interactions usage schema](https://aistudio.google.com/api-reference/interactions-api)
defines separate modality breakdowns for prompt, cache, generated responses and
tool-use prompt totals. Its example reports matching input text breakdown and
aggregate. The [GenerateContent usage metadata](https://aistudio.google.com/api-reference/generate-content)
also associates the four detail arrays with those respective counters; the
prompt aggregate includes cached content, and thought tokens are separate from
candidate output. The sources do not promise that an omitted detail array is
zero or explicitly guarantee completeness for every future response. Under
the existing bounded text/no-tools policy, accept absent optional details;
where details are supplied require their supported text counts to agree with
the corresponding aggregate, rejecting inconsistent or ambiguous evidence
without adding those counts to billing. This is a conservative domain policy,
not a claim that every provider response must have a complete breakdown.

## Remediation Checklist

Do not change model panel, task IDs, four comparison conditions, request count
or reliability threshold (23 automatic decisions, at most one exceptional run).
Do not modify historical Live-used packages or Stable fixture sources to make
the successor checks pass. The listed corrections must be performed offline.

- [x] Independently review methodology/grading and provider/retained execution.
- [x] Record findings, passing checks and limitations before any correction.
- [x] Confirm required semantic coverage (maintainer approved Option A): include the missing source-backed
  constraints within the already designated tasks (recommended), rather than
  narrowing tasks to the previously incomplete predicate inventory. Update the
  predicate ledger and validate each condition's actual evidence availability.
- [x] M1-M2: implemented and independently accepted exact safety/request and
  multipart boundaries, red/green source-mapped regressions and ledger coverage.
- [x] M3, M5: fixed literal/reference value equivalence and available-fact
  diagnostics; retained identity-bearing reference checks. Scoped review accepted.
- [x] M4: ambiguous-payment recovery correction passed; the independent review
  exposed a second documented rejected-payment recovery variant still rejected.
  Added bounded documented optional recovery variants, no new required fact.
  Focused117/117, related206/206, and independent followup accepted. The ledger
  now has 97 measured and 10 contextual rows; all six tasks pass parity.
- [x] M6: specified duplicate-member classification prospectively; added parser,
  contract/grade and full retained-response regression coverage as applicable.
  Methodology and retained-native integration independently accepted.
- [x] E1/E3: specified native text extraction and response-bearing malformed
  evidence handling; added provider adapter, retained record and verifier tests.
  Closed competing representations, malformed containers, lossy numeric parsing,
  safe malformed-wire redaction and residual nested native answer shapes.
  Round2 author36/36, final independent focused28/28; review approved.
- [x] E2: preserve charge-bearing evidence while separating non-score outcomes
  from semantic results; independently accepted durable stop, gate and reporting
  coherence, subject to E1/E3 correctly detecting unsupported native evidence.
- [x] E4: checked current Google usage detail semantics; corrected contradictory
  or duplicate supplied counters for both supported envelopes. Targeted red
  0/2, covering77/77, independent review accepted. Added reviewer-recommended
  missing aggregate/detail and invalid count cases; covering77/77 rerun passed.
- [x] E5: added positive and negative canonical serial-order tests including
  retained-state reconciliation and existing retry/stop cases. Scoped review accepted.
- [x] Rerender and remeasure inputs; same 24 prompt identities, regenerated
  private prompts/metrics and candidate USD7.202513 / 648540-token stop using
  unchanged December rates. Cost tests12/12 and exact-budget regression1/1.
  Recheck current pricing before freeze and preserve expiry checks.
- [x] Run the complete successor suite, full readiness and zero-call checks;
  independently rereview the corrected methodology and execution areas.
  All eleven findings independently accepted in their respective scopes;
  719/719 offline tests passed with no skips, release readiness passed under
  the approved historical verification policy, and all five draft checks
  passed (2026-12-24 UTC). Canonical schedule, private prompts and context
  metrics matched regenerated bytes; dry run made zero provider calls.
- [ ] Complete independent review of the authority/transaction boundary and
  final complete draft. Use the separate reviewer procedure in
  [preflight follow-up](OPENAPI-COMPARISON-V3-CALIBRATION4-PREFLIGHT-FOLLOWUP.md)
  if an external reviewer is required.
- [ ] Only after review acceptance, complete the actual freeze and request
  separate Live approval.

These findings are not failing Live results, and no synthetic score should be
published as evidence of DocAI HTTP superiority. The pre-remediation 665/665
passing test history is retained, not reinterpreted as independent acceptance.

## Independent Integration Review Follow-up

External review of commit `83babfefc7e5e700c8ad6485683ae524f4875399`
confirmed 719/719 tests and the basic freeze design, but returned
revise-and-rereview (three blocking, two important, one minor findings).
The previous eleven scoped findings remain closed; the following six are
tracked separately. No production publication or Live authorization.

- [x] B1 (blocking): require authoritative frozen-package verification within
  runner preflight; do not delegate acceptance to the caller. The direct
  preflight tests reject caller validators, stale revision, absent manifest
  and null authority; execution rechecks the published package.
- [x] B2 (blocking): reject duplicate native JSON member names, including
  decoded-equivalent names; retain redacted wire evidence and stop with
  unknown accounting. Adapter and durable-stop regressions passed.
- [x] B3 (blocking): incorporate supplied OpenAI output-item completion
  states in shared completion derivation; do not score incomplete answers.
  Adapter and retained-run regressions passed.
- [x] I1 (important): validate historical frozen domain inputs at the
  authenticated catalog date, keeping current-date checks for new publication
  and sends. Regression passed for post-expiry check and zero sends.
- [x] I2 (important): ensure exclusive batch execution ownership before
  retained state is read and before any provider send; verify with concurrent
  process regression tests. Both competing-process tests passed: normal
  completion permits verified resume without resending, and a killed owner
  leaves its lock and unresolved intent intact without additional sends.
  The documented scope is one designated local checkout.
- [x] M1 (minor): distinguish the previous 719-test success from pending
  integration acceptance in package documentation.
- [x] Run the full successor suite and release readiness again after all
  corrections: all 26 test files, 727/727 tests passed, no failures or skips;
  release readiness passed under the approved historical policy.
  Test processes had real credentials and Live authorization removed;
  all provider responses were synthetic.
- [x] Obtain the independent re-review of commit
  `8639042e6ed5e62855a56466b101a26147b38f7c`. It reproduced 727/727 tests,
  closed B1, B2, B3 and I1, and accepted the lock and crash behavior in I2.
  I2 and M1 were partially closed; the remaining issues are tracked below.

## Independent Re-review Follow-up

The re-review accepted the freeze design and benchmark methodology, but
withheld overall acceptance pending two follow-ups:

- [x] F1 (blocking; remaining I2): make Live execution use the canonical
  per-version on-disk ledger under the execution lock. The runner no longer
  accepts any caller-provided store. Tests use the same paths in disposable
  sealed checkouts and synthetic transport.
- [x] F2 (minor; remaining M1): sync the package README, TODO and review
  record with the independent re-review and outstanding acceptance gate.
- [x] Verify both F1 terminal paths and rerun the complete successor suite.
  In both cases (one send followed by an accounting-unknown stop, and all
  24 sends completed), alternate file and memory stores were rejected and
  a fresh preflight with canonical storage made no additional sends.
  All 26 test files passed (729/729, no failures, skips or cancellations)
  at test concurrency 4; readiness and the zero-call dry run also passed.
- [x] Obtain independent scoped review of F1/F2. A fresh reviewer accepted
  both changes at `8067324de7b8d584513e52b1e63c9e9f3f0799e8` against
  `8639042e6ed5e62855a56466b101a26147b38f7c`, without new findings.
  Both F1 tests passed independently; stopped and complete send counts
  stayed at 1 and 24 respectively. The reviewer inspected the CLI and
  documentation but did not rerun the full suite or review unrelated areas.
- [x] Obtain the final integration review of
  `6514470e722165a02436bb9c1e04d26964a5987b`. The reviewer confirmed F1/F2,
  reproduced 729/729 tests and withheld approval on a new blocking issue.

## Final Integration Review Follow-up

- [x] G1 (blocking): a completed HTTP 200 OpenAI response with a non-null
  native error was scored as a pass, allowing all 24 runs through the gate.
  The shared completion check now vetoes success for all three providers
  when a top-level error is non-null. A null or absent error remains neutral.
  Three focused regressions failed before the correction and passed afterward:
  adapter completion, retained evidence verification and a 24-run synthetic
  batch. The batch retained its verifiable charges, scored 23 passes and
  one not-evaluated response, and failed the gate without any resend.
- [x] G2 (minor): clarify the difference between scoped F1/F2 acceptance
  and pending whole-package acceptance in the package README.
- [x] Independent scoped review of the six package and test files against
  `6514470` found no regressions and reproduced all three G1 tests.
  The adapter and evidence tests cover all providers; the 24-run scenario
  uses OpenAI. This verdict covers the correction, not the whole package.
- [x] Verify the corrected draft: 732/732 tests passed across 26 files at
  concurrency 4, with no failures, skips or cancellations. Release readiness
  and all five draft checks passed, with zero provider calls on dry run.
  Regenerated schedule, prompt and context metric bytes matched.
- [x] Final independent review accepted the entire draft at
  `9929a60ea00aaa34139e4a8c4fce7986f162f699`, with G1 and G2 closed and
  no new findings. All 732 tests passed independently. Three disposable
  24-run batches, one per provider with a contradictory native error,
  each retained the responses and charges, scored 23 passes and one
  not-evaluated run, and failed only the incomplete-response gate check.
  Resuming added no sends or ledger writes. The verdict permits phase7B,
  not Live execution.

## Phase7B Publication And Verification

The 2026-12-24 UTC catalog recheck matched the December candidate.
Independent verification confirmed the 94-entry inventory and the exact
manifest digest before the one-time publication at 2026-12-24T23:55:50.220Z.
Private-required verification, plan, parity, ledger, cost and zero-call
dry-run checks passed. The frozen package has no retained Live runs.

Post-freeze verification exposed two draft-only assertions in
`openapi-comparison-v3-calibration4-cost.test.mjs` (lines 33 and 210).
The tests read the published plan as if it were a draft. These failures
are not waived. Preserve the frozen files and block Live pending disposition.

The complete post-freeze run (26 files, concurrency 4) passed 730/732,
with two failures and no skips or cancellations. In a disposable checkout
with the same runtime, test and cost inputs, the exact draft plan from
`9929a60` passed all 12 cost tests; the published plan passed 10/12.
Line 33 expects a draft to fail frozen validation, but the published plan
is valid. Line 210 expects the draft rejection, but the frozen plan reaches
the missing-manifest-input check and is rejected there. Neither failure
demonstrates an incorrect price or an authorized send.

The published plan and manifest matched the reviewed candidate byte for
byte. The manifest SHA-256 is `fb7c68e0be9146105e9318e19b5993e1c4e431d7b6688b575d31f422bad837dd`.
The runner revision is `sha256:cdc13df20799257dd8688412076cadefd5fb3742c2c04948a233a2e55f9dc0fd`.
General readiness and its four shared integration tests passed. Historical
.3 evidence verified; its gate still failed as recorded. These results
do not replace the unsuccessful post-freeze suite.
