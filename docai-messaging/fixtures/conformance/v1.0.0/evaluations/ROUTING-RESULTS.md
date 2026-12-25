# Catalog routing and profile fallback token measurement

These bounded synthetic routing controls compare validated direct/sharded layouts and load-all/profile fallback. Compared layouts may change more than one catalog form, so their deltas apply to the combined layouts. The original candidate contract-file prefixes and logical Sources, Operations and Workflows rows are checked against each layout. The synthetic unprojected markers establish fixture routing facts only. These measurements do not establish publication readiness.

Tokenizer: tiktoken 0.13.0 / o200k_base. No target model or provider usage is asserted. The raw input budget is 8192 tokens.

Each run counts the exact UTF-8 framed prompt/code context, format-specific instructions, canonical JSON tool result and loaded document context as one envelope. Routing layouts are materialized from existing valid recipes and restamped in temporary roots. The unprojected marker is a synthetic fixture fact. A full-profile fallback charges the entry compact INDEX and all selected full documents. The reader accounting mode is included for all three representations. Executable retrieval and validation tools run outside the envelope on both sides; their format-specific instructions and tool results are counted in full. No billed-token or cache claim is made.

| Task | Full | Compact | Baseline | Compact − full | Compact − baseline |
|---|---:|---:|---:|---:|---:|
| operation-direct | 4070 | 4060 | 2103 | -10 | +1957 |
| operation-sharded | 4817 | 4784 | 2103 | -33 | +2681 |
| workflow-direct | 3517 | 3554 | 842 | +37 | +2712 |
| workflow-sharded | 4815 | 4837 | 842 | +22 | +3995 |
| unprojected-direct | 1834 | 1884 | 301 | +50 | +1583 |
| unprojected-sharded | 2028 | 2037 | 301 | +9 | +1736 |
| operation-load-all | 5128 | 5099 | 2104 | -29 | +2995 |
| workflow-load-all | 4837 | 4859 | 845 | +22 | +4014 |
| unprojected-load-all | 2021 | 2030 | 293 | +9 | +1737 |
| full-profile-fallback | 4819 | 5586 | 2103 | +767 | +3483 |
| workflow-false-positive | 5208 | 5282 | 979 | +74 | +4303 |
| unprojected-false-positive | 2292 | 2324 | 301 | +32 | +2023 |
| workflow-overlap-load-all | 4958 | 5027 | 845 | +69 | +4182 |
| unprojected-overlap-load-all | 2515 | 2545 | 293 | +30 | +2252 |
| workflow-existing-false-positive-load-all | 5226 | 5300 | 979 | +74 | +4321 |

| Statistic | Full | Compact | Baseline |
|---|---:|---:|---:|
| p50 | 4815 | 4784 | 845 |
| p95 | 5226 | 5586 | 2104 |
| maximum | 5226 | 5586 | 2104 |

## Routing layout controls

Second layout minus first layout (negative means lower).

| Same task | First → second | Full | Compact | Baseline |
|---|---|---:|---:|---:|
| operation-layout | direct → sharded | +747 | +724 | +0 |
| unprojected-layout | unprojected-direct → sharded | +194 | +153 | +0 |
| workflow-layout | direct → sharded | +1298 | +1283 | +0 |

## Regressions and scope

- fullVsBaseline: increased task totals = operation-direct, operation-sharded, workflow-direct, workflow-sharded, unprojected-direct, unprojected-sharded, operation-load-all, workflow-load-all, unprojected-load-all, full-profile-fallback, workflow-false-positive, unprojected-false-positive, workflow-overlap-load-all, unprojected-overlap-load-all, workflow-existing-false-positive-load-all; increased aggregates = p50, p95, maximum.
- compactVsBaseline: increased task totals = operation-direct, operation-sharded, workflow-direct, workflow-sharded, unprojected-direct, unprojected-sharded, operation-load-all, workflow-load-all, unprojected-load-all, full-profile-fallback, workflow-false-positive, unprojected-false-positive, workflow-overlap-load-all, unprojected-overlap-load-all, workflow-existing-false-positive-load-all; increased aggregates = p50, p95, maximum.
- compactVsFull: increased task totals = workflow-direct, workflow-sharded, unprojected-direct, unprojected-sharded, workflow-load-all, unprojected-load-all, full-profile-fallback, workflow-false-positive, unprojected-false-positive, workflow-overlap-load-all, unprojected-overlap-load-all, workflow-existing-false-positive-load-all; increased aggregates = p95, maximum.

Over-budget runs: none.

The pilot does not authorize an unqualified publication-wide savings claim. Detailed per-run context, token breakdown and byte digests are recorded in [routing-retrieval-runs.json](routing-retrieval-runs.json).
