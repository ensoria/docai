#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const ROOT = path.resolve(import.meta.dirname, "../..");
const BASE = "docai-http/benchmarks/openapi-comparison/v3/calibrations";
// Exact historical manifest bytes from d2660cffe911f235f0135c9016355f76bd51c62e.
const MANIFEST_DIGESTS = new Map([
  ["3.0.0-calibration.2", "2dba5a46d903a237cc80a3814cebd58864de2d0c3f19d0eaa168c498230254e1"],
  ["3.0.0-calibration.3", "32e2c9317775cc6ccc9304194f3d85364da48dc97fbcc4c9411e0e8e4d39e006"],
]);
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

function regularFile(root, relative) {
  if (typeof relative !== "string" || relative.includes("\\") || relative.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error(`Invalid historical artifact path: ${relative}`);
  }
  let current = root;
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) throw new Error(`Missing historical artifact: ${relative}`);
    if (stat.isSymbolicLink()) throw new Error(`Historical artifact path contains a symlink: ${relative}`);
  }
  if (!fs.lstatSync(current).isFile()) throw new Error(`Historical artifact must be a regular file: ${relative}`);
  return current;
}

function descriptors(artifacts) {
  return artifacts.map(({ class: artifactClass, path, visibility }) => [artifactClass, path, visibility])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

export async function verifyHistoricalCalibration(version, { repositoryRoot = ROOT } = {}) {
  if (!MANIFEST_DIGESTS.has(version)) throw new Error(`Unsupported historical calibration: ${version}`);
  const root = fs.realpathSync(repositoryRoot);
  const packagePath = `${BASE}/${version}`;
  const manifestBytes = fs.readFileSync(regularFile(root, `${packagePath}/freeze-manifest.json`));
  if (sha256(manifestBytes) !== MANIFEST_DIGESTS.get(version)) throw new Error(`Historical manifest digest mismatch: ${version}`);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  for (const artifact of manifest.artifacts) {
    if (sha256(fs.readFileSync(regularFile(root, artifact.path))) !== artifact.sha256) {
      throw new Error(`SHA-256 mismatch for ${artifact.path}`);
    }
  }

  // Load the original inventory collector only after comparing every declared file.
  const freezePath = regularFile(root, `${packagePath}/runtime/freeze.mjs`);
  const historical = await import(pathToFileURL(freezePath).href);
  const inventory = historical.collectFreezeArtifacts({ repositoryRoot: root, privateRequired: true });
  if (!isDeepStrictEqual(descriptors(inventory), descriptors(manifest.artifacts))) throw new Error(`Historical artifact inventory mismatch: ${version}`);

  const currentRuntime = historical.collectRubyRuntimeIdentity();
  const runtimeMatches = isDeepStrictEqual(currentRuntime, manifest.runtime_environment.ruby);
  if (runtimeMatches) {
    const result = spawnSync(process.execPath, [freezePath, "--check", "--private-required"], { cwd: root, encoding: "utf8" });
    if (result.status !== 0) throw new Error(`Historical strict verification failed: ${version}: ${result.error?.message ?? result.stderr.trim()}`);
  }
  return {
    plan_version: version,
    artifact_integrity: "pass",
    verified_artifacts: manifest.artifacts.length,
    runtime_identity_matches: runtimeMatches,
    runtime_reproduction: runtimeMatches ? "pass" : "not-reproduced",
    recorded_runtime: manifest.runtime_environment.ruby,
    current_runtime: currentRuntime,
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !MANIFEST_DIGESTS.has(args[0])) throw new Error("Usage: check-openapi-comparison-v3-historical-integrity.mjs <3.0.0-calibration.2|3.0.0-calibration.3>");
  const report = await verifyHistoricalCalibration(args[0]);
  console.log(JSON.stringify(report, null, 2));
  if (!report.runtime_identity_matches) console.log("Historical runtime reproduction not verified on this host; artifact integrity only. No Live authorization.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
