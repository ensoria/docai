# Calibration 4 Preflight Follow-up

Checked on 2026-12-22 UTC. This is research and a decision record, not a freeze,
independent review approval or permission to send requests. The 2026-11-13
candidate has expired. A refreshed December draft candidate is recorded separately
in `calibrations/3.0.0-calibration.4` under the benchmark tree.

## Model And Pricing Recheck

The approved model panel remains documented; no substitution is proposed.
Account availability and actual model identity have not been tested.

| Exact model | Uncached input | Cache read | Cache write (short/long) | Generated output |
| --- | ---: | ---: | ---: | ---: |
| gpt-5.6-sol | 5 | 0.50 | 6.25 / 12.50 | 30 |
| claude-sonnet-5 | 2 | 0.20 | 2.50 / 4 | 10 |
| gemini-3.8-flash (through 2026-12-31) | 0.75 | 0.075 | outside policy | 3.75 |
| gemini-3.8-flash (from 2027-01-01, announced) | 1.50 | 0.15 | outside policy | 7.50 |

Rates are USD per million tokens, standard first-party service, text, and
within the selected short-context pricing tier. OpenAI's previous promotional
rates are no longer listed. Its exact model documentation confirms the
922,000-input, 128,000-output limits, medium reasoning and 272,000 pricing
boundary. Anthropic's model is still active legacy, with adaptive thinking,
default high effort and retirement no earlier than 2027-06-30. Google documents
medium thinking and 1,048,576 input/65,536 output limits; thought tokens are
included in the generation cap.

Official sources reviewed:

- [OpenAI model including limits and rates](https://developers.openai.com/api/docs/models/gpt-5.6-sol.md)
- [OpenAI pricing](https://developers.openai.com/api/docs/pricing)
- [OpenAI cache behavior](https://developers.openai.com/api/docs/guides/prompt-caching)
- [OpenAI Responses API reference (Markdown)](https://developers.openai.com/api/reference/resources/responses/methods/create.md)
- [Anthropic model, lifecycle and prices](https://platform.claude.com/docs/en/models/sonnet-5/overview)
- [Anthropic thinking](https://platform.claude.com/docs/en/build-with-claude/thinking)
- [Anthropic caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Anthropic adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive)
- [Anthropic version-selected Messages reference](https://platform.claude.com/docs/en/api/messages/create?version=2023-06-01)
- [Google model](https://aistudio.google.com/docs/models/gemini-3.8-flash)
- [Google dated Standard pricing](https://aistudio.google.com/docs/pricing#gemini-3.8-flash)
- [Google combined thinking/output cap](https://aistudio.google.com/docs/thinking#token-limits)
- [Google Interactions reference](https://aistudio.google.com/api-reference/interactions-api)

## Prospective Cost Scenarios

Using the existing approved planning quantities (84537 contingent input tokens
and 131072 generated tokens per provider), and the largest applicable disjoint
input category as in the previous packet:

| Scenario | OpenAI | Anthropic | Google | Total USD |
| --- | ---: | ---: | ---: | ---: |
| Through 2026-12-31 | 4.98887250 | 1.64886800 | 0.55492275 | 7.19266325 |
| Announced 2027-01-01 rates | 4.98887250 | 1.64886800 | 1.10984550 | 7.74758600 |

Request count remains 24, projected token stop remains 646827, and the per
request generation cap remains 16384. These are planning scenarios, not
provider invoices or approved execution limits. Do not select January prices
automatically or claim the forecast rates were observed on January 1.

The December scenario is now the regenerated draft candidate, valid through
2026-12-31 UTC. The January scenario remains forecast-only. Still recheck all
official documentation immediately before publication, after the outstanding
review. If the candidate has expired, regenerate and review it again before
publication. Do not extend an expired packet's validity or select January
prices automatically. If execution must span a pricing transition, explicitly
review the pricing-period and stop-policy design before freezing.

After the later independent methodology review corrections, the same 24
prompt identities were regenerated on 2026-12-22 UTC. The revised draft packet
uses 232101 approximate input tokens, 255324 contingent input, 393216 generated,
and a 648540 projected token stop. Its December cost stop is USD7.202513
(machine value remains unrounded), superseding the earlier scenario above.
The exact model panel and December rates are unchanged. A future January
estimate must be recalculated from the revised metrics and freshly checked
official rates, not copied from the earlier scenario.

Verification: candidate estimator reported `candidate-valid-not-authorized`.
The independent pricing reviewer approved the updated model/rate packet with
a minor stale-date documentation finding (corrected). The first full suite
found one old exact-cost boundary fixture; updating it to the December rates
restored its original exact-threshold assertion. Final full665/665 tests and
general release readiness passed. No prompts, production freeze or Live records
were changed.

## Historical Environment Decision

On 2026-12-22 UTC, a read-only SHA-256 comparison of every declared file in the
calibration.2 and calibration.3 manifests matched 69/69 and 77/77 respectively,
including the declared static private inputs. No retained Live outputs were
read. This establishes file-byte agreement with the existing manifests only.
The strict historical validators still report a runtime identity mismatch:
Ruby 2.6.10/Psych 3.1.0 recorded `universal.arm64e-darwin25`; the current host
reports `universal.arm64e-darwin26`. No historical manifest or runtime was changed.

Options for maintainer decision:

- A: Require genuine matching historical execution environments for strict
  historical verification. This preserves full original reproducibility
  requirements but requires an available compatible host or VM, potentially
  making general readiness dependent on old environments.
- B (recommended): Separate historical artifact integrity from historical
  environment reproduction. Preserve strict historical validation commands,
  manifest bytes, runtime checks and previously recorded results. Add a
  separately reviewed offline historical-integrity status to current readiness;
  require complete byte/inventory verification and report runtime reproduction
  as a distinct status, never as a pass on a mismatched host. Keep current
  calibration execution and freeze verification strict. This is more portable
  and honest about what is reproduced, but gives current readiness a different
  explicit scope and requires careful review of the new checker/gates.

Neither option authorizes rewriting old manifests, spoofing runtime identity,
or rerunning historical Live inference. The independent calibration.4 review
remains outstanding; these checks do not replace it.

### Selected Policy And Implementation

The maintainer approved B on 2026-12-22 UTC. Current readiness invokes the
new historical-integrity checker for calibration.2 and calibration.3. It
checks the original manifest byte digests from commit
`d2660cffe911f235f0135c9016355f76bd51c62e`, requires every declared file
(including the two static private inputs per version), and compares the
inventory discovered by the original version's collector. It does not read
retained dynamic run content. Missing static private inputs fail this complete
integrity check; the original public-only historical freeze commands remain
available on a matching host, with their original limits.

The checker reports `artifact_integrity: pass` separately from
`runtime_reproduction`. A matching Ruby identity triggers the original strict
`freeze.mjs --check --private-required`; a differing identity is explicitly
`not-reproduced`. A strict check failure with matching identity is a failure,
not an exception. The new readiness status does not authorize execution or
claim to reproduce historical model responses. Calibration.4 remains draft.

Verification on 2026-12-22 UTC: the integration suite and historical checker
tests passed 18/18, including manifest mismatch, changed content, missing
static input, inventory addition, and symlink tests for both versions.
`check-release-readiness.mjs` exited 0 with 69/69 and 77/77 verified files,
and `not-reproduced` for both historical runtime identities. The independent
historical-policy reviewer approved the implementation, with a coverage note
about both versions and runtime branches. Both-version negative coverage has
been added; the matching-runtime branch still requires a genuinely matching
host to exercise the original strict check. No historical bytes were edited.

## Independent Review History

This historical-policy review is separate from the outstanding calibration.4
review. Before production publication, an independent reviewer must inspect
the calibration.4 authority implementation and the current complete package
against the approved design and plan, including its source-ledger and prompt
parity, grading and accounting contracts, and offline regression evidence.
The previously interrupted authority review has no verdict. As of 2026-12-24
UTC, all eleven methodology and execution findings have been corrected and
independently accepted in their respective scopes (see the
[remediation checklist](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md)).
The full offline suite passed 719/719 with no skips, historical-policy readiness
passed, and all five draft checks passed with zero provider calls. Regenerated
schedule, prompt and context-metric bytes matched. Historical runtime
reproduction remains explicitly not reproduced under the approved policy.
This evidence supports, but does not replace, independent authority and final
integration acceptance. A subsequent external review of
`83babfefc7e5e700c8ad6485683ae524f4875399` reproduced 719/719 tests and
accepted the basic freeze design, but found three blocking, two important
and one minor issue. Track their corrections and re-review under
[integration review follow-up](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md#independent-integration-review-follow-up).
All six corrections have now been implemented and the complete successor
suite passed 727/727, with no failures or skips. Release readiness passed
under the approved historical policy. The independent re-review of
`8639042e6ed5e62855a56466b101a26147b38f7c` reproduced those results, closed
four findings and identified two follow-ups to complete I2 and M1.
Both are implemented and the complete successor suite passed 729/729.
An independent scoped review accepted F1 and F2 at
`8067324de7b8d584513e52b1e63c9e9f3f0799e8` and reproduced both terminal-path
tests. The final independent integration review of `6514470` confirmed F1/F2
and reproduced 729/729 but withheld approval over contradictory native
success and error signals. The correction passed scoped independent review,
732/732 offline tests, readiness and all five draft checks. The subsequent
independent review of `9929a60` accepted the entire draft for phase7B,
including the authority and publication design, with no new findings.
See the [final review follow-up](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md#final-integration-review-follow-up).
The review does not authorize Live requests.

## Phase7B Catalog Recheck

On 2026-12-24 UTC, the official model, pricing and request documentation
linked in the package's MODEL-COST-PREFLIGHT.md was rechecked without
inference. The three model IDs, 16,384-token caps, and medium/adaptive
default-high/medium settings remain supported. Standard rates and cache
rates match the December packet. Google promotional pricing ends
2026-12-31 UTC; the date and candidate inputs have not been extended.
The reviewed 24-request envelope remains 648,540 tokens and USD 7.202513
as stopping thresholds, not invoice caps or Live authorization.
The December 22 record remains the packet's original catalog date.

The one-time freeze is complete. The post-freeze suite failed two draft-only
cost assertions (730/732); Live remains blocked. See the
[publication and verification record](OPENAPI-COMPARISON-V3-CALIBRATION4-REVIEW-FINDINGS.md#phase7b-publication-and-verification).

### Independent Reviewer Handoff (Historical)

Review the current `3.0.0-calibration.4` draft in the benchmark directory against
the [approved design](OPENAPI-COMPARISON-V3-CALIBRATION4-DESIGN.md) and
[implementation plan](OPENAPI-COMPARISON-V3-CALIBRATION4-PLAN.md), including all
successor tests in `docai-http/tools/tests`. Start with the following questions:

- Does frozen-package acceptance and publication implement the separately
  approved exact-manifest authority and documented trust boundary? Are the
  retained plan/manifest transaction outcomes consistent with the design?
- Are the six canonical task contracts, source evidence and per-condition
  context availability faithful to the Stable source, without private expected
  answer leakage or an unfair advantage for any representation?
- Do semantic grading, usage accounting, provider completion checks and
  retained-evidence/stop behavior support the specified reliability gate, using
  the existing offline regressions as evidence?
- Do the actual candidate rates, model settings and preflight constraints
  match the reviewed packet and keep execution separately authorized?
- Does the historical verification policy preserve earlier results and report
  the runtime reproduction limitation accurately?

Report blocking findings, their file/line references, and remaining caveats,
or an explicit no-blocker verdict for the reviewed draft. No live inference,
production pin/publication, historical modification or disclosure of API keys
is needed for this review. The pricing packet is date-sensitive and must be
rechecked immediately before any later publication.

### Outstanding Authority Review Procedure

If the independent authority review cannot be completed in the coding-agent
environment, ask an independent code reviewer with access to the current branch
to examine the following successor-only files and their interactions:

- `runtime/freeze.mjs` and `runtime/freeze-authority.mjs`: the approved
  exact-manifest commitment, inventory and one-time publication contract.
- `runtime/check-plan.mjs`, `runtime/run-calibration.mjs` and
  `runtime/runner.mjs`: consistency of the frozen-preflight and runtime revision
  interfaces with the documented authority boundary.
- `README.md` (Exact Manifest Authority and Publication Outcomes), and
  `docai-http/tools/tests/openapi-comparison-v3-calibration4-authority.test.mjs`,
  `openapi-comparison-v3-calibration4-freeze.test.mjs` and the successor
  freeze/CLI helpers: correspondence of the documented guarantee, tests and
  implementation.

Runtime files and README above are relative to
`docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/`.
The reviewer should record the reviewed commit, read the authority section of
the approved design, inspect the listed source and existing offline tests,
and report blocking/important findings, file and line, or explicit approval
with any limitations. Do not publish a manifest, set the production authority
digest, run paid inference or share private responses/key values. The task is
an ordinary independent source review, not an instruction for an external
service to execute the benchmark. Use the already recorded offline test
evidence or run the existing tests in a local checkout with no provider keys
or Live approval environment variables set. A review should not modify the
reviewed draft; proposed corrections should be reported to the maintainer.

The earlier interrupted review did not supply a verdict. The subsequent
external review accepted the authority implementation and corrected draft;
the exact candidate was independently checked before publication.
