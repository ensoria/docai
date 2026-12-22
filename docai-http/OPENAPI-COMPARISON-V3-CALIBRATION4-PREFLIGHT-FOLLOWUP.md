# Calibration 4 Preflight Follow-up

Checked on 2026-12-22 UTC. This is research and a decision record, not a new
candidate packet, freeze, independent review approval or permission to send
requests. The 2026-11-13 candidate has expired.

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
- [Anthropic model, lifecycle and prices](https://platform.claude.com/docs/en/models/sonnet-5/overview)
- [Anthropic thinking](https://platform.claude.com/docs/en/build-with-claude/thinking)
- [Google model](https://aistudio.google.com/docs/models/gemini-3.8-flash)
- [Google dated Standard pricing](https://aistudio.google.com/docs/pricing#gemini-3.8-flash)
- [Google combined thinking/output cap](https://aistudio.google.com/docs/thinking#token-limits)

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

Recommendation: complete the outstanding review and historical verification
decision first, then recheck official documentation and regenerate the actual
candidate packet close to publication. The remaining December price window is
short. If execution must span a pricing transition, explicitly review the
pricing-period and stop-policy design before freezing. Do not extend the
validity of the expired packet or change the actual send clock.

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

## Remaining Independent Review Gate

This historical-policy review is separate from the outstanding calibration.4
review. Before production publication, an independent reviewer must inspect
the calibration.4 authority implementation and the current complete package
against the approved design and plan, including its source-ledger and prompt
parity, grading and accounting contracts, and offline regression evidence.
The previously interrupted authority review has no verdict. The current
passing readiness status does not resolve that review or the expired candidate
pricing packet. Do not publish or send Live requests yet.
