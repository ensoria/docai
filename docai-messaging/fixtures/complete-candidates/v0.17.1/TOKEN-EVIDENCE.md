# Token Measurement Evidence — 0.17.1 candidate

This versioned out-of-band artifact integrates 25 candidate measurement tasks and two separately scoped Core Source Shard controls. It records total task input for the measured scenarios. It does not advertise publication-wide, provider-billed or cache savings.

Tokenizer: tiktoken 0.13.0, o200k_base; target model: unspecified. Candidate budget: 8192 raw input tokens. Core Source Shard controls use their own 4096-token budget. Every candidate task has full, compact and baseline runs. Repeated control tasks are intentionally scenario-weighted in the combined nearest-rank aggregates; baseline representations differ by scope and results do not estimate a production distribution.

## Source and accounting boundary

The [storefront results](evaluations/RESULTS.md) use the selected reference-resolved AsyncAPI 3.1.0 contract and authoritative behavior; [workflow results](evaluations/WORKFLOW-RESULTS.md) use the source-compared synthetic context and reference facts; [routing results](evaluations/ROUTING-RESULTS.md) use restamped temporary validated fixture layouts and explicitly synthetic omitted-operation facts. Core [Source Shard controls](../../core/v0.17.1/evaluations/source-shards/RESULTS.md) isolate source catalog selection and transitive provenance. The linked run artifacts retain task selections, exact document bytes or digests, source/projection identities, considered and loaded routes, required/supplemental paths, fallback traces and each component count.

Executable tooling is outside the model input on every side. The shared task/code context, format-specific instructions, canonical retrieval tool result and loaded UTF-8 document units are framed and tokenized together. Preinstalled reader exclusion is accepted only for named/versioned implementations with the same boundary on every representation; instruction and tool-result context remains included. The actual measurements use included accounting. Full and compact use the same selected contract, with whole channel retrieval and explicit conventional or profile fallback when required.

## Candidate per-task totals

| Task | Full | Compact | Baseline |
|---|---:|---:|---:|
| storefront/construct-create-order | 4795 | 4785 | 2154 |
| storefront/handle-order-created | 4790 | 4780 | 1755 |
| storefront/handle-order-accepted-reply | 4789 | 4779 | 2148 |
| storefront/recover-order-created | 4792 | 4782 | 1757 |
| workflow/alpha-required-selective | 4043 | 4097 | 875 |
| workflow/alpha-required-whole | 4625 | 4677 | 875 |
| workflow/alpha-supplemental-selective | 5079 | 5126 | 1016 |
| workflow/alpha-supplemental-whole | 4917 | 4966 | 1016 |
| workflow/alpha-direct-workflow | 4644 | 4696 | 871 |
| workflow/middle-reference | 3590 | 3637 | 742 |
| routing/operation-direct | 4084 | 4072 | 2103 |
| routing/operation-sharded | 4815 | 4782 | 2103 |
| routing/workflow-direct | 3542 | 3565 | 842 |
| routing/workflow-sharded | 4829 | 4825 | 842 |
| routing/unprojected-direct | 1829 | 1854 | 301 |
| routing/unprojected-sharded | 2035 | 2042 | 301 |
| routing/operation-load-all | 5126 | 5094 | 2104 |
| routing/workflow-load-all | 4851 | 4847 | 845 |
| routing/unprojected-load-all | 2028 | 2035 | 293 |
| routing/full-profile-fallback | 4817 | 5584 | 2103 |
| routing/workflow-false-positive | 5252 | 5258 | 979 |
| routing/unprojected-false-positive | 2309 | 2340 | 301 |
| routing/workflow-overlap-load-all | 4999 | 5004 | 845 |
| routing/unprojected-overlap-load-all | 2531 | 2559 | 293 |
| routing/workflow-existing-false-positive-load-all | 5270 | 5276 | 979 |

| Scope / statistic | Full | Compact | Baseline |
|---|---:|---:|---:|
| Combined p50 | 4790 | 4780 | 875 |
| Combined p95 | 5252 | 5276 | 2148 |
| Combined maximum | 5270 | 5584 | 2154 |
| storefront p50 | 4790 | 4780 | 1757 |
| storefront p95 | 4795 | 4785 | 2154 |
| storefront maximum | 4795 | 4785 | 2154 |
| workflow p50 | 4625 | 4677 | 875 |
| workflow p95 | 5079 | 5126 | 1016 |
| workflow maximum | 5079 | 5126 | 1016 |
| routing p50 | 4815 | 4782 | 845 |
| routing p95 | 5270 | 5584 | 2104 |
| routing maximum | 5270 | 5584 | 2104 |

## Core Source Shard controls

| Task | Sharded | Direct |
|---|---:|---:|
| resolve-source-b-provenance | 1674 | 1797 |
| resolve-all-source-provenance | 2608 | 1643 |
| p50 | 1674 | 1643 |
| p95 | 2608 | 1797 |
| maximum | 2608 | 1797 |

## Routing and fallback coverage

| Catalog | Forms | False-positive witness | Load-all witness |
|---|---|---|---|
| Sources | direct, sharded | routing/unprojected-direct | sourceShards/resolve-all-source-provenance |
| Operations | direct, sharded | workflow/middle-reference | routing/operation-load-all |
| Workflows | direct, sharded | routing/workflow-false-positive | routing/workflow-overlap-load-all |
| Unprojected Operations | direct, none, sharded | routing/unprojected-false-positive | routing/unprojected-overlap-load-all |

Required workflow selective minus whole-first inputs: full -582, compact -580, baseline +0.
Supplemental workflow selective minus whole-first inputs: full +162, compact +160, baseline +0.
Full-profile fallback charges 5584 tokens versus 4817 full-entry tokens. The earlier selected convention unit and subsequent whole fallback are both charged.

## Regression disclosure

- fullVsBaseline: increased tasks 25; increased aggregate statistics p50, p95, maximum. The exact task IDs and all comparison deltas are retained in the run and summary artifacts.
- compactVsBaseline: increased tasks 25; increased aggregate statistics p50, p95, maximum. The exact task IDs and all comparison deltas are retained in the run and summary artifacts.
- compactVsFull: increased tasks 16; increased aggregate statistics p95, maximum. The exact task IDs and all comparison deltas are retained in the run and summary artifacts.

The measured routing layouts change multiple catalog forms together. Their comparisons show the combined layout costs, and cannot establish savings for an individual feature in other tasks. Supplemental workflow fallback regresses relative to loading all conventions first; Core source-shard positive and negative controls retain their separate scoped decisions. No unqualified optimization or cache/billed-token claim is made.

## Reproduction

Install the pinned [requirements](../../../tools/token-evidence-requirements.txt) and run from the repository root:

```sh
python3 docai-messaging/tools/build-token-evidence.py --integrate --check docai-messaging/fixtures/complete-candidates/v0.17.1/evaluations/tasks.json
```

Omit `--check` to regenerate this integrated artifact after verifying the constituent measurements. `--integrate --validate` checks exact byte bindings, regenerated retrieval traces, counted-envelope hashes and recorded arithmetic without importing the tokenizer. Exact token recount is the pinned-environment check.

[Machine-readable integrated evidence](evaluations/evidence-summary.json) binds constituent artifact hashes and the coverage facts.
