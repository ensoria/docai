# Calibration .7: Preparation, Publication and Independent Review

The maintainer approved publication of the exact reviewed candidate.
The draft and candidate review sections below are historical.
Keep the frozen .6 package
and its stopped history unchanged. The .6 charge remains unknown; a
separate account lookup may clarify it without revising the ledger.
The one-time .7 Live authorization was consumed. No primary schedule
or further Live call is authorized.

## Scope

The [new draft](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/README.md)
uses the same tasks, models, conditions, settings, scoring and gate as .6.
It regenerates the order, all 24 IDs and five inputs. The gate requires all
24 runs, at least 23 automatic decisions, at most one exceptional run and
no incomplete response or unknown accounting. No predecessor results or
approval carry over.

The first .6 response was a completed OpenAI response, not a failed TLS
connection. A synthetic fixture reproduces the response shape without
private content. The .7 adapter extracts only final assistant text and
ignores empty reasoning content. The accounting policy accepts the observed
fixed echoes and zero tool counters, retaining strict rejection of unknown
charges. The new integration test failed before the correction and passed
afterward. A read-only diagnostic using the .6 response produced no .7
accounting issues and USD 0.117130. This is not a confirmed .6 charge.

## Budget basis

Use the [January standard rates](https://aistudio.google.com/docs/pricing#gemini-3.8-flash)
for Google throughout the window, including December. The other providers'
rates are unchanged. The December 28 check is documented in the
[cost packet](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/MODEL-COST-PREFLIGHT.md).
The single conservative basis avoids recalculation at the year boundary.
The threshold is USD 7.757864, up USD 0.555351 from .6, and 648,540 tokens.
These are stopping thresholds, not invoice guarantees. The local eligibility
window runs through January 31, 2027 UTC. Recheck official rates before
publication and Live. No recalculation is needed for the scheduled January
change or lower prices. Stop for unpriced categories, higher rates, changed
model settings or expiry. Do not extend the window on a frozen identity.

## Initial offline verification at 650a694

The isolated suite passed 739/739 across 26 files at concurrency four,
with no failures, skips, cancellations or TODOs. The 94 inputs plus the
separate authority produced the same runner revision as the working copy:
`sha256:a7d27cd627d7706e9cd98b63e6b677a9f7209c814456fb37fd6673735412e79e`.
All five regenerated inputs matched byte for byte. All five draft checks,
33 readiness checks and four registration tests passed. Dry-run provider
calls were zero. The .6 private-required freeze and history checks passed;
the stopped run still has 23 unattempted requests.

## Independent review follow-up

The independent review of `650a6943ca3a9fdde28129fbd0df5c7856c0d05c`
reproduced all 739 tests and confirmed the pricing and isolation checks.
It withheld acceptance: an unphased user message containing the correct
answer followed by an empty assistant final answer could pass grading.
The regression reproduced the missing stop before the fix.

The corrected extractor requires an explicitly typed assistant message
when an OpenAI output message is present. It rejects ambiguous sequences,
including mixed phased and unphased messages, and empty final answers.
The regression covers the real adapter with mocked HTTP, unknown accounting,
no score, verified retained evidence, a failed gate and no resend. A forged
passing record is rejected. The single unphased assistant message and the
ordinary final answer remain supported.

The first isolated rerun passed 739/740. An existing unknown-billing test
fixture omitted the role, so the new check rejected it before the intended
billing check. Adding the assistant role to that fixture restored its
original coverage. The corrected suite passed 740/740 in 26 files at
concurrency four with no failures, skips, cancellations or TODOs.
The 94 inputs and separate authority gave the same revision in isolation
and in the working checkout:
`sha256:c49f7629c757de514715752df427a87159140a610cce5302af196eebede0e265`.
The five regenerated inputs matched. All five draft checks, general
readiness and four registration tests passed. The .6 freeze and stopped
history passed again. No Live calls were made.

For the follow-up, compare to `650a694` and exercise these cases through
the adapter and verifier. Confirm the correct role even without a phase,
rejection of missing or non-assistant roles, and no fallback to an earlier
message or an agreeing top-level answer. Recheck the inventory and runner
revision. Do not accept the draft if mixed messages can supply an answer.

## Independent review

Compare the draft to `c0b3858`. Verify the .6 private-required freeze and
stopped history without modifying them. Check that the .7 draft has no
manifest, authority pin, Live stores or historical runtime dependency.
Review the synthetic OpenAI response, answer extraction, accounting and
history reconstruction. Confirm that nonzero tool usage, unknown billing
features, unsupported phases, nonempty reasoning content and missing write
durations under a 24h echo remain unpriced. Check the January boundary and
February expiry and reproduce the exact budget stop. Verify both the
matrix and the unchanged gate. Rebuild all five inputs in memory, compare
their bytes and verify the 94-entry inventory and separate authority.

Run the applicable [offline checks](OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md#calibration-7-frozen-live-not-authorized)
without credentials, Live approval or NODE_OPTIONS. Use disposable fixtures
for simulated execution. Run the full suite with only the inventory and
authority available, retaining read-only Git ignore rules. Check general
readiness in the original checkout. Report discrepancies, coverage and
whether the draft can advance to candidate preparation. Do not disclose
private inputs, credentials or answer text. Do not publish or send requests.

After independent acceptance, prepare and independently verify the exact
candidate. Obtain explicit publication approval, verify the published suite
and obtain independent publication review. Only after operator connectivity
checks and separate Live approval may the maintainer run the new batch.

## Independent acceptance and offline candidate

The independent reviewer accepted `ab2f2d20c5489f4b02ce2d41393cc9529044720f`
for candidate preparation. The previously misattributed answer and all
additional ambiguous message cases were rejected. Both valid assistant
formats passed. The reviewer independently confirmed the 740 tests, the
five draft checks, 33 readiness checks, four registration tests, budget
boundaries, 94 inputs and runner revision. The .6 charge remains unknown.

On 2026-12-28 UTC the official model IDs, reasoning settings, limits and
rates were checked again. The frozen proposal uses the January Google
rate basis as planned. All five regenerated inputs matched and all five
draft checks passed with zero provider calls. The local candidate was built
at `2026-12-28T06:37:08.399Z` and reproduced byte for byte with that timestamp.
The draft, null authority and absence of a manifest and Live state remain
unchanged. The candidate is not a publication or Live authorization.

- Ignored file: `docai-http/benchmarks/openapi-comparison/v3/private/calibration7-reviewed-freeze-candidate.json`
- Size: 28444 bytes
- Candidate SHA-256: `7412529322464a036cfaa86acf53d8c758330c1bfc30961e037dea9333405c65`
- Proposed canonical manifest SHA-256: `23a873ef59b9cf66ae66a78cde7c9d616845c0934eeca799e716349093118bdd`
- Artifact-set seal: `98f92e794712bc5e39e47720d9221de04847a58025dcd1260849fb1625a96511`
- Draft runner revision: `sha256:c49f7629c757de514715752df427a87159140a610cce5302af196eebede0e265`

## Independent candidate verification

Verify the local file read-only against the accepted draft. Independently
check its bytes, the canonical manifest and all 94 entries, including the
proposed plan in place of the draft. Verify the 93 non-plan entries and
Ruby/Psych identity in the artifact-set seal. Confirm that authority is
outside the inventory but included in the runner revision. Rebuild the
candidate in memory using the recorded timestamp and compare exact bytes.
Do not overwrite missing or mismatched data. Check the rate window and
report the outcome before requesting publication approval.

## Independent candidate verification result

At `e9d8d3ad060f4921a9c2b2626f77c56f5497ce2c`, the reviewer confirmed
that only three external records changed since the accepted draft. All
94 entries matched, with no omissions, duplicates or extras. Independent
calculation and in-memory regeneration matched all 28,444 candidate bytes
and the 25,429-byte canonical manifest. Both digests, the artifact-set
seal, Ruby/Psych identity and draft runner revision matched. The draft
authority was null and no published manifest or Live state existed.
The rate window was valid. This was a candidate check, not a new suite run.
Publication still requires explicit approval and a current model and rate
check. Live execution requires a separate decision.

## Formal publication

On 2026-12-28 UTC the maintainer approved freeze and publication, not Live.
The official model IDs, settings, limits and rates were rechecked immediately
before publication. The January rate basis remains valid through January 31,
2027 UTC. The candidate was rebuilt at the recorded time
`2026-12-28T06:37:08.399Z` and matched in full. The fixed authority was set
to the reviewed manifest digest and the publisher committed the plan and
manifest once. Both files matched the candidate byte for byte.

All seven offline checks passed: frozen plan, public and private-required
freeze, parity, evidence ledger, cost and dry run. All five generated
inputs matched. No publication lock or Live state remained, and the dry
run made zero provider calls. The published runner revision is
`sha256:f140c6b65c728a699f3b65b70b7e69ec99de72a0bc010b732af6e4500eaf4e3f`.
The readiness registry now includes four .7 checks in addition to the
historical checks. All 37 checks and four registration tests passed.

The full published suite passed 740/740 in 26 files at concurrency four,
with no failures, skips, cancellations or TODOs. Live requires separate approval.

## Independent publication verification

The independent review of `0eb7a7308589b27b0f284e09dfa5bced647f086a`
matched the published plan and manifest to the approved candidate in both
directions. All 94 entries, the authority, artifact-set seal, Ruby/Psych
identity and published runner revision matched. All seven offline checks,
740 tests, 37 readiness checks and four registration tests passed. The
dry run made zero provider calls. No publication lock or Live state was
present. The review did not check current provider rates or TLS. Operator
connectivity checks and separate Live approval are still required.

## Operator preflight

The maintainer reported TLS OK for OpenAI, Anthropic and Google in the
intended local terminal. This confirms connectivity, not account access.
On 2026-12-28 UTC the published pair and authority matched the approved
candidate again. The private-required freeze passed and no Live state
existed. The official model IDs, reasoning settings, limits and rates
remained within the reviewed basis. The January Google rates cover the
scheduled change without recalculation. The window ends on 2027-01-31 UTC.
The 24-request batch required separate explicit Live approval.

## Live authorization

The maintainer approved one invocation of the frozen .7 batch in their
local terminal, with 24 planned requests, eight per provider. No agent
execution, resend, successor or primary benchmark is authorized.

## Live outcome

The operator ran the batch on 2026-12-28 UTC. Five attempts received five
responses, with 19 requests unattempted. The runner stopped with
`accounting-unknown`. History verification reported no failures. The gate
failed on schedule coverage, condition pairs, implementation defects,
accounting and automatic coverage (4 of 23 required). There were no
terminal transport or provider errors and no incomplete responses.

The four OpenAI upload-document-request responses passed JSON and output
contract checks but failed semantic grading in all four conditions. Shared
failure categories were `common-create-idempotency`,
`documents-metadata-content-type` and `documents-documented-validation`.
The last compares a complete validation collection, so extra or missing
entries can both cause a mismatch. These four runs do not establish a
comparative result. Audit the source, task contract and grading predicates
before changing the evaluation design.

The fifth attempt, Anthropic with openapi-sliced, started at
2026-12-28T07:18:41.773Z. Its stop reason was `end_turn`. All three
unrecognized top-level fields (`container`, `stop_details`, `diagnostics`)
were null. The usage ledger had no issues, but the envelope check rejected
those fields, so the run was an unscored implementation defect. Pricing
9,432 input and 5,125 output tokens alone yields USD 0.070114 for diagnosis
only. The retained charge remains unknown. The four known estimates total
USD 0.555685, not the full batch charge. Preserve .7 unchanged. Do not
resume or resend it.
