# Calibration .7: Draft and Independent Review

The maintainer authorized preparation only. Keep the frozen .6 package
and its stopped history unchanged. The .6 charge remains unknown; a
separate account lookup may clarify it without revising the ledger.
No .7 freeze, publication, Live call or primary schedule is authorized.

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

## Offline verification

The isolated suite passed 739/739 across 26 files at concurrency four,
with no failures, skips, cancellations or TODOs. The 94 inputs plus the
separate authority produced the same runner revision as the working copy:
`sha256:a7d27cd627d7706e9cd98b63e6b677a9f7209c814456fb37fd6673735412e79e`.
All five regenerated inputs matched byte for byte. All five draft checks,
33 readiness checks and four registration tests passed. Dry-run provider
calls were zero. The .6 private-required freeze and history checks passed;
the stopped run still has 23 unattempted requests.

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

Run the [offline checks](OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md#calibration-7-offline-draft)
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
