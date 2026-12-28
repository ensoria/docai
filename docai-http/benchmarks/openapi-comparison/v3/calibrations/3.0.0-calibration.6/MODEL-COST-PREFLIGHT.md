# Calibration .6 Model and Cost Preflight

The draft uses the 2026-12-25 UTC catalog snapshot, not a new approval.
The standard first-party global
text rates below are USD per million tokens. The packet expires at the end
of 2026-12-31 UTC. Recheck official sources immediately before publication;
do not extend the date or automatically apply a new price or model.

| Model | Reasoning | Input | Cache read | Short write | Long write | Output |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| gpt-5.6-sol | medium | 5 | 0.5 | 6.25 | 12.5 | 30 |
| claude-sonnet-5 | adaptive, default high | 2 | 0.2 | 2.5 | 4 | 10 |
| gemini-3.8-flash | medium | 0.75 | 0.075 | n/a | n/a | 3.75 |

OpenAI cache writes use 30-minute and 12-hour lifetimes. Anthropic uses
5-minute and 1-hour lifetimes and the 2023-06-01 Messages API without beta
features. Google explicit cache storage is outside this policy. No tools,
sampling overrides or schema-constrained outputs are enabled. Use the
16,384-token generated limit including thinking, not an additional allowance.
OpenAI's selected pricing tier covers at most 272,000 input tokens per request.

Official references: [OpenAI model and pricing](https://developers.openai.com/api/docs/models/gpt-5.6-sol.md),
[reasoning](https://developers.openai.com/api/docs/guides/reasoning),
[Claude Sonnet 5](https://platform.claude.com/docs/en/models/sonnet-5/overview),
[Anthropic caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching),
[Google model](https://aistudio.google.com/docs/models/gemini-3.8-flash),
[Interactions](https://aistudio.google.com/api-reference/interactions-api)
and [Google pricing](https://aistudio.google.com/docs/pricing#gemini-3.8-flash).

The regenerated 24 prompts have 232,101 approximate input tokens using
ceil(characters/4), not provider tokenizers. Per-request rounding with 10%
contingency gives 255,324 input tokens. The 393,216 output allocation yields
a **648,540-token stop**. Each provider has eight requests, 85,108 contingent
input tokens and 131,072 generated tokens. The maximum disjoint category
rates give USD 4.996010, 1.651152 and 0.555351 respectively, totaling
**USD 7.202513**. No cache-hit saving or extra retries are assumed.
These are stopping thresholds, not invoice guarantees or spending approval.
All approved rates are exact in nanodollars per token. The projection sums
integer charges, then converts to USD for the packet. Execution, retained
evidence and reports use the same units; a total equal to the ceiling stops.

The dated check reproduces the recorded estimate; publication and execution
use current UTC. The actual account availability and returned model IDs are
not established by offline checks. If the rate window expires before freeze,
recalculate and independently review the new packet. If it expires after
freeze, preserve the frozen identity and do not execute it on stale rates.
