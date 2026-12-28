import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { cliFixture } from "./calibration6-cli-helpers.mjs";
import { pinFixtureAuthority } from "./calibration6-freeze-helpers.mjs";

test("TLS-only diagnostics and failed execute leave no attempts or checkpoints", async t => {
  const f = await cliFixture(); t.after(f.cleanup);
  const check = f.spawn("run-calibration", ["--check-connectivity"], {
    DOCAI_LIVE_LLM_APPROVED_CALIBRATION: "", OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "", GOOGLE_API_KEY: "",
  });
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(JSON.parse(check.stdout), {openai: "TLS OK", anthropic: "TLS OK", google: "TLS OK"});
  for (const [provider, host] of [["openai", "api.openai.com"], ["anthropic", "api.anthropic.com"], ["google", "generativelanguage.googleapis.com"]]) {
    const result = f.spawn("run-calibration", ["--execute"], { TASK6_TLS_FAILURE: host });
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(provider + "=ENOTFOUND"));
    assert.doesNotMatch(result.stderr, /fake-openai/);
    assert.equal(f.calls(), 0);
    assert.equal(f.store.readCheckpoint(), null);
    assert.deepEqual(f.store.listAttempts(), []);
    assert.deepEqual(f.store.listRuns(), []);
  }
});

for (const crash of [false, true]) test(`I2 competing CLI refuses before sending; owner ${crash ? "crash" : "completion"}`, async t => {
  const f = await cliFixture();
  const owner = f.spawnAsync({ TASK6_HOLD_TRANSPORT: "yes" });
  const exited = once(owner, "exit");
  let stderr = "";
  owner.stdout.resume();
  owner.stderr.on("data", data => { stderr += data.toString(); });
  t.after(async () => {
    if (owner.exitCode === null && owner.signalCode === null) owner.kill("SIGKILL");
    await exited;
    f.cleanup();
  });
  for (let i = 0; f.calls() === 0 && i < 600; i++) {
    if (owner.exitCode !== null || owner.signalCode !== null) assert.fail(stderr);
    await delay(50);
  }
  assert.equal(f.calls(), 1, stderr);
  const lock = path.join(f.packageDir, "private/checkpoints", f.plan.plan_version, "calibration.execution.lock");
  const before = fs.readFileSync(lock);
  const competing = f.spawn();
  assert.notEqual(competing.status, 0);
  assert.match(competing.stderr, /execution lock already exists/);
  assert.equal(f.calls(), 1);
  assert.deepEqual(fs.readFileSync(lock), before);
  if (crash) {
    owner.kill("SIGKILL");
    await exited;
    assert.deepEqual(fs.readFileSync(lock), before);
    const retry = f.spawn();
    assert.notEqual(retry.status, 0);
    assert.match(retry.stderr, /execution lock already exists/);
    assert.equal(f.calls(), 1);
    assert.ok(f.store.readCheckpoint().in_flight_attempt);
  } else {
    fs.writeFileSync(path.join(f.root, "release-transport"), "");
    assert.equal((await exited)[0], 0, stderr);
    assert.equal(fs.existsSync(lock), false);
    assert.equal(f.calls(), 24);
    assert.equal(f.spawn().status, 0);
    assert.equal(f.calls(), 24);
  }
});

test("actual execute CLI retains all 24 canonical runs and passes genuine verification and gate", async (t) => {
  const f = await cliFixture(); t.after(f.cleanup);
  const result = f.spawn();
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.equal(f.store.listRuns().length, 24, "exit zero must not mask an entrypoint no-op");
  assert.equal(f.store.listAttempts().length, 24);
  assert.equal(f.calls(), 24);
  assert.equal(new Set(f.requests().map(r => r.run_id)).size, 24);
  for (const request of f.requests()) {
    assert.equal(request.body.max_output_tokens ?? request.body.max_tokens ?? request.body.generation_config?.max_output_tokens, 16384);
  }
  const now = Date.now();
  for (const attempt of f.store.listAttempts()) {
    assert.ok(Math.abs(now - Date.parse(attempt.started_at)) < 120000);
    assert.ok(Date.parse(attempt.ended_at) >= Date.parse(attempt.started_at));
    const raw = attempt.response.raw_response;
    if (attempt.provider !== "anthropic") assert.equal(Object.hasOwn(raw, "output_text"), false, "native output must exercise content/steps parsing");
    if (attempt.provider === "openai") {
      assert.equal(raw.text.verbosity, "medium");
      assert.deepEqual(raw.output[0].content[0].logprobs, []);
    }
    if (attempt.provider === "google") {
      assert.ok(raw.steps.some(step => step.type === "thought" && step.signature));
      assert.ok(raw.steps.some(step => step.type === "model_output"));
      assert.equal(attempt.accounting.usage.reasoning_tokens, 1);
      assert.equal(attempt.accounting.usage.final_output_tokens, 1);
      assert.equal(attempt.accounting.usage.output_tokens, 2);
      assert.equal(attempt.accounting.charge.estimated_usd, (0.75 + 2 * 3.75) / 1000000);
    }
    assert.equal(attempt.response.content_text, JSON.stringify(f.tasks.find(task => task.id === attempt.task_id).private.expected_outcome));
  }
  const ledger = { ...f.ledger(f.store), plan: JSON.parse(fs.readFileSync(path.join(f.packageDir, "plan.json"))), expectedRunnerRevision: f.runner.buildRunnerRevision() };
  const verified = f.verifier.verifyCalibrationEvidence(ledger);
  assert.deepEqual(verified.failures, []);
  const gate = await f.load("gate");
  assert.equal(gate.evaluateCalibrationGate(verified.evidence).passed, true);
  const check = f.spawn("check-runs", []);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(JSON.parse(check.stdout).calibration.runs, 24);
  assert.deepEqual(JSON.parse(check.stdout).report.api_key_presence, {openai: "not-checked", google: "not-checked", anthropic: "not-checked"});
  assert.deepEqual(JSON.parse(result.stdout.slice(result.stdout.indexOf("{"))).api_key_presence, {openai: "present", google: "present", anthropic: "present"});
  const again = f.spawn();
  assert.equal(again.status, 0, again.stderr);
  assert.equal(f.calls(), 24);
  assert.equal(f.store.listRuns().length, 24);
  assert.match(again.stdout, /"skipped_completed": 24/);
});

for (const mode of ["openai-billing", "google-tool"]) test(`fix1 actual CLI ${mode} stays unknown and terminal with native evidence`, async t => {
  const f = await cliFixture(); t.after(f.cleanup);
  const env = { TASK6_FAKE_NATIVE: mode };
  const result = f.spawn("run-calibration", ["--execute"], env);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.calls(), mode === "openai-billing" ? 1 : 9);
  assert.equal(f.store.readCheckpoint().stop_reason, "accounting-unknown");
  const last = f.store.listAttempts().at(-1);
  assert.equal(last.accounting.charge.estimated_usd, null);
  const lastRun = f.store.listRuns().at(-1);
  assert.equal(lastRun.accuracy_status, "not-evaluated");
  assert.equal(lastRun.implementation_defect, true);
  assert.deepEqual(lastRun.raw_response, last.response.raw_response);
  if (mode === "openai-billing") assert.equal(last.response.raw_response.output[0].content[0].billing_addon, null);
  else assert.equal(last.response.raw_response.steps.at(-1).type, "function_call");
  const before = f.calls();
  assert.equal(f.spawn("run-calibration", ["--execute"], env).status, 0);
  assert.equal(f.calls(), before);
});

for (const mode of ["reject", "read", "partial"]) test(`actual CLI ${mode} retains terminal evidence and never retries or resends`, async t => {
  const f = await cliFixture(); t.after(f.cleanup);
  const env = { TASK6_FAKE_TRANSPORT: mode };
  const result = f.spawn("run-calibration", ["--execute"], env);
  assert.equal(result.status, 0, result.stderr);
  if (mode === "partial") {
    // Complete accounting permits continuing the schedule, never retrying a response.
    assert.equal(f.calls(), 24);
    assert.ok(f.store.listRuns().every(r => r.transport_status === "incomplete" && r.content_json === null));
  } else {
    assert.equal(f.calls(), 1);
    assert.equal(f.store.readCheckpoint().stop_reason, "accounting-unknown");
    assert.equal(f.store.listAttempts()[0].accounting.charge.estimated_usd, null);
    const expected = mode === "reject" ? "fetch (ENOTFOUND)" : "response-body (UNKNOWN)";
    assert.equal(f.store.listAttempts()[0].error.message, "OpenAI transport failed: " + expected);
    assert.doesNotMatch(JSON.stringify(f.ledger()), /fake-openai|ambiguous fake|fake response read/);
    assert.equal(f.spawn("check-runs", []).status, 0);
  }
  const before = f.calls();
  assert.equal(f.spawn("run-calibration", ["--execute"], {...env, TASK6_TLS_FAILURE: "api.openai.com"}).status, 0);
  assert.equal(f.calls(), before);
});

test("actual CLI null freeze anchor makes zero calls", async t => {
  const f = await cliFixture(); t.after(f.cleanup);
  await pinFixtureAuthority(f.packageDir, null);
  const result = f.spawn();
  assert.notEqual(result.status, 0); assert.match(result.stderr, /disabled|anchor|artifact/i);
  assert.equal(f.calls(), 0); assert.equal(f.store.listAttempts().length, 0);
});

test("actual CLI blocks approval, credentials, freeze and unresolved intent before transport", async (t) => {
  const f = await cliFixture(); t.after(f.cleanup);
  for (const [name, overrides, expected] of [["approval", { DOCAI_LIVE_LLM_APPROVED_CALIBRATION: "wrong" }, /requires DOCAI/], ["credentials", { OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "", GOOGLE_API_KEY: "", GEMINI_API_KEY: "" }, /key.*required|key.*present/i]]) {
    await t.test(name, () => {
      const result = f.spawn("run-calibration", ["--execute"], overrides);
      assert.notEqual(result.status, 0); assert.match(result.stderr, expected);
      assert.equal(f.calls(), 0); assert.equal(f.store.listRuns().length, 0);
    });
  }
  const manifestPath = path.join(f.packageDir, "freeze-manifest.json");
  const manifest = fs.readFileSync(manifestPath);
  fs.writeFileSync(manifestPath, "{}\n");
  const bad = f.spawn(); assert.notEqual(bad.status, 0); assert.equal(f.calls(), 0);
  fs.writeFileSync(manifestPath, manifest);
  const prompt = f.prompts[0];
  const revision = f.runner.buildRunnerRevision();
  const identity = { benchmark_id: f.plan.benchmark_id, plan_version: f.plan.plan_version, batch_id: "calibration", run_id: prompt.run_id, api_id: prompt.api_id, task_id: prompt.task_id, target_id: prompt.target.id, provider: prompt.target.provider, condition: prompt.condition, repetition: prompt.repetition, runner_revision: revision };
  const now = "2026-11-09T00:00:00.000Z";
  f.store.initialize();
  f.store.writeCheckpoint("calibration", { checkpoint_version: "1", benchmark_id: f.plan.benchmark_id, plan_version: f.plan.plan_version, batch_id: "calibration", status: "open", stop_reason: null, attempt_count: 1, completed_run_ids: [], in_flight_attempt: { intent_version: "1", ...identity, attempt_number: 1, started_at: now }, runner_revision: revision, updated_at: now });
  const before = f.store.readCheckpoint();
  const blocked = f.spawn();
  assert.notEqual(blocked.status, 0); assert.match(blocked.stderr, /unresolved-in-flight-intent/);
  assert.equal(f.calls(), 0); assert.deepEqual(f.store.readCheckpoint(), before);
});
