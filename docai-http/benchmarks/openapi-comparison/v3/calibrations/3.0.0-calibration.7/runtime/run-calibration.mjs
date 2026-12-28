#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { createAnthropicAdapter } from "./anthropic-adapter.mjs";
import { readTaskPacket } from "./contract.mjs";
import { createGoogleAdapter } from "./google-adapter.mjs";
import { validateFrozenPackage } from "./freeze.mjs";
import { PACKAGE_DIR, readPlan } from "./paths.mjs";
import { createOpenAIAdapter } from "./openai-adapter.mjs";
import { checkProviderConnectivity } from "./provider-adapter-utils.mjs";
import { buildCalibrationPrompts } from "./prompt.mjs";
import { buildRunnerRevision, runApprovedCalibration, validateLivePreflight } from "./runner.mjs";

const APPROVAL = "3.0.0-calibration.7";

async function main() {
  const mode = parseMode(process.argv.slice(2));
  if (mode === "check-connectivity") {
    console.log(JSON.stringify(await checkProviderConnectivity()));
    return;
  }
  const plan = readPlan();
  const adapters = {
    openai: createOpenAIAdapter({ apiKey: process.env.OPENAI_API_KEY }),
    anthropic: createAnthropicAdapter({ apiKey: process.env.ANTHROPIC_API_KEY }),
    google: createGoogleAdapter({ apiKey: process.env.GOOGLE_API_KEY }),
  };
  printPreflight(plan, adapters);
  if (mode === "dry-run") {
    const packet = readTaskPacket(plan);
    const prompts = buildCalibrationPrompts({ plan, packet });
    const result = await runApprovedCalibration({ plan, prompts, execute: false, adapters });
    console.log(`Provider calls: ${result.report.provider_calls}`);
    return;
  }
  if (process.env.DOCAI_LIVE_LLM_APPROVED_CALIBRATION !== APPROVAL) {
    throw new Error(`Live calibration requires DOCAI_LIVE_LLM_APPROVED_CALIBRATION=${APPROVAL}`);
  }
  validateFrozenPackage({ privateRequired: true });
  const modelResolutions = readRequiredJson("model-resolutions.json");
  const costEstimate = readRequiredJson("cost-estimate.json");
  const metricsPacket = readRequiredJson(path.join("private", "contexts", "calibration-metrics.json"));
  const freezeManifest = readRequiredJson("freeze-manifest.json");
  const rubyExecutable = freezeManifest.runtime_environment.ruby.executable;
  const packet = readTaskPacket(plan);
  const prompts = buildCalibrationPrompts({ plan, packet, rubyExecutable });
  const runnerRevision = buildRunnerRevision();
  const preflight = validateLivePreflight({
    plan, prompts, adapters, modelResolutions, costEstimate, metricsPacket, freezeManifest, runnerRevision,
  });
  const result = await runApprovedCalibration({
    plan, prompts, execute: true, approval: APPROVAL, adapters,
    tasks: packet.tasks.filter((task) => plan.calibration.task_ids.includes(task.id)),
    modelResolutions, runnerRevision, livePreflight: preflight,
    clock: () => new Date().toISOString(),
  });
  console.log(JSON.stringify(result.report, null, 2));
}

function parseMode(args) {
  if (args.length !== 1 || !["--dry-run", "--check-connectivity", "--execute"].includes(args[0])) {
    throw new Error("usage: run-calibration.mjs --dry-run | --check-connectivity | --execute");
  }
  return args[0].slice(2);
}

function printPreflight(plan, adapters) {
  console.log(`Plan: ${plan.benchmark_id} ${plan.plan_version}`);
  console.log(`Request ceiling: ${plan.calibration.planned_requests}`);
  console.log(`Attempt ceiling: ${plan.calibration.maximum_attempts_per_work_step}`);
  console.log(`API key presence: openai=${adapters.openai.api_key_status}, anthropic=${adapters.anthropic.api_key_status}, google=${adapters.google.api_key_status}`);
}

function readRequiredJson(...segments) {
  const file = path.join(PACKAGE_DIR, ...segments);
  if (!fs.existsSync(file)) throw new Error(`Live calibration requires ${segments.join("/")}`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
