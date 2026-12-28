# Calibration .6: Preparation, Publication and Independent Review

## Scope

The maintainer approved the exact reviewed candidate for publication only.
The operator will use the designated local terminal. The separate Live
approval is recorded at the end of this document.
The preparation and candidate review sections below are historical.
Preserve .5, including its private attempts, runs and
checkpoint. Do not use .5 to test connectivity or resume its batch.

On 2026-12-27 at 23:26:54 UTC, the first .5 OpenAI call failed with
`fetch failed`. The runner stopped with unknown accounting and no
confirmed response. The maintainer found no matching request or usage in
the account. This is not evidence of zero billing. A separate DNS lookup
failed in the agent environment; the maintainer's terminal saw all three
keys and connected to OpenAI over TLS. The original failure is not proven.

[Calibration .6](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/README.md)
starts a new 24-request matrix, not a continuation of the remaining 23.
It preserves .5's tasks, conditions, models, settings, scoring, gate and
exact accounting. The plan version changes the run IDs and deterministic
order. Each provider receives eight requests. The gate still requires all
24 runs, at least 23 automatic decisions, at most one exception and no
incomplete responses or unknown charges.

## Offline verification

The five regenerated inputs matched byte for byte. All five draft checks
passed and the dry run made zero provider calls. General readiness and its
four registration tests passed. The .5 private-required freeze and retained
history checks passed, with .5 still stopped and 23 requests remaining.

The first suite exposed stale transport-message assertions. After updating
those assertions and consolidating duplicate cases, the isolated run passed
734/735. The complete mock CLI run exceeded the test harness's 120-second
child timeout. Only the fixture timeout changed to 300 seconds, with explicit
child error reporting. The isolated rerun passed **735/735** in 26 files at
concurrency four, with zero failures, skips, cancellations or TODOs. The
isolated checkout contained 94 inputs and the separate authority. Its runner
revision matched the working copy. No provider calls were made.

## Independent review follow-up

The independent review of `ff21c50d012ee356cf3a9c03cae031a95af4207f`
reproduced 735/735 offline tests but withheld acceptance. A changing
`code` getter bypassed the allowlist and a throwing `cause` getter
leaked a raw message as an implementation defect. Both could pass history
verification. The reviewer confirmed the remaining matrix, isolation, TLS,
budget and stop behavior. A separate child-process wait was unexplained;
the final review run completed with read-only Git metadata.

For the follow-up, compare the corrected draft against that revision.
Repeat the integration test for changing `code`, throwing `cause` and
throwing `code` using synthetic errors. Verify single reads, ENOTFOUND
for the first validated value, UNKNOWN for accessor failures, no raw details
in either record, unknown accounting, a failed gate and no resend. Check
that the runner normalizes noncanonical transport messages before storage
and that history rejects a mismatched provider, phase, code or suffix even
when both records agree. Recheck the full suite and the inventory. Do not
accept the draft if the original leaks are reproducible.

The new integration test reproduced two reads before the fix and passed
afterward. The 213 related history, gate, report and stop tests passed.
Release readiness and its four registration tests passed. The .5 history
remains stopped. No Live requests were made.

The corrected isolated suite is **not yet green**. Two runs each passed
735/736, including the new regression. At concurrency four the mock CLI
transport rejection test stalled, and at concurrency three the publication
cleanup test stalled. Both had a waiting V8 dependency parser subprocess
in `collectModuleDependencies`. Terminating only those subprocesses
produced the respective failures. The cause of the wait is unconfirmed.
Resolve the wait and require an uninterrupted full pass before accepting
the draft. Do not treat the earlier 735-test result as current acceptance.

## Dependency parser follow-up

The stalled children were V8 module parsers, not provider calls. The old
parser transferred an approximately 851 KB JSON batch over synchronous
stdin. A standalone replay completed 182 times without a stall, so the
underlying cause is unconfirmed. The revised parser ignores stdin and
passes only paths and source digests. It checks each file against the
parent's snapshot before parsing, without evaluating modules. A 15-second
child timeout terminates the parser. Errors, mismatches, missing rows and
invalid output fail closed before the cache is updated.

Review the changes against `470eed5` as well as the transport changes
against `ff21c50`. Verify static imports, re-exports, dynamic import
restrictions, cache invalidation and unchanged inventory. Check that the
parser rejects changed sources, incomplete output and timeouts, and that
it never executes module bodies. Report any repeated wait separately.

The new parser returned identical results on 51 repeated batches of 58
files. A disposable stalled child was terminated with a shortened test
deadline. The isolated suite passed **738/738** at concurrency four,
including the original 736 and two new parser regressions, with no
failures, skips, cancellations or TODOs. Both previously interrupted CLI
cases completed without intervention. The 94 inputs and separate authority
produced the same runner revision as the working checkout. All five
regenerated inputs matched; general readiness and four registration tests
passed. This is not independent acceptance, publication or Live approval.

## Independent review request

Review the .6 draft against the frozen .5 baseline `fade0ec`. Report the
reviewed revision, scope, findings with file references, test counts, any
unverified assumptions and a verdict: ready for freeze preparation or
revision required. Do not edit the checkout, publish, pin an authority,
run a real connectivity probe, execute Live or disclose prompts, secrets
or private evidence. Use only disposable fixtures for simulated execution.

1. Compare the versioned runtime, tests and helpers to .5. Confirm the
   same evaluation semantics, no historical execution dependencies, new
   IDs and condition order, and no inherited approval or state. Verify
   that .5 still passes private-required integrity and remains stopped.
2. Confirm that the direct runner and CLI use the same TLS preflight under
   the execution lock before the first new attempt. Check that the three
   hosts match the adapters, TLS verifies certificates, failures and
   timeouts fail closed, and there is no HTTP, key or prompt transmission
   during the probe. A failed probe must leave no new attempt or intent.
   A dry run must stay offline. A terminal checkpoint must not resend.
3. Inspect the failure path after a send starts. Check safe phase and
   allowlisted code extraction, UNKNOWN fallback, absence of raw exception
   details, unknown charges and no retries. Check the retained evidence
   and gate independently. Verify that history reports say `not-checked`
   instead of inventing key absence, while invocation reports show the
   current adapter status.
4. Verify the draft status, null target IDs, null authority, absent
   manifest and absence of live stores. Check private exclusions and
   regenerate the schedule, prompts, metrics, model resolutions and cost
   in memory. Compare all five files byte for byte without printing them.
   Confirm the 94 artifacts include two private inputs, 26 tests, four
   helpers and the Stable sources and projections. The separate authority
   must also be covered by the runner revision.
5. Run the applicable offline commands in the [runbook](OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md#calibration-6-frozen-live-not-authorized)
   with provider credentials, approval variables and NODE_OPTIONS removed.
   Verify the full suite in a disposable checkout containing only the
   inventory and authority. Keep Git ignore rules available. Run general
   release readiness in the original checkout and verify the draft does
   not replace published checks. Report any failures, skips or cancellations.

Block freeze preparation for any discrepancy in the matrix, scope,
accounting, approval, isolation or evidence, any preflight allowing
transmission after a failed check, or an unreconciled test failure.
Acceptance of this draft is not approval of an exact freeze candidate.

## Independent acceptance and offline candidate

The independent review of `0f74526393b2ec019acefa453f758986cb7a6339`
accepted the draft for freeze preparation. It reproduced 738/738 isolated
tests across 26 files at concurrency four without intervention, confirmed
the transport and history protections, exercised the 15-second parser
timeout, and verified the 94 inputs and separate authority. The original
wait's cause remains unknown. The reviewer also verified the stopped .5
history, all five draft checks, release readiness and four registration tests.

On 2026-12-28 UTC the model IDs, reasoning settings, token limits and
applicable text and cache rates were checked against the official sources
in [model and cost preflight](benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/MODEL-COST-PREFLIGHT.md).
The existing packet still matches. All five regenerated inputs matched by
bytes and the five draft checks passed with zero provider calls.

The local ignored candidate is
`docai-http/benchmarks/openapi-comparison/v3/private/calibration6-reviewed-freeze-candidate.json`.
It was built at `2026-12-28T01:50:30.104Z` and reproduced byte for byte
using that timestamp. Its 94 entries include the proposed frozen plan.
The production plan is still a draft, the authority is null, and there
is no published manifest or Live state.

- Candidate file SHA-256: `17aad3ff5263f08facc27d99abc26e7d509c072a6b86c7bd9d320e6bcfaffba0`
- Proposed canonical manifest SHA-256 (including final LF): `7a356fd1fdf1cd82eaecd13bf2effae58242a88cdda71bb41d2be4769dad5976`
- Draft runner revision: `sha256:97ab42226e0b8b01f659272947d75cdf2a36189dd0a2dc48edc11ac8267813e1`

## Independent candidate verification request

Verify this candidate read-only against the accepted draft. Do not publish,
edit the authority, create run state, probe providers or send Live requests.
Confirm that only external records changed since the accepted commit.
Compare the exact candidate bytes and canonical manifest bytes (two-space
JSON plus LF) against the two digests above. Independently reconstruct the
proposed plan from the draft, changing only status, resolved model IDs and
freeze metadata. Check all 94 entries, including the proposed plan in place
of the on-disk draft and both private inputs. Confirm the artifact-set seal,
Ruby/Psych identity, current runner revision, price window and absence of
publication or Live state. Rebuild with the recorded timestamp and compare
the complete candidate byte for byte. Report any discrepancy without
overwriting the file. Do not print private input contents or API keys.

## Independent candidate verification result

The reviewer verified HEAD `12797abc282718eb263054f9e90506b43b4b6a3f`
against the accepted draft. Only the three external records had changed.
The two digests and runner revision above matched. All 94 entries matched,
with no omissions, extras or duplicates. The independently computed seal
for the 93 non-plan entries and Ruby/Psych identity was
`5d8130d69c1077dad7d45610cc8c00944ca4ff0f9e4805ba43ef45a2d2da2b5e`.
The in-memory reconstruction matched all 28,444 candidate bytes. The
reviewer confirmed the draft plan, null authority and absence of publication
and Live state. The rate window was valid at 2026-12-28T01:57:24Z.
This review covered the candidate, not a new suite run. Explicit approval
and a current catalog and pricing check are still required for publication.

## Before publication

The regenerated estimate uses the December 25 catalog snapshot. It gives
232,101 approximate input tokens, 255,324 with contingency and 393,216
generated tokens. The stop thresholds are 648,540 tokens and USD 7.202513,
not invoice guarantees. The December 28 rate cross-check found no change
to the selected text and cache rates. The [Google pricing window](https://aistudio.google.com/docs/pricing#gemini-3.8-flash)
ends on December 31, 2026 UTC. Check the official model IDs, settings,
limits and prices again immediately before publication. If the window
expires, recalculate and independently review the new candidate first.

Require independent byte verification and explicit approval before setting
the authority and publishing once. Verify the private-required freeze,
full published suite, readiness and offline dry run. The operator can then
check connectivity in the intended terminal. Obtain separate approval for
the exact Live batch before providing the execution handoff. No primary
schedule is authorized until a verified calibration gate passes.

## Formal publication

The maintainer approved the candidate for freeze and publication, not Live.
Immediately before publication on 2026-12-28 UTC, the official model IDs,
settings, limits and rates were rechecked against the linked sources.
The rate window still ends on 2026-12-31 UTC. The exact 28,444-byte candidate
was rebuilt at the reviewed timestamp and matched the recorded digests.
The authority was pinned to the approved manifest digest and the publisher
committed the plan and manifest once. The published files matched the
candidate byte for byte. The recorded freeze time is 2026-12-28T01:50:30.104Z.

The frozen plan, public and private-required freeze, parity, evidence ledger,
cost and dry-run checks passed. All five generated inputs matched. There
were zero provider calls and no Live stores or remaining publication lock.
The published runner revision, distinct from the draft revision, is
`sha256:d7dd92801594f3f0bca3b69d0a170ae02ad2a84427d5446128843aa7037434e2`.
General readiness now includes four .6 checks alongside all prior checks.
All four shared registration tests passed.

The complete published suite passed 738/738 in 26 files at concurrency four,
with zero failures, skips, cancellations or TODOs. The post-publication
independent review is recorded below. The operator must not execute Live without
separate approval for the exact frozen envelope.

## Independent publication verification and operator preflight

The independent reviewer verified `75a5a15cf44a510859445a151be10218d5d47821`.
The approved candidate, published plan and manifest, authority and runner
revision matched. All 94 entries, seven offline checks, 738 tests, 33
readiness checks and four registration tests passed. No parser wait recurred.
The maintainer reported TLS OK for OpenAI, Anthropic and Google in the
intended terminal. This confirms connectivity, not account or model access.
The private-required freeze passed again and no Live history was present.
On 2026-12-28 UTC the linked official model settings and rates still
matched. Do not execute after 2026-12-31 UTC.

## Live authorization

The maintainer approved one invocation of the frozen .6 batch in their
local terminal: 24 planned requests, eight per provider. No agent execution,
resend, successor or primary benchmark is authorized.

## Live outcome

The operator used the one-time approval on 2026-12-28 UTC. The first
OpenAI attempt started at 05:39:30 UTC. The HTTP 200 response reported
`completed` with no native error. The adapter classified it as
`provider_response_format` because the strict extractor rejected
`reasoning.content` and `message.phase`. Removing either field alone on a
disposable in-memory copy did not restore extraction; removing both did.
No retained bytes were changed and no answer was scored.

The native usage ledger had no issues: 9,415 input tokens including 9,412
30-minute cache writes, and 1,943 output tokens including 1,152 reasoning
tokens. The separate envelope checks rejected unrecognized fields including
`billing` and `tool_usage`, and unexpected echoes including
`prompt_cache_retention`, `reasoning` and `top_p`. Pricing the usage alone
at the frozen rates gives USD 0.117130 for diagnosis only. This is neither a
confirmed charge nor a replacement for the unknown retained charge.

The runner stopped with `accounting-unknown`: one attempt, one confirmed
response, one exceptional run and 23 unattempted requests. Rechecking the
history found no integrity failures. The gate failed on schedule coverage,
condition pairs, terminal errors, accounting and zero automated decisions.
No primary evaluation is authorized. Preserve .6 without retry or repair.
