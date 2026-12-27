# Workflow and convention retrieval token measurement

This bounded Task 14 checkpoint measures required and supplemental workflow closure, direct workflow retrieval and reference selection. Catalog-form controls and publication-wide optimization evidence remain pending.

Tokenizer: tiktoken 0.13.0 / o200k_base. No target model or provider usage is asserted. The raw input budget is 8192 tokens.

Each run counts the exact UTF-8 framed prompt/code context, format-specific instructions, canonical JSON tool result and loaded document context as one envelope. The source-compared synthetic operations have no AsyncAPI source; the baseline selects the authoritative workflow, operation defaults and reference facts from the context configuration. Selective retrieval is an experimental control using the already audited source closure, not a publication claim. Where supplemental workflow retrieval triggers whole-CONVENTIONS, the initial selective bytes and the subsequent whole file are both counted. The reader accounting mode is included for all three representations. Executable retrieval and validation tools run outside the envelope on both sides; their format-specific instructions and tool results are counted in full. No billed-token or cache claim is made.

| Task | Full | Compact | Baseline | Compact − full | Compact − baseline |
|---|---:|---:|---:|---:|---:|
| alpha-required-selective | 4043 | 4097 | 875 | +54 | +3222 |
| alpha-required-whole | 4625 | 4677 | 875 | +52 | +3802 |
| alpha-supplemental-selective | 5079 | 5126 | 1016 | +47 | +4110 |
| alpha-supplemental-whole | 4917 | 4966 | 1016 | +49 | +3950 |
| alpha-direct-workflow | 4644 | 4696 | 871 | +52 | +3825 |
| middle-reference | 3590 | 3637 | 742 | +47 | +2895 |

| Statistic | Full | Compact | Baseline |
|---|---:|---:|---:|
| p50 | 4625 | 4677 | 875 |
| p95 | 5079 | 5126 | 1016 |
| maximum | 5079 | 5126 | 1016 |

## Convention retrieval controls

Selective minus whole-first total input tokens (negative means lower).

| Same task | Full | Compact | Baseline |
|---|---:|---:|---:|
| required-workflow | -582 | -580 | +0 |
| supplemental-workflow | +162 | +160 | +0 |

## Regressions and scope

- fullVsBaseline: increased task totals = alpha-required-selective, alpha-required-whole, alpha-supplemental-selective, alpha-supplemental-whole, alpha-direct-workflow, middle-reference; increased aggregates = p50, p95, maximum.
- compactVsBaseline: increased task totals = alpha-required-selective, alpha-required-whole, alpha-supplemental-selective, alpha-supplemental-whole, alpha-direct-workflow, middle-reference; increased aggregates = p50, p95, maximum.
- compactVsFull: increased task totals = alpha-required-selective, alpha-required-whole, alpha-supplemental-selective, alpha-supplemental-whole, alpha-direct-workflow, middle-reference; increased aggregates = p50, p95, maximum.

Over-budget runs: none.

The pilot does not authorize an unqualified publication-wide savings claim. Detailed per-run context, token breakdown and byte digests are recorded in [workflow-retrieval-runs.json](workflow-retrieval-runs.json).
