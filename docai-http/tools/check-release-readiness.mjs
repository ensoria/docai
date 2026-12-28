#!/usr/bin/env node

import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..", "..");

export const CHECKS = [
  ["check-core-fixtures", "docai-http/tools/check-core-fixtures.mjs"],
  ["check-compact-candidates", "docai-http/tools/check-compact-candidates.mjs"],
  ["check-workflow-candidates", "docai-http/tools/check-workflow-candidates.mjs"],
  ["check-webhook-candidates", "docai-http/tools/check-webhook-candidates.mjs"],
  ["check-non-json-candidates", "docai-http/tools/check-non-json-candidates.mjs"],
  ["check-polymorphism-candidates", "docai-http/tools/check-polymorphism-candidates.mjs"],
  ["check-complete-candidates", "docai-http/tools/check-complete-candidates.mjs"],
  ["check-complete-evaluations", "docai-http/tools/check-complete-evaluations.mjs"],
  ["check-rc2-evaluations", "docai-http/tools/check-rc2-evaluations.mjs"],
  ["check-openapi-comparison", "docai-http/tools/check-openapi-comparison.mjs"],
  ["check-conformance-fixtures", "docai-http/tools/check-conformance-fixtures.mjs"],
  ["check-conformance-boundary", "docai-http/tools/check-conformance-boundary.mjs"],
  ["check-openapi-comparison-v3-plan", "docai-http/tools/check-openapi-comparison-v3-plan.mjs", ["--frozen"]],
  ["freeze-openapi-comparison-v3", "docai-http/tools/freeze-openapi-comparison-v3.mjs", ["--check"]],
  ["check-openapi-comparison-v3-parity", "docai-http/tools/check-openapi-comparison-v3-parity.mjs"],
  ["check-openapi-comparison-v3-calibration2-plan", "docai-http/tools/check-openapi-comparison-v3-calibration2-plan.mjs", ["--frozen"]],
  ["check-openapi-comparison-v3-calibration2-historical-integrity", "docai-http/tools/check-openapi-comparison-v3-historical-integrity.mjs", ["3.0.0-calibration.2"]],
  ["check-openapi-comparison-v3-calibration2-parity", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.2/runtime/check-parity.mjs"],
  ["check-openapi-comparison-v3-calibration3-plan", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-plan.mjs"],
  ["check-openapi-comparison-v3-calibration3-historical-integrity", "docai-http/tools/check-openapi-comparison-v3-historical-integrity.mjs", ["3.0.0-calibration.3"]],
  ["check-openapi-comparison-v3-calibration3-parity", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.3/runtime/check-parity.mjs"],
  ["check-openapi-comparison-v3-calibration4-plan", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/check-plan.mjs", ["--frozen"]],
  ["check-openapi-comparison-v3-calibration4-freeze", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/freeze.mjs", ["--check", "--private-required"]],
  ["check-openapi-comparison-v3-calibration4-parity", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/check-parity.mjs"],
  ["check-openapi-comparison-v3-calibration4-evidence-ledger", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.4/runtime/check-evidence-ledger.mjs"],
  ["check-openapi-comparison-v3-calibration5-plan", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/check-plan.mjs", ["--frozen"]],
  ["check-openapi-comparison-v3-calibration5-freeze", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/freeze.mjs", ["--check", "--private-required"]],
  ["check-openapi-comparison-v3-calibration5-parity", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/check-parity.mjs"],
  ["check-openapi-comparison-v3-calibration5-evidence-ledger", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.5/runtime/check-evidence-ledger.mjs"],
  ["check-openapi-comparison-v3-calibration6-plan", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/runtime/check-plan.mjs", ["--frozen"]],
  ["check-openapi-comparison-v3-calibration6-freeze", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/runtime/freeze.mjs", ["--check", "--private-required"]],
  ["check-openapi-comparison-v3-calibration6-parity", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/runtime/check-parity.mjs"],
  ["check-openapi-comparison-v3-calibration6-evidence-ledger", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.6/runtime/check-evidence-ledger.mjs"],
  ["check-openapi-comparison-v3-calibration7-plan", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/runtime/check-plan.mjs", ["--frozen"]],
  ["check-openapi-comparison-v3-calibration7-freeze", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/runtime/freeze.mjs", ["--check", "--private-required"]],
  ["check-openapi-comparison-v3-calibration7-parity", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/runtime/check-parity.mjs"],
  ["check-openapi-comparison-v3-calibration7-evidence-ledger", "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7/runtime/check-evidence-ledger.mjs"],
];

export function runReleaseReadiness(checks = CHECKS) {
  const failures = [];

  checks.forEach(([name, script, args = []]) => {
    console.log(`\n== ${name} ==`);
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      stdio: "inherit",
    });
    if (result.status !== 0) failures.push(name);
  });

  return failures;
}

function main() {
  const failures = runReleaseReadiness();
  console.log(
    "\nOpenAPI comparison v3 3.0.0-calibration.1 remains blocked from Live execution. "
      + "3.0.0-calibration.2 remains blocked from Live execution. "
      + "3.0.0-calibration.3 completed Live and failed its gate; do not rerun it. "
      + "3.0.0-calibration.4 is frozen; Live remains blocked by post-freeze test failures. "
      + "3.0.0-calibration.5 is frozen; Live stopped with unknown accounting. Do not rerun it. "
      + "3.0.0-calibration.6 is frozen; Live stopped with unknown accounting. Do not rerun it. "
      + "3.0.0-calibration.7 is frozen; only one maintainer-operated Live invocation was approved. "
      + "Historical artifact integrity does not establish reproduction of a different recorded runtime. "
      + "A passing general readiness check is not authorization for Live execution; "
      + "see docai-http/OPENAPI-COMPARISON-V3-CALIBRATION-RUNBOOK.md.",
  );
  if (failures.length > 0) {
    console.error("\nRelease readiness check failed:");
    failures.forEach((name) => console.error(`- ${name}`));
    process.exitCode = 1;
    return;
  }

  console.log("\nRelease readiness check passed.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
