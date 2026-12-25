# Calibration .5 Test Migration

All 26 test files and four helpers have successor-only names. The frozen .4
tests remain unchanged, including the two failed post-freeze assertions.
No test is skipped or marked TODO to achieve a passing result.

The .5 suite no longer invokes the historical .1 freeze CLI. General release
readiness retains that check. The 26 successor test files now contain 734
tests instead of 735; the removed cross-version check was not a .5 assertion.

The .5 cost tests construct a validated draft copy in memory for draft-only
assertions. The actual plan is still used for checked-in estimate validation.
The plan tests run the complete cost suite again in a disposable sealed
checkout with no real credentials or approval. A separate check on the
published .5 state remains required.

The new plan version changes the deterministic condition ordering. Both
ordering fixtures pin the new six sequences. The schedule, private prompts,
context metrics, model resolutions and cost estimate are regenerated from the
successor inputs. The matrix, semantic rules and rates are retained.
The exact-budget regression keeps the original sequence of charges and
requires a stop on attempt nine, no additional sends on resume and the
same report after verification. Unit tests check order independence and
amounts one nanodollar below and above the ceiling.

Run the complete suite without provider keys or Live approval:

```sh
node --test --test-concurrency=4 docai-http/tools/tests/openapi-comparison-v3-calibration5-*.test.mjs
```

Do not run the draft and published suites by changing a production plan or
anchor. Use disposable fixtures for rehearsal and keep all historical
verification results separate.
