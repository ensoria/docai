import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { EventEmitter } from "node:events";
import { pathToFileURL } from "node:url";
import { pinFixtureAuthority } from "./calibration7-freeze-helpers.mjs";

const source = path.resolve(import.meta.dirname, "../../benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7");
export let revision;

export async function fixture() {
  const HostDate = globalThis.Date;
  let now = HostDate.parse("2026-12-28T12:00:00.000Z");
  // Test-local eligibility clock; production exposes no dated execution option.
  globalThis.Date = class extends HostDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  const connect = tls.connect;
  tls.connect = () => {
    const socket = Object.assign(new EventEmitter(), { authorized: true, destroy() {} });
    queueMicrotask(() => socket.emit("secureConnect"));
    return socket;
  };
  const restoreClock = () => { globalThis.Date = HostDate; tls.connect = connect; };
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "calibration7-stops-")));
  const packageDir = path.join(root, "docai-http/benchmarks/openapi-comparison/v3/calibrations/3.0.0-calibration.7");
  try {
    for (const entry of ["runtime", "plan.json", "contracts.json", "continuity", "calibration-schedule.jsonl"]) {
      fs.cpSync(path.join(source, entry), path.join(packageDir, entry), { recursive: true });
    }
    fs.cpSync(path.resolve(source, "../../../../../fixtures/conformance/v1.0.0"), path.join(root, "docai-http/fixtures/conformance/v1.0.0"), { recursive: true });
    const load = (name) => import(pathToFileURL(path.join(packageDir, "runtime", `${name}.mjs`)).href);
    const runner = await load("runner");
    const verifier = await load("evidence-verifier");
    const { readPlan } = await load("paths");
    const { readTaskPacket } = await load("contract");
    const { buildCalibrationPrompts, buildPromptMetrics } = await load("prompt");
    const { buildCostEstimate, buildModelResolutions } = await load("estimate-cost");
    const errors = await load("provider-errors");
    const plan = readPlan();
    // Every fixture begins as a disposable draft, even after production freezes.
    plan.status = "calibration-draft";
    delete plan.freeze;
    plan.targets.forEach((target) => { target.model_id = null; });
    fs.writeFileSync(path.join(packageDir, "plan.json"), `${JSON.stringify(plan, null, 2)}\n`);
    const packet = readTaskPacket(plan);
    const prompts = buildCalibrationPrompts({ plan, packet });
    const tasks = packet.tasks.filter((task) => plan.calibration.task_ids.includes(task.id));
    const models = buildModelResolutions(plan);
    const metrics = buildPromptMetrics(prompts, { plan, packet });
    const cost = buildCostEstimate({ plan, metricsPacket: metrics, modelResolutions: models, outputTokensPerRequestCeiling: 16384, inputContingencyPercent: 10, estimatedAt: `${models.catalog_checked_on}T00:00:00Z` });
    fs.mkdirSync(path.join(packageDir, "private/prompts"), { recursive: true });
    fs.writeFileSync(path.join(packageDir, "private/prompts/calibration.jsonl"), `${prompts.map(JSON.stringify).join("\n")}\n`);
    fs.mkdirSync(path.join(packageDir, "private/contexts"), { recursive: true });
    fs.writeFileSync(path.join(packageDir, "private/contexts/calibration-metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`);
    fs.writeFileSync(path.join(packageDir, "model-resolutions.json"), `${JSON.stringify(models, null, 2)}\n`);
    fs.writeFileSync(path.join(packageDir, "cost-estimate.json"), `${JSON.stringify(cost, null, 2)}\n`);
    fs.writeFileSync(path.join(packageDir, "README.md"), "# Disposable synthetic fixture\n");
    const testsDir = path.join(root, "docai-http/tools/tests");
    fs.mkdirSync(testsDir, { recursive: true });
    for (const name of fs.readdirSync(import.meta.dirname).filter(name => /^openapi-comparison-v3-calibration7-.*\.test\.mjs$/.test(name) || /^calibration7-.*-helpers\.mjs$/.test(name))) {
      fs.copyFileSync(path.join(import.meta.dirname, name), path.join(testsDir, name));
    }
    const freeze = await load("freeze");
    const artifacts = freeze.collectFreezeArtifacts({ repositoryRoot: root, privateRequired: true });
    const sealed = freeze.buildCalibrationFreeze({ plan, modelResolutions: models, artifacts, rootDir: root, frozenAt: "2026-11-10T00:00:00Z", planArtifactPath: path.relative(root, path.join(packageDir, "plan.json")) });
    const frozen = sealed.plan;
    await pinFixtureAuthority(packageDir, sealed.manifest);
    for (const [name, value] of [["plan.json", frozen], ["freeze-manifest.json", sealed.manifest]]) {
      fs.writeFileSync(path.join(packageDir, name), `${JSON.stringify(value, null, 2)}\n`);
    }
    Object.assign(plan, frozen);
    revision = runner.buildRunnerRevision();
    const store = new runner.FileRunStore({
      runsDir: path.join(packageDir, "private/runs", plan.plan_version),
      checkpointsDir: path.join(packageDir, "private/checkpoints", plan.plan_version),
    });
    function resetLedger() {
      for (const file of ledgerFiles(store)) fs.rmSync(file, { force: true });
      store.initialize();
    }
    function execution(execute) {
      const adapters = Object.fromEntries(plan.targets.map(({ provider }) => [provider, { provider, api_key_status: "present", execute }]));
      const livePreflight = runner.validateLivePreflight({ plan: frozen, prompts, adapters, modelResolutions: models, costEstimate: cost, metricsPacket: metrics, freezeManifest: sealed.manifest, runnerRevision: revision });
      return { plan: frozen, prompts, adapters, modelResolutions: models, tasks, livePreflight, runnerRevision: revision, clock: () => "2026-11-09T00:00:00.000Z", execute: true, approval: plan.plan_version };
    }
    const { normalizeProviderUsage } = await load("provider-usage");
    const { providerCompletion } = await load("provider-adapter-utils");
    function response(prompt, usage = { input_tokens: 1, output_tokens: 2, total_tokens: 3 }, extra = {}) {
      const provider = prompt.target.provider;
      const model = models.targets.find((target) => target.target_id === prompt.target.id).resolved_model;
      const nativeUsage = provider === "anthropic" ? { input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
        : provider === "google" ? { total_input_tokens: usage.input_tokens, total_output_tokens: usage.output_tokens, total_thought_tokens: 0, total_cached_tokens: 0, total_tool_use_tokens: 0, total_tokens: usage.total_tokens } : { input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, ...usage };
      const raw = { model, ...(provider === "anthropic" ? { stop_reason: "end_turn" } : { status: "completed" }), usage: nativeUsage, ...extra };
      const content = JSON.stringify(tasks.find((task) => task.id === prompt.task_id).private.expected_outcome);
      if (provider === "anthropic") raw.content = [{ type: "text", text: content }];
      else raw.output_text = content;
      return { content_text: content, completion: providerCompletion(provider, raw), usage: normalizeProviderUsage({ provider, nativeUsage: raw.usage }), resolved_model: model, provider_request_id: "synthetic-request", raw_response: raw };
    }
    const ledger = (source = store) => ({ plan, prompts, tasks, attempts: source.listAttempts(), runs: source.listRuns(), checkpoint: source.readCheckpoint(), expectedRunnerRevision: revision });
    return { root, packageDir, load, runner, verifier, errors, plan, prompts, tasks, execution, response, store, resetLedger, ledger, cost, models, metrics, sealed,
      setNow: value => { now = HostDate.parse(value); }, cleanup: () => { restoreClock(); fs.rmSync(root, { recursive: true, force: true }); } };
  } catch (error) { restoreClock(); fs.rmSync(root, { recursive: true, force: true }); throw error; }
}

export function watchWrites(store) {
  const snapshot = () => ledgerFiles(store).map(file => {
    const stat = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
    return stat ? `${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}` : "";
  });
  const before = snapshot();
  return () => snapshot().filter((state, index) => state !== before[index]).length;
}

function ledgerFiles(store) {
  return [path.join(store.runsDir, "calibration/attempts.jsonl"), path.join(store.runsDir, "calibration/runs.jsonl"),
    path.join(store.checkpointsDir, "calibration.json")];
}

export function predecessor(ledger) {
  const terminal = ledger.attempts.at(-1);
  const { record_version, ended_at, status, provider_call, response, error, accounting, ...identity } = terminal;
  return { ...ledger.checkpoint, status: "open", stop_reason: null, completed_run_ids: ledger.runs.slice(0, -1).map((run) => run.run_id), in_flight_attempt: { intent_version: "1", ...identity }, updated_at: terminal.started_at };
}
