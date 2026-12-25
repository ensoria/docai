import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture, watchWrites } from "./calibration5-stop-helpers.mjs";
import { pinFixtureAuthority } from "./calibration5-freeze-helpers.mjs";

for (const terminal of ["stopped", "complete"]) {
  test(`F1 ${terminal} calibration cannot send again via another store`, async t => {
    const f = await fixture(); t.after(f.cleanup);
    let sends = 0;
    const execute = async ({ prompt }) => {
      sends++;
      return f.response(prompt, terminal === "stopped" ? { input_tokens: 1000000, output_tokens: 2, total_tokens: 1000002 } : undefined);
    };
    const input = f.execution(execute);
    const first = await f.runner.runApprovedCalibration(input);
    assert.equal(first.checkpoint.status, terminal);
    assert.equal(first.checkpoint.stop_reason, terminal === "stopped" ? "accounting-unknown" : null);
    const expected = terminal === "stopped" ? 1 : 24;
    assert.equal(sends, expected);
    const writes = watchWrites(f.store);
    const alternate = new f.runner.FileRunStore({
      runsDir: path.join(f.packageDir, "private/runs/alternate"),
      checkpointsDir: path.join(f.packageDir, "private/checkpoints/alternate"),
    });
    for (const store of [alternate, new f.runner.MemoryRunStore()]) {
      await assert.rejects(f.runner.runApprovedCalibration({ ...input, store }), /unknown option store/);
      assert.equal(sends, expected);
      assert.deepEqual(store.listAttempts(), []);
      assert.deepEqual(store.listRuns(), []);
      assert.equal(store.readCheckpoint(), null);
    }
    assert.equal(fs.existsSync(alternate.runsDir), false);
    assert.equal(fs.existsSync(alternate.checkpointsDir), false);
    const resumed = await f.runner.runApprovedCalibration(f.execution(execute));
    assert.deepEqual(resumed.checkpoint, first.checkpoint);
    assert.equal(sends, expected);
    assert.equal(writes(), 0);
  });
}

test("B1 direct runner preflight requires the published authoritative package", async t => {
  const f = await fixture(); t.after(f.cleanup);
  const transport = async () => { assert.fail("unexpected transport"); };
  const execution = f.execution(transport);
  const input = { plan: f.plan, prompts: f.prompts, adapters: execution.adapters, modelResolutions: f.models,
    costEstimate: f.cost, metricsPacket: f.metrics, freezeManifest: f.sealed.manifest, runnerRevision: execution.runnerRevision };
  assert.throws(() => f.runner.validateLivePreflight({ ...input, validateFreezeArtifacts: () => true }), /unknown option/);
  assert.throws(() => f.runner.validateLivePreflight({ ...input, runnerRevision: "unexpected" }), /revision/);
  const manifestFile = path.join(f.packageDir, "freeze-manifest.json");
  const bytes = fs.readFileSync(manifestFile);
  fs.unlinkSync(manifestFile);
  assert.throws(() => f.runner.validateLivePreflight(input), /manifest|ENOENT/i);
  fs.writeFileSync(manifestFile, bytes);
  await pinFixtureAuthority(f.packageDir, null);
  assert.throws(() => f.runner.validateLivePreflight(input), /anchor|authority|disabled/i);
  await pinFixtureAuthority(f.packageDir, f.sealed.manifest);
  assert.ok(f.runner.validateLivePreflight(input));
});

test("checker returns the verified report and never exposes invalid checkpoint claims", async (t) => {
  const f = await fixture(); t.after(f.cleanup);
  const { store } = f;
  const execution = f.execution(async () => { throw new Error("synthetic stop"); });
  const result = await f.runner.runApprovedCalibration(execution);
  assert.equal(result.report.usage.complete, false);
  const { checkCalibrationRunState } = await f.load("check-runs");
  const input = { plan: f.plan, prompts: f.prompts, tasks: f.tasks, store, runnerRevision: execution.runnerRevision };
  const checked = checkCalibrationRunState(input);
  assert.deepEqual(checked.failures, []);
  assert.deepEqual(checked.report, f.runner.buildCalibrationReport({ evidence: f.verifier.verifyCalibrationEvidence(f.ledger(store)).evidence }));
  store.writeCheckpoint("calibration", { ...store.readCheckpoint(), status: "complete" });
  const invalid = checkCalibrationRunState(input);
  assert.ok(invalid.failures.length > 0);
  assert.equal(invalid.report, null);
  assert.equal(invalid.calibration, null);
});

test("file store confines checkpoint identities and preserves unsafe files without repair", async t => {
  const f = await fixture(); t.after(f.cleanup);
  const runsDir = path.join(f.packageDir, "private/runs", "synthetic");
  const checkpointsDir = path.join(f.packageDir, "private/checkpoints", "synthetic");
  const store = new f.runner.FileRunStore({ runsDir, checkpointsDir });
  assert.deepEqual(store.listAttempts(), []);
  assert.equal(fs.existsSync(runsDir), false);
  assert.throws(() => store.readCheckpoint("../outside"), /batch id/);
  assert.throws(() => new f.runner.FileRunStore({ runsDir: f.root, checkpointsDir }), /approved private root/);
  store.initialize();
  assert.equal(fs.statSync(runsDir).mode & 0o777, 0o700);
  const source = path.join(f.root, "outside.json");
  fs.writeFileSync(source, "{}\n", { mode: 0o600 });
  const file = path.join(checkpointsDir, "calibration.json");
  fs.symlinkSync(source, file);
  assert.throws(() => store.readCheckpoint(), /symlink/);
  assert.equal(fs.readFileSync(source, "utf8"), "{}\n");
  fs.unlinkSync(file); fs.writeFileSync(file, "{}\n", { mode: 0o644 });
  assert.throws(() => store.readCheckpoint(), /permissions/);
  assert.equal(fs.statSync(file).mode & 0o777, 0o644);
  fs.chmodSync(file, 0o600);
  const log = path.join(runsDir, "calibration/attempts.jsonl");
  fs.writeFileSync(log, "{}", { mode: 0o600 });
  assert.throws(() => store.listAttempts(), /newline/);
  fs.writeFileSync(log, "{}\n"); fs.chmodSync(log, 0o644);
  assert.throws(() => store.listAttempts(), /permissions/);
  assert.equal(fs.statSync(log).mode & 0o777, 0o644);
});

test("runner revision binds native pricing and semantic reconstruction dependencies", async t => {
  const f = await fixture(); t.after(f.cleanup);
  const before = f.runner.buildRunnerRevision();
  for (const name of ["provider-usage", "billing", "semantic-predicates", "answer-values", "check-evidence-ledger"]) {
    const file = path.join(f.packageDir, "runtime", name + ".mjs"), bytes = fs.readFileSync(file);
    try {
      fs.appendFileSync(file, "\n// disposable dependency drift\n");
      assert.notEqual(f.runner.buildRunnerRevision(), before, name);
    } finally { fs.writeFileSync(file, bytes); }
  }
});

test("runner rejects the store option without reading it", async t => {
  const f = await fixture(); t.after(f.cleanup);
  let calls = 0;
  const options = f.execution(async ({ prompt }) => { calls++; return f.response(prompt); });
  let getters = 0;
  Object.defineProperty(options, "store", { get() { getters++; throw new Error("getter invoked"); } });
  await assert.rejects(f.runner.runApprovedCalibration(options), /unknown option store/);
  assert.equal(getters, 0); assert.equal(calls, 0);
});

test("runner completion report includes every charge without rereading after final write", async (t) => {
  const f = await fixture(); t.after(f.cleanup);
  let calls = 0;
  const prototype = f.runner.FileRunStore.prototype;
  const write = prototype.writeCheckpoint;
  prototype.writeCheckpoint = function (batch, checkpoint) {
    write.call(this, batch, checkpoint);
    if (checkpoint.status === "complete") {
      this.listAttempts = this.listRuns = this.readCheckpoint = () => { throw new Error("post-finish reread"); };
    }
  };
  const result = await f.runner.runApprovedCalibration(f.execution(async ({ prompt }) => {
    calls += 1;
    return f.response(prompt);
  }));
  assert.equal(result.report.status, "complete");
  assert.equal(result.report.counts.completed, 24);
  assert.equal(result.report.counts.attempts, 24);
  assert.equal(result.report.provider_calls, 24);
  assert.equal(result.report.confirmed_provider_responses, 24);
  assert.equal(result.report.usage.total_tokens, 72);
  assert.equal(result.report.usage.unknown_attempts, 0);
  assert.equal(result.report.usage.complete, true);
});
