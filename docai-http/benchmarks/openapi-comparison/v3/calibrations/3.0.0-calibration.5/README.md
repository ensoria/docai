# Calibration .5

Identity: `docai-http-openapi-comparison-v3` / `3.0.0-calibration.5`.
The successor preserves the reviewed evaluation design of .4. Cost tests
now use an
isolated draft input, and checked-in cost data are verified against the
actual plan. The approved rates, projection, retained charges, budget stops
and reports use integer nanodollars to avoid order-dependent rounding.
The versioned runner, policies, contracts, schedule and
storage identities belong to .5. No predecessor results or approval carry over.

The plan and manifest determine the package state. A draft may have prepared
inputs but must have null target IDs, a disabled authority and no manifest.
The [review and release record](../../../../../OPENAPI-COMPARISON-V3-CALIBRATION5-PREPARATION.md)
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

## Ownership and recovery

Direct and CLI execution use the same authenticated preflight, then recheck
the published package and runner revision. Callers cannot select a validator
or ledger. The runner acquires an exclusive lock before reading or reconciling
state and holds it through the last durable checkpoint. The paths are:

- `private/runs/3.0.0-calibration.5/calibration/` for attempts and runs.
- `private/checkpoints/3.0.0-calibration.5/calibration.json` for the checkpoint.
- `private/checkpoints/3.0.0-calibration.5/calibration.execution.lock` for ownership.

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
