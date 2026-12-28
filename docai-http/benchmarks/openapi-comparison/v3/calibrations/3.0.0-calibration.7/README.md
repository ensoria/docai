# Calibration .7

Identity: `docai-http-openapi-comparison-v3` / `3.0.0-calibration.7`.
This draft preserves the evaluation design and exact nanodollar accounting
of .6. The .6 run stopped on a completed OpenAI response with unknown charges.
This draft supports the observed envelope and budgets for January rates.
The versioned runner, policies, contracts, schedule and
storage identities belong to .7. No predecessor results or approval carry over.

The plan and manifest determine the package state. A draft may have prepared
inputs but must have null target IDs, a disabled authority and no manifest.
The [review and release record](../../../../../OPENAPI-COMPARISON-V3-CALIBRATION7-PREPARATION.md)
tracks the current decision. Neither a frozen package nor a valid estimate
is permission to spend. Live execution requires its own explicit approval.

## Evaluation and execution

The two tasks are upload-document-request and complete-checkout-workflow.
Each of three models receives all four conditions: raw, sliced and enriched
OpenAPI, and selected DocAI context. There is one repetition per cell, for
24 requests. The version-dependent ordering is regenerated, not copied.
The reliability gate requires all 24 identities, at least 23 automated
decisions and at most one exceptional run. An incomplete response fails the
gate. An unknown charge stops execution. No response-bearing retry is allowed.

See [cost preflight](MODEL-COST-PREFLIGHT.md), [accounting](USAGE-ACCOUNTING.md)
and [test migration](TEST-MIGRATION.md) for the specific checks. No primary
benchmark is authorized by a calibration result alone.

## Connectivity and diagnostics

The operator can run `node runtime/run-calibration.mjs --check-connectivity`
from this package directory. This opens verified TLS connections on port 443
to the three adapter hosts, with an eight-second deadline per host. It sends
no HTTP request, API key or prompt. It does not test authorization, account
access, proxies or the full HTTP path. The ordinary dry run stays offline.

The runner repeats this check under the execution lock before its first new
attempt. A failed probe creates no attempt or intent. A later transport
failure retains the phase and an allowlisted code or UNKNOWN, not the raw
exception. The charge is still unknown and the batch stops without retry.
Offline history reports use `not-checked` for key presence; they cannot
reconstruct the original environment. Invocation reports use the adapters'
current key status. Neither is an authentication result.

## Ownership and recovery

Direct and CLI execution use the same authenticated preflight, then recheck
the published package and runner revision. Callers cannot select a validator
or ledger. The runner acquires an exclusive lock before reading or reconciling
state and holds it through the last durable checkpoint. The paths are:

- `private/runs/3.0.0-calibration.7/calibration/` for attempts and runs.
- `private/checkpoints/3.0.0-calibration.7/calibration.json` for the checkpoint.
- `private/checkpoints/3.0.0-calibration.7/calibration.execution.lock` for ownership.

Use one designated local checkout. This does not coordinate multiple machines
or independent checkouts. A crash can leave a lock and unresolved intent.
Do not automatically clear either. Confirm the prior process has exited,
inspect the retained evidence and resolve any uncertain call without resending
it before manually removing a confirmed abandoned lock.

## Freeze procedure

The fixed data-only authority authenticates the exact canonical manifest
bytes, including the final LF. Its module is the sole trusted-root exclusion
from the payload and is explicitly bound by the runner revision. The root
is independently trusted; a replacement is not authenticated by the manifest.
Do not substitute another authority, copy a predecessor pin or rebaseline.

After independent draft acceptance and a fresh model and pricing check,
prepare one candidate with the real UTC time and current runtime identity.
Independently verify the candidate and its manifest digest before setting
the fixed authority. The publisher accepts only the reviewed candidate and
cannot change the authority. Require private inputs at publication and for
execution. Public verification without those inputs checks commitments only.

The publication transaction rolls back failures while it owns the lock.
After commitment, a cleanup error is reported separately (exit 2); do not
retry or overwrite the pair. Verify the frozen package and resolve cleanup
before any further action. Run the full suite on the published state, then
verify readiness and a zero-call dry run. No Live request is part of this step.
