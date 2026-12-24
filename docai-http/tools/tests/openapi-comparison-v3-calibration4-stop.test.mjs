import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fixture, predecessor, revision, watchWrites } from "./calibration4-stop-helpers.mjs";
import { documentedNativeResponse } from "./calibration4-evidence-helpers.mjs";

let f;
let accounting;
before(async () => { f = await fixture(); accounting = (await f.load("record")).nativeAccountingForAttempt; });
after(() => f?.cleanup());
const fatalReasons = ["implementation-defect", "authentication_error", "billing_error", "model_unavailable"];

test("E1/E3 round2 unsupported message text is retained and stops durably without resending", async () => {
  const { createOpenAIAdapter } = await f.load("openai-adapter");
  const expected = f.response(f.prompts[0]);
  const raw = documentedNativeResponse("openai", expected.resolved_model, expected.content_text);
  raw.output[0].text = "contradiction";
  let calls = 0;
  const adapter = createOpenAIAdapter({ apiKey: "synthetic-key", fetchImpl: async () => {
    calls++;
    return new Response(JSON.stringify(raw), { status: 200 });
  } });
  const options = f.execution(adapter.execute);
  const result = await f.runner.runApprovedCalibration(options);
  assert.equal(result.checkpoint.stop_reason, "accounting-unknown");
  const ledger = f.ledger(options.store);
  assert.equal(ledger.attempts[0].status, "provider-error");
  assert.deepEqual(ledger.attempts[0].error.response_body, raw);
  assert.equal(ledger.attempts[0].accounting.usage.total_tokens, 3);
  assert.equal(ledger.attempts[0].accounting.charge.estimated_usd, null);
  assert.equal(ledger.runs[0].accuracy_status, "not-evaluated");
  assert.deepEqual(f.verifier.verifyCalibrationEvidence(ledger).failures, []);
  await f.runner.runApprovedCalibration(options);
  assert.equal(calls, 1);
});

test("E3 malformed successful response retains native body, known counts and durable stop", async () => {
  const { createOpenAIAdapter } = await f.load("openai-adapter");
  const model = f.models.targets[0].resolved_model;
  const raw = { model, status: "completed", output: {}, usage: { input_tokens: 1, output_tokens: 2,
    total_tokens: 3, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } } };
  let calls = 0;
  const adapter = createOpenAIAdapter({ apiKey: "synthetic-key", fetchImpl: async () => {
    calls++;
    return new Response(JSON.stringify(raw), { status: 200 });
  } });
  const options = f.execution(adapter.execute);
  const result = await f.runner.runApprovedCalibration(options);
  assert.equal(result.checkpoint.stop_reason, "accounting-unknown");
  const ledger = f.ledger(options.store);
  assert.equal(ledger.attempts[0].status, "provider-error");
  assert.deepEqual(ledger.attempts[0].error.response_body, raw);
  assert.equal(ledger.attempts[0].accounting.usage.total_tokens, 3);
  assert.equal(ledger.runs[0].accuracy_status, "not-evaluated");
  assert.deepEqual(f.verifier.verifyCalibrationEvidence(ledger).failures, []);
  await f.runner.runApprovedCalibration(options);
  assert.equal(calls, 1);
});

for (const extra of [{ outputs: [{ text: "contradictory answer" }] }, { candidates: [null] }]) {
  test(`E1/E3 rereview Google ${Object.keys(extra)[0]} stops durably with native evidence`, async () => {
    const { createGoogleAdapter } = await f.load("google-adapter");
    let calls = 0, googleCalls = 0, raw;
    const options = f.execution(async ({ prompt, modelResolution }) => {
      calls++;
      if (prompt.target.provider !== "google") return f.response(prompt);
      raw = { ...f.response(prompt).raw_response, ...extra };
      return createGoogleAdapter({ apiKey: "synthetic-key", fetchImpl: async () => {
        googleCalls++;
        return new Response(JSON.stringify(raw), { status: 200 });
      } }).execute({ prompt, modelResolution });
    });
    const result = await f.runner.runApprovedCalibration(options);
    assert.equal(result.checkpoint.stop_reason, "accounting-unknown");
    const ledger = f.ledger(options.store);
    const attempt = ledger.attempts.at(-1);
    assert.equal(attempt.status, "provider-error");
    assert.deepEqual(attempt.error.response_body, raw);
    assert.equal(attempt.accounting.usage.total_tokens, 3);
    assert.equal(attempt.accounting.charge.estimated_usd, null);
    assert.equal(ledger.runs.at(-1).accuracy_status, "not-evaluated");
    assert.deepEqual(f.verifier.verifyCalibrationEvidence(ledger).failures, []);
    const before = calls;
    await f.runner.runApprovedCalibration(options);
    assert.equal(calls, before);
    assert.equal(googleCalls, 1);
  });
}

for (const [label, wire] of [
  ["precision-loss", '{"output_text":"\\u0073ynthetic-key","usage":{"input_tokens":9007199254740993}}'],
  ["B2 duplicate usage", '{"output_text":"\\u0073ynthetic-key","usage":{"input_tokens":100000,"\\u0069nput_tokens":1,"output_tokens":2,"total_tokens":3}}'],
]) test(`E3 rereview ${label} wire evidence stops without fabricating counts or resending`, async () => {
  const { createOpenAIAdapter } = await f.load("openai-adapter");
  let calls = 0;
  const adapter = createOpenAIAdapter({ apiKey: "synthetic-key", fetchImpl: async () => {
    calls++;
    return new Response(wire, { status: 200 });
  } });
  const options = f.execution(adapter.execute);
  const result = await f.runner.runApprovedCalibration(options);
  assert.equal(result.checkpoint.stop_reason, "accounting-unknown");
  const ledger = f.ledger(options.store);
  const attempt = ledger.attempts[0];
  assert.equal(attempt.status, "provider-error");
  assert.equal(attempt.error.response_body, wire.replace("\\u0073ynthetic-key", "<redacted>"));
  assert.equal(attempt.accounting.usage.input_tokens, null);
  assert.equal(attempt.accounting.charge.estimated_usd, null);
  assert.equal(ledger.runs[0].accuracy_status, "not-evaluated");
  assert.deepEqual(f.verifier.verifyCalibrationEvidence(ledger).failures, []);
  await f.runner.runApprovedCalibration(options);
  assert.equal(calls, 1);
});

test("B3 incomplete OpenAI message is retained without semantic scoring", async () => {
  const { createOpenAIAdapter } = await f.load("openai-adapter");
  const options = f.execution(async ({ prompt, modelResolution }) => {
    if (prompt.target.provider !== "openai") return f.response(prompt);
    const expected = f.response(prompt);
    const raw = documentedNativeResponse("openai", expected.resolved_model, expected.content_text);
    raw.output[0].status = "incomplete";
    return createOpenAIAdapter({ apiKey: "synthetic-key", fetchImpl: async () => new Response(JSON.stringify(raw)) })
      .execute({ prompt, modelResolution });
  });
  await f.runner.runApprovedCalibration(options);
  const ledger = f.ledger(options.store);
  const run = ledger.runs[0];
  assert.equal(run.transport_status, "incomplete");
  assert.equal(run.accuracy_status, "not-evaluated");
  assert.deepEqual(f.verifier.verifyCalibrationEvidence(ledger).failures, []);
});

function fatalLedger(reason) {
  const prompt = f.prompts[0];
  const attempt = {
    record_version: "2", benchmark_id: f.plan.benchmark_id, plan_version: f.plan.plan_version, batch_id: "calibration", run_id: prompt.run_id, api_id: prompt.api_id, task_id: prompt.task_id, target_id: prompt.target.id, provider: prompt.target.provider, condition: prompt.condition, repetition: 1, attempt_number: 1, started_at: "2026-11-09T00:00:00.000Z", ended_at: "2026-11-09T00:00:01.000Z", status: reason === "implementation-defect" ? reason : "provider-error", provider_call: true, response: null,
    error: reason === "implementation-defect" ? { name: "Error", message: "synthetic defect" } : { name: "ProviderResponseError", message: "synthetic rejection", http_status: 403, category: reason, stop_reason: null, provider_request_id: null, response_body: null, retryable: false, usable_response: true }, runner_revision: revision,
  };
  attempt.accounting = accounting(attempt);
  if (attempt.status === "provider-error") {
    attempt.error.usage = attempt.accounting.usage;
    attempt.error.completion = { complete: false, category: "incomplete", provider_status: null, stop_reason: null };
  }
  const run = f.verifier.deriveCanonicalRun({ plan: f.plan, prompt, task: f.tasks.find((task) => task.id === prompt.task_id), attempts: [attempt], runnerRevision: revision });
  return { plan: f.plan, prompts: f.prompts, tasks: f.tasks, attempts: [attempt], runs: [run], checkpoint: { checkpoint_version: "1", benchmark_id: f.plan.benchmark_id, plan_version: f.plan.plan_version, batch_id: "calibration", status: "stopped", stop_reason: reason, attempt_count: 1, completed_run_ids: [run.run_id], in_flight_attempt: null, runner_revision: revision, updated_at: attempt.ended_at }, expectedRunnerRevision: revision };
}

for (const reason of fatalReasons) {
  test(`verifier binds ${reason} to the stopped terminal prefix`, () => {
    const valid = fatalLedger(reason);
    assert.deepEqual(f.verifier.verifyCalibrationEvidence(valid).failures, []);
    for (const drift of [{ status: "open", stop_reason: null }, { status: "complete", stop_reason: null }, { status: "stopped", stop_reason: null }, { status: "stopped", stop_reason: "token-ceiling" }]) {
      const result = f.verifier.verifyCalibrationEvidence({ ...valid, checkpoint: { ...valid.checkpoint, ...drift } });
      assert.equal(result.evidence, null, JSON.stringify(drift));
      assert.match(result.failures.join("\n"), /fatal|stop reason|stop_reason/);
    }
    const later = structuredClone(valid.attempts[0]);
    const prompt = f.prompts[1];
    Object.assign(later, { run_id: prompt.run_id, condition: prompt.condition, status: "response", response: f.response(prompt), error: null });
    later.accounting = accounting(later);
    const run = f.verifier.deriveCanonicalRun({ plan: f.plan, prompt, task: f.tasks.find((task) => task.id === prompt.task_id), attempts: [later], runnerRevision: revision });
    valid.attempts.push(later); valid.runs.push(run); valid.checkpoint.attempt_count += 1; valid.checkpoint.completed_run_ids.push(run.run_id);
    const result = f.verifier.verifyCalibrationEvidence(valid);
    assert.equal(result.evidence, null);
    assert.match(result.failures.join("\n"), /after fatal/);
  });

  for (const missingRun of [true, false]) {
    test(`reconciliation preserves ${reason}, missing run=${missingRun}`, () => {
      const ledger = fatalLedger(reason);
      ledger.checkpoint = predecessor(ledger);
      if (missingRun) ledger.runs.pop();
      const result = f.verifier.reconcileCalibrationEvidence(ledger);
      assert.deepEqual(result.failures, []);
      assert.equal(result.reconciliation.checkpoint.status, "stopped");
      assert.equal(result.reconciliation.checkpoint.stop_reason, reason);
      const recovered = { ...ledger, runs: [...ledger.runs, ...result.reconciliation.runs_to_append], checkpoint: result.reconciliation.checkpoint };
      assert.deepEqual(f.verifier.verifyCalibrationEvidence(recovered).failures, []);
    });
  }
}

test("verifier rejects a fatal stop reason without fatal evidence", () => {
  const ledger = fatalLedger("implementation-defect");
  ledger.attempts = []; ledger.runs = []; ledger.checkpoint.attempt_count = 0; ledger.checkpoint.completed_run_ids = [];
  assert.equal(f.verifier.verifyCalibrationEvidence(ledger).evidence, null);
});

test("fatal-stop validation still returns failures for malformed attempts", () => {
  for (const malformed of [null, false, "invalid", {}]) {
    const ledger = fatalLedger("implementation-defect");
    ledger.attempts[0] = malformed;
    let result;
    assert.doesNotThrow(() => { result = f.verifier.verifyCalibrationEvidence(ledger); });
    assert.equal(result.evidence, null);
    assert.notEqual(result.failures.length, 0);
  }
});

for (const reason of [...fatalReasons, "token-ceiling", "cost-ceiling", "attempt-cap", "operator-stop"]) {
  test(`persisted ${reason} returns unchanged with zero calls or writes`, async () => {
    const store = new f.runner.MemoryRunStore();
    const ledger = fatalLedger(fatalReasons.includes(reason) ? reason : "implementation-defect");
    if (!fatalReasons.includes(reason)) { ledger.attempts = []; ledger.runs = []; Object.assign(ledger.checkpoint, { stop_reason: reason, attempt_count: 0, completed_run_ids: [] }); }
    ledger.attempts.forEach((attempt) => store.appendAttempt(attempt)); ledger.runs.forEach((run) => store.appendRun(run)); store.writeCheckpoint("calibration", ledger.checkpoint);
    const before = f.ledger(store); const writes = watchWrites(store); let calls = 0;
    const options = f.execution(async ({ prompt }) => { calls += 1; return f.response(prompt); }, store);
    const result = await f.runner.runApprovedCalibration(options);
    assert.equal(calls, 0); assert.equal(writes(), 0);
    assert.deepEqual(f.ledger(store), before);
    assert.deepEqual(result.checkpoint, before.checkpoint);
    assert.equal(result.report.status, "stopped"); assert.equal(result.report.stop_reason, reason);
  });
}

test("first implementation defect stops one call; same preflight re-entry does nothing", async () => {
  let calls = 0;
  const options = f.execution(async ({ prompt }) => { calls += 1; if (calls === 1) throw new Error("injected implementation defect"); return f.response(prompt); });
  const first = await f.runner.runApprovedCalibration(options);
  assert.equal(first.checkpoint.stop_reason, "implementation-defect"); assert.equal(calls, 1);
  const retained = f.ledger(options.store); const writes = watchWrites(options.store);
  const second = await f.runner.runApprovedCalibration(options);
  assert.equal(calls, 1); assert.equal(writes(), 0); assert.deepEqual(f.ledger(options.store), retained);
  assert.deepEqual(second.checkpoint, first.checkpoint); assert.deepEqual(second.report, first.report);
});

test("completed resume is idempotent including checkpoint timestamp and writes", async () => {
  let calls = 0;
  const options = f.execution(async ({ prompt }) => { calls += 1; return f.response(prompt); });
  const first = await f.runner.runApprovedCalibration(options);
  assert.equal(first.checkpoint.status, "complete"); assert.equal(calls, 24);
  const writes = watchWrites(options.store);
  options.clock = () => { throw new Error("terminal re-entry must not need a clock tick"); };
  const second = await f.runner.runApprovedCalibration(options);
  assert.deepEqual(second.checkpoint, first.checkpoint); assert.equal(calls, 24); assert.equal(writes(), 0);
});

for (const reason of ["authentication_error", "billing_error", "model_unavailable", "token-ceiling", "cost-ceiling"]) {
  test(`injected ${reason} stops once and stays terminal`, async () => {
    let calls = 0;
    const options = f.execution(async ({ prompt }) => {
      calls += 1;
      if (fatalReasons.includes(reason)) throw new f.errors.ProviderResponseError("synthetic rejection", { category: reason });
      const costTokens = Math.ceil(f.cost.calibration.cost_ceiling_usd * 1000000 / f.models.targets[0].pricing.usd_per_million_tokens.output) + 1;
      assert.ok(costTokens < f.cost.calibration.total_tokens_ceiling);
      return f.response(prompt, reason === "token-ceiling"
        ? { input_tokens: Math.ceil(f.cost.calibration.total_tokens_ceiling / 3), output_tokens: 0, total_tokens: Math.ceil(f.cost.calibration.total_tokens_ceiling / 3) }
        : { input_tokens: 0, output_tokens: costTokens, total_tokens: costTokens });
    });
    const first = await f.runner.runApprovedCalibration(options);
    assert.equal(first.checkpoint.stop_reason, reason); assert.equal(calls, reason === "token-ceiling" ? 3 : 1);
    const writes = watchWrites(options.store);
    const second = await f.runner.runApprovedCalibration(options);
    assert.deepEqual(second.checkpoint, first.checkpoint); assert.equal(calls, reason === "token-ceiling" ? 3 : 1); assert.equal(writes(), 0);
  });
}

for (const reason of [...fatalReasons, "nonfatal"]) {
  for (const missingRun of [true, false]) {
    test(`runner recovers ${reason} crash, missing run=${missingRun}`, async () => {
      let calls = 0;
      const options = f.execution(async ({ prompt }) => { calls += 1; return f.response(prompt); });
      const ledger = fatalLedger(reason === "nonfatal" ? "implementation-defect" : reason);
      if (reason === "nonfatal") {
        Object.assign(ledger.attempts[0], { status: "response", response: f.response(f.prompts[0]), error: null });
        ledger.attempts[0].accounting = accounting(ledger.attempts[0]);
        ledger.runs[0] = f.verifier.deriveCanonicalRun({ plan: f.plan, prompt: f.prompts[0], task: f.tasks.find((task) => task.id === f.prompts[0].task_id), attempts: ledger.attempts, runnerRevision: revision });
      }
      const checkpoint = predecessor(ledger);
      ledger.attempts.forEach((attempt) => options.store.appendAttempt(attempt));
      if (!missingRun) ledger.runs.forEach((run) => options.store.appendRun(run));
      options.store.writeCheckpoint("calibration", checkpoint);
      options.clock = () => ledger.attempts.at(-1).ended_at;
      const result = await f.runner.runApprovedCalibration(options);
      assert.equal(result.checkpoint.status, reason === "nonfatal" ? "complete" : "stopped");
      assert.equal(result.checkpoint.stop_reason, reason === "nonfatal" ? null : reason);
      assert.equal(calls, reason === "nonfatal" ? 23 : 0);
      assert.deepEqual(f.verifier.verifyCalibrationEvidence(f.ledger(options.store)).failures, []);
      const writes = watchWrites(options.store);
      await f.runner.runApprovedCalibration(options);
      assert.equal(writes(), 0); assert.equal(calls, reason === "nonfatal" ? 23 : 0);
    });
  }
}

test("unqualified retained transport failure recovers unknown terminal stop without retry", async () => {
  let calls = 0;
  const options = f.execution(async ({ prompt }) => { calls += 1; return f.response(prompt); });
  const ledger = fatalLedger("implementation-defect");
  Object.assign(ledger.attempts[0], { status: "transport-error", error: { name: "ProviderTransportError", message: "synthetic disconnect", category: "transport_error", retryable: true, usable_response: false } });
  ledger.attempts[0].accounting = accounting(ledger.attempts[0]);
  options.store.appendAttempt(ledger.attempts[0]);
  options.store.writeCheckpoint("calibration", predecessor(ledger));
  options.clock = () => "2026-11-09T00:00:01.000Z";
  const result = await f.runner.runApprovedCalibration(options);
  assert.equal(result.checkpoint.status, "stopped"); assert.equal(calls, 0);
  assert.equal(result.checkpoint.stop_reason, "accounting-unknown");
  assert.equal(options.store.listAttempts().length, 1);
  assert.deepEqual(f.verifier.verifyCalibrationEvidence(f.ledger(options.store)).failures, []);
});

test("fatal checkpoint tampering rejects before runner calls or writes", async () => {
  for (const drift of [{ status: "open", stop_reason: null }, { status: "stopped", stop_reason: "billing_error" }]) {
    const store = new f.runner.MemoryRunStore(); const ledger = fatalLedger("implementation-defect");
    ledger.attempts.forEach((attempt) => store.appendAttempt(attempt)); ledger.runs.forEach((run) => store.appendRun(run)); store.writeCheckpoint("calibration", { ...ledger.checkpoint, ...drift });
    let calls = 0; const writes = watchWrites(store); const retained = f.ledger(store);
    await assert.rejects(f.runner.runApprovedCalibration(f.execution(async () => { calls += 1; }, store)), /fatal evidence/);
    assert.equal(calls, 0); assert.equal(writes(), 0); assert.deepEqual(f.ledger(store), retained);
  }
});
