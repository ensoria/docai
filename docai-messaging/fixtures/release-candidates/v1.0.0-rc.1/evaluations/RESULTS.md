# Storefront operation token measurement pilot

This is a bounded Task 14 checkpoint for the reviewed storefront operations. It records complete task input totals for these four tasks; workflow retrieval, catalog-form controls and publication-wide optimization evidence remain pending.

Tokenizer: tiktoken 0.13.0 / o200k_base. No target model or provider usage is asserted. The raw input budget is 8192 tokens.

Each run counts the exact UTF-8 framed task prompt/code context, format-specific instructions, canonical JSON retrieval tool result and loaded document context as one concatenated envelope. Standalone component token counts can differ from the concatenated total at boundaries. The baseline contains reference-resolved selected AsyncAPI operation/message/reply contracts plus the selected authoritative behavior and common conventions; unrelated operations and messages are omitted. DocAI loads the whole selected channel and all conventions for these tasks. The reader accounting mode is included for all three representations. Executable retrieval and validation tools run outside the envelope on both sides; their format-specific instructions and tool results are counted in full. No billed-token or cache claim is made.

| Task | Full | Compact | Baseline | Compact − full | Compact − baseline |
|---|---:|---:|---:|---:|---:|
| construct-create-order | 4818 | 4772 | 2154 | -46 | +2618 |
| handle-order-created | 4813 | 4767 | 1755 | -46 | +3012 |
| handle-order-accepted-reply | 4812 | 4766 | 2148 | -46 | +2618 |
| recover-order-created | 4815 | 4769 | 1757 | -46 | +3012 |

| Statistic | Full | Compact | Baseline |
|---|---:|---:|---:|
| p50 | 4813 | 4767 | 1757 |
| p95 | 4818 | 4772 | 2154 |
| maximum | 4818 | 4772 | 2154 |

## Regressions and scope

- fullVsBaseline: increased task totals = construct-create-order, handle-order-created, handle-order-accepted-reply, recover-order-created; increased aggregates = p50, p95, maximum.
- compactVsBaseline: increased task totals = construct-create-order, handle-order-created, handle-order-accepted-reply, recover-order-created; increased aggregates = p50, p95, maximum.
- compactVsFull: increased task totals = none; increased aggregates = none.

Over-budget runs: none.

The pilot does not authorize an unqualified publication-wide savings claim. Detailed per-run context, token breakdown and byte digests are recorded in [retrieval-runs.json](retrieval-runs.json).
