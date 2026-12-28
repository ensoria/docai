# Calibration .5 Preparation and Review

## Decision and scope

The maintainer selected Option A: preserve the frozen .4 package and its
730/732 post-freeze result, and correct the two lifecycle assumptions in a
new identity. The baseline is `3d75e2d`, with the [reviewed .4 design](OPENAPI-COMPARISON-V3-CALIBRATION4-DESIGN.md)
and [publication record](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md#phase7b-publication-and-verification).
No waiver, rebaseline, copying of a predecessor authority or reuse of Live
approval is allowed. The .4 draft passed 732/732; its frozen cost suite
passed 10/12. Its unchanged private-required freeze check still passes.

The [successor package](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/README.md)
was prepared as a draft and is now frozen. It retains the two tasks,
three providers, four conditions, one repetition, output settings and
reliability criteria. The plan ID changes the deterministic condition
order; all 24 identities and private prompt inputs are regenerated. The
versioned contracts and accounting policy IDs are local to .5. No new
scoring semantics or provider behavior is intended.

The [candidate](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/MODEL-COST-PREFLIGHT.md)
was checked on 2026-12-25 UTC. Recalculation yields 648,540 tokens and
USD 7.202513 as stopping thresholds. Valid through 2026-12-31 UTC only.
If rates expire before publication, refresh the draft packet and review
the new numbers. The prior .4 packet does not authorize .5.

## Exact budget correction

The initial complete draft suite passed
732/733, with one failure and no skips or cancellations. The scoped
independent migration review confirmed lifecycle isolation, the matrix,
the regenerated inputs and the pricing packet, but did not run the suite.
It is not acceptance of the budget issue below.

The exact-budget test in `openapi-comparison-v3-calibration5-integration.test.mjs`
expected the runner to stop on attempt 9, but the synthetic run reached 24.
The exact amount is 576,199 OpenAI long-cache-write tokens at USD 12.50 per
million plus 34 Google input tokens at USD 0.75 per million, or USD 7.202513.
Adding the per-attempt binary floating-point charges yields
7.202512999999999, below the .5 ceiling of 7.202513. The changed condition
order also changes the order of price projection sums; the stored .4 ceiling
was 7.202512999999999. No Live requests occurred.

The maintainer approved Option A: exact integer nanodollars for charging,
projection, budget comparison, retained verification and reporting. The
original synthetic charge sequence is unchanged. The three focused
regressions failed before the fix and passed afterward. The runner stopped
at attempt nine and the verified report matched the exact ceiling. The
recalculated provider maxima are USD 4.996010, 1.651152 and 0.555351.
All 24 permutations of the four nonzero charges gave the same total.
The approved rates, token ceiling and USD ceiling did not change.
The independent scoped review found no correctness issues and confirmed
the exact boundary calculation. It did not run the full suite or approve
publication. The corrected draft passed all 735 offline tests in 26 files
at concurrency 4, with no failures, skips or cancellations. The five draft
checks, byte comparisons, release readiness and .4 private-required freeze
check also passed. The dry run made zero provider calls.

## Historical dependency follow-up

Independent review of `04f9ab938aba66c7c28bfe3e8fccd852e5353f31`
reproduced all 735 tests and confirmed the exact budget correction. It
withheld approval because the .5 inherited plan suite invoked the .1 freeze
CLI, which reads historical inputs outside the successor inventory.
The cross-version test was removed from the .5 suite. General release
readiness still invokes `freeze-openapi-comparison-v3.mjs --check` and
passed, including its four registration tests. No historical files changed.

The isolated .5 suite passed 734/734 across 26 files at concurrency 4,
without failures, skips or cancellations. A disposable directory contained
only the 94 inventoried files plus the separate authority module. No
historical package, v2 inputs or .1 CLI were present. The directory was
inside the local Git checkout for the existing ignore-rule check.
All five regenerated files matched byte for byte, and the five draft checks
passed with zero provider calls. The draft remains unpinned and unpublished.

## Freeze preparation decision

The independent re-review of `04239a2823d24da950f0d03e9317b16a5c616011`
accepted the whole draft for freeze preparation. It reproduced 734/734
tests outside the checkout using the 94 inputs and separate authority
module, with Git's work tree directed to the temporary directory. It
verified the inventory and runner revision, and confirmed that the .1
check still runs in general readiness and propagates failures. No blocking
or important findings remained. The minor runbook count was corrected.
This is not permission to publish or execute Live.

The official catalog, request settings and pricing were rechecked on
2026-12-25 UTC against the sources in MODEL-COST-PREFLIGHT.md. The three
model IDs, 16,384-token cap, reasoning settings and all applicable rates
match the candidate. The rate window still ends on 2026-12-31 UTC.
Recheck immediately before publication; do not extend the window or
substitute rates without a new review.

## Prepared offline candidate

The offline candidate was prepared at `2026-12-25T05:07:19.002Z` in
`docai-http/benchmarks/openapi-comparison/v3/private/calibration5-reviewed-freeze-candidate.json`.
This ignored local file is not a published manifest. A separate reviewer
verified all 94 entries, including both private inputs, the final plan,
the artifact-set seal, the Ruby/Psych identity and the exact manifest bytes.
The approved draft's only package changes in the proposed plan are status,
model IDs and freeze metadata. At preparation time the candidate was not installed.

- Candidate file SHA-256: `cbcb9a5909a7246c02d9ecee55d73ac195707aa78bfb10a250c89b3b9272e9fb`
- Proposed canonical manifest SHA-256 (including final LF): `07084b07c49459651e10360ea38eb2de10f07f23bc15cf77fa947f5ddf737666`

All five regenerated inputs matched, all five draft checks passed, dry-run
provider calls were zero, and general readiness and .4 private-required
verification passed. Only external records changed since the reviewed commit.
Before publication, verify the exact candidate again and confirm the current
rate window. The authority was null and the production plan was a draft.

## Formal publication

The maintainer approved the exact candidate for freeze and publication only.
On 2026-12-25 UTC the official model specifications, reasoning settings,
token limits and standard rates were rechecked against the recorded packet.
Rebuilding from the current inputs at the reviewed timestamp reproduced
the exact candidate bytes. The fixed authority was set to the reviewed
manifest digest and the publisher committed the plan and manifest once.
The published bytes matched the candidate. The freeze timestamp is
`2026-12-25T05:07:19.002Z`, as recorded in that candidate.

The frozen plan, public and private-required freeze checks, parity, evidence
ledger, cost validation and zero-call dry run passed. All five generated
inputs matched the regenerated bytes. No Live stores were created.
Frozen runner revision: `sha256:a0275f36e50ca1d28ebf51536fa1871672b072b2993acaf5dd1f19835505b77f`.

The complete post-publication suite passed 734/734 across 26 files with
concurrency 4, no failures, skips or cancellations. General release readiness
and all four shared registration tests passed. Historical .2 and .3 artifact
integrity passed; runtime reproduction remains `not-reproduced` for both.
The independent post-publication review confirmed all 94 hashes, the
published pair, the runner revision, the readiness registry and the
operator handoff. Its documentation finding was resolved by labeling the
draft instructions historical. Live execution still requires separate approval.

## Independent review handoff (historical draft instructions)

The following instructions apply only to the pre-publication review at
`04239a2`. Use the [current runbook](OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md#calibration-5-frozen-not-authorized-for-live)
for frozen checks, including `check-plan.mjs --frozen` and
`freeze.mjs --check --private-required`.

For the follow-up, compare the new commit with `04f9ab9` and confirm that
the .5 suite needs no historical package, while general readiness still
verifies .1. For the full migration, compare against `3d75e2d`. The package and all
`openapi-comparison-v3-calibration5-*.test.mjs` and
`calibration5-*-helpers.mjs` files are new. Compare them to .4 after
accounting for versioned identifiers, dates, regenerated data, lifecycle
tests and the approved fixed-point correction. Verify the following:

- The .4 manifest, authority, runtime, tests and retained inputs remain
  intact. The .5 draft has no published manifest, active root or run state.
- The cost tests use an isolated validated draft for draft-only assertions
  and the actual plan for candidate data. The new plan test runs all 12 cost
  tests against a disposable sealed checkout. Confirm neither case skips
  assertions, and check that the fixture cannot write to the real package.
- Check the exact budget boundary, including one nanodollar below and above,
  charge order, unknown usage, stored evidence and recovery. The original
  nine-attempt scenario must stop without a resend on re-entry.
- The 24-cell matrix, six source mappings, grading, rates, completion,
  private evidence, exclusive ownership and stop/resume rules are unchanged.
  Verify the new order, regenerated bytes and exact cost envelope.
- The inventory includes all 26 tests and four helpers, both private inputs,
  and the current Stable sources/projections; historical packages are not
  dependencies. Check whether the draft is ready for one-time publication.

Use only offline tests, with real credentials and Live approval absent.
Do not edit files, set an authority, publish or send provider requests.
The private inputs are local and ignored; regenerate them using the package
builder in a disposable checkout if absent. Never send them for review.

```sh
(
  unset OPENAI_API_KEY ANTHROPIC_API_KEY GOOGLE_API_KEY GEMINI_API_KEY
  unset DOCAI_LIVE_LLM_APPROVED_CALIBRATION DOCAI_LIVE_LLM_APPROVED_BATCH NODE_OPTIONS
  node --test --test-concurrency=4 docai-http/tools/tests/openapi-comparison-v3-calibration5-*.test.mjs
  node docai-http/tools/check-release-readiness.mjs
  runtime=docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime
  node "$runtime/check-plan.mjs"
  node "$runtime/check-parity.mjs"
  node "$runtime/check-evidence-ledger.mjs"
  node "$runtime/estimate-cost.mjs"
  node "$runtime/run-calibration.mjs" --dry-run
)
git diff --check 3d75e2d..HEAD
```

Report the reviewed commit, findings with file and line references, test
counts, anything unverified, and an explicit accept or revise verdict.
The review does not authorize Live use.

## Publication gates

- [x] Preserve .4 and isolate .5 authoring, execution and tests.
- [x] Regenerate the candidate, schedule, prompts and metrics. Confirm
  byte equality, 94 inventory entries including two private inputs, all
  five draft checks, zero dry-run calls and general readiness.
- [x] Run the focused lifecycle checks: 37/37 including the sealed cost
  suite. Keep the full draft and actual post-freeze runs separate.
- [x] Run the initial full draft suite: 732/733, one exact-budget failure.
- [x] Implement the exact budget correction and rerun the focused regressions.
- [x] Verify all successor tests on the corrected draft: 735/735 passed.
- [x] Remove the historical dependency and verify the isolated suite:
  734/734 passed, with .1 verification retained in general readiness.
- [x] Obtain independent draft acceptance and recheck models and rates.
- [x] Prepare and independently verify the exact final candidate.
- [x] Obtain authorization for the one-time freeze and publication.
- [x] Publish once and verify the private-required freeze.
- [x] Run the full suite on the published package: 734/734 passed.
- [x] Register deterministic successor checks, verify historical readiness
  and review the frozen handoff.
- [x] Obtain separate explicit approval for the 24-request Live batch.
- [x] Record the terminal outcome on 2026-12-27 UTC: one OpenAI transport
  failure, no confirmed response, unknown cost, 23 requests not attempted.
  Retained verification passed and the gate failed. Preserve the stopped
  checkpoint; see the [runbook](OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md#calibration-5-frozen-live-stopped).
- [x] Record the maintainer's usage lookup: no matching OpenAI activity
  was visible. Accounting remains unknown. Preserve .5 and prepare a
  [separate .6 draft](OPENAPI-COMPARISON-V3-CALIBRATION6-PREPARATION.md).
