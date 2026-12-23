# Catalog routing and profile fallback token measurement

These bounded synthetic routing controls compare validated direct/sharded layouts and load-all/profile fallback. Compared layouts may change more than one catalog form, so their deltas apply to the combined layouts. The original candidate contract-file prefixes and logical Sources, Operations and Workflows rows are checked against each layout. The synthetic unprojected markers establish fixture routing facts only. These measurements do not establish publication readiness.

Tokenizer: tiktoken 0.13.0 / o200k_base. No target model or provider usage is asserted. The raw input budget is 8192 tokens.

Each run counts the exact UTF-8 framed prompt/code context, format-specific instructions, canonical JSON tool result and loaded document context as one envelope. Routing layouts are materialized from existing valid recipes and restamped in temporary roots. The unprojected marker is a synthetic fixture fact. A full-profile fallback charges the entry compact INDEX and all selected full documents. The reader accounting mode is included for all three representations. Executable retrieval and validation tools run outside the envelope on both sides; their format-specific instructions and tool results are counted in full. No billed-token or cache claim is made.

| Task | Full | Compact | Baseline | Compact − full | Compact − baseline |
|---|---:|---:|---:|---:|---:|
| operation-direct | 4084 | 4072 | 2103 | -12 | +1969 |
| operation-sharded | 4815 | 4782 | 2103 | -33 | +2679 |
| workflow-direct | 3542 | 3565 | 842 | +23 | +2723 |
| workflow-sharded | 4829 | 4825 | 842 | -4 | +3983 |
| unprojected-direct | 1829 | 1854 | 301 | +25 | +1553 |
| unprojected-sharded | 2035 | 2042 | 301 | +7 | +1741 |
| operation-load-all | 5126 | 5094 | 2104 | -32 | +2990 |
| workflow-load-all | 4851 | 4847 | 845 | -4 | +4002 |
| unprojected-load-all | 2028 | 2035 | 293 | +7 | +1742 |
| full-profile-fallback | 4817 | 5584 | 2103 | +767 | +3481 |
| workflow-false-positive | 5252 | 5258 | 979 | +6 | +4279 |
| unprojected-false-positive | 2309 | 2340 | 301 | +31 | +2039 |
| workflow-overlap-load-all | 4999 | 5004 | 845 | +5 | +4159 |
| unprojected-overlap-load-all | 2531 | 2559 | 293 | +28 | +2266 |
| workflow-existing-false-positive-load-all | 5270 | 5276 | 979 | +6 | +4297 |

| Statistic | Full | Compact | Baseline |
|---|---:|---:|---:|
| p50 | 4815 | 4782 | 845 |
| p95 | 5270 | 5584 | 2104 |
| maximum | 5270 | 5584 | 2104 |

## Routing layout controls

Second layout minus first layout (negative means lower).

| Same task | First → second | Full | Compact | Baseline |
|---|---|---:|---:|---:|
| operation-layout | direct → sharded | +731 | +710 | +0 |
| unprojected-layout | unprojected-direct → sharded | +206 | +188 | +0 |
| workflow-layout | direct → sharded | +1287 | +1260 | +0 |

## Regressions and scope

- fullVsBaseline: increased task totals = operation-direct, operation-sharded, workflow-direct, workflow-sharded, unprojected-direct, unprojected-sharded, operation-load-all, workflow-load-all, unprojected-load-all, full-profile-fallback, workflow-false-positive, unprojected-false-positive, workflow-overlap-load-all, unprojected-overlap-load-all, workflow-existing-false-positive-load-all; increased aggregates = p50, p95, maximum.
- compactVsBaseline: increased task totals = operation-direct, operation-sharded, workflow-direct, workflow-sharded, unprojected-direct, unprojected-sharded, operation-load-all, workflow-load-all, unprojected-load-all, full-profile-fallback, workflow-false-positive, unprojected-false-positive, workflow-overlap-load-all, unprojected-overlap-load-all, workflow-existing-false-positive-load-all; increased aggregates = p50, p95, maximum.
- compactVsFull: increased task totals = workflow-direct, unprojected-direct, unprojected-sharded, unprojected-load-all, full-profile-fallback, workflow-false-positive, unprojected-false-positive, workflow-overlap-load-all, unprojected-overlap-load-all, workflow-existing-false-positive-load-all; increased aggregates = p95, maximum.

Over-budget runs: none.

The pilot does not authorize an unqualified publication-wide savings claim. Detailed per-run context, token breakdown and byte digests are recorded in [routing-retrieval-runs.json](routing-retrieval-runs.json).
