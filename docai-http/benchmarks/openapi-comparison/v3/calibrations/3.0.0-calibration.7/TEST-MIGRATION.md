# Calibration .7 Test Migration

All 26 test files and four helpers have successor-only names. The frozen .6
tests remain unchanged. The .7 suite adds a synthetic OpenAI envelope
regression and checks the year boundary using a single budget basis.
No test is skipped or marked TODO to achieve a passing result.

The suite does not invoke the historical .1 freeze CLI. General release
readiness retains that check. TLS and HTTP are simulated in disposable
fixtures, including failures before and after the first attempt.

The .7 cost tests construct a validated draft copy in memory for draft-only
assertions. The actual plan is still used for checked-in estimate validation.
The plan tests run the complete cost suite again in a disposable sealed
checkout with no real credentials or approval. A separate check on the
published .7 state remains required.

The new plan version changes the deterministic condition ordering. Both
ordering fixtures pin the new six sequences. The schedule, private prompts,
context metrics, model resolutions and cost estimate are regenerated from the
successor inputs. The matrix and semantic rules are retained.
The exact-budget regression uses the revised Google rate and
requires a stop on attempt nine, no additional sends on resume and the
same report after verification. Unit tests check order independence and
amounts one nanodollar below and above the ceiling.

The current draft has 740 tests, including the assistant-only extraction
regression, the transport diagnostic
regression and two dependency parser regressions. The parser checks source
identity, avoids bulk stdin and fails closed on timeout or invalid output.

Run the complete suite without provider keys or Live approval:

```sh
node --test --test-concurrency=4 docai-http/tools/tests/openapi-comparison-v3-calibration7-*.test.mjs
```

Do not run the draft and published suites by changing a production plan or
anchor. Use disposable fixtures for rehearsal and keep all historical
verification results separate.
