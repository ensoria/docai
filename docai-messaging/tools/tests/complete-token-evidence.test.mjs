import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const candidate = fileURLToPath(new URL("../../fixtures/complete-candidates/v0.17.1/", import.meta.url));
const builder = fileURLToPath(new URL("../build-token-evidence.py", import.meta.url));
const inputPath = path.join(candidate, "evaluations", "tasks.json");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const invoke = (mode, file) => spawnSync("python3", [builder, mode, file], { encoding: "utf8" });
function inputControl(t, mutate) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "docai-token-input-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const input = read(inputPath);
  mutate(input);
  const file = path.join(directory, "tasks.json");
  fs.writeFileSync(file, JSON.stringify(input));
  return invoke("--validate-input", file);
}

test("complete token pilot validates the exact recorded envelopes and discloses all regressions", () => {
  const result = invoke("--validate", inputPath);
  assert.equal(result.status, 0, result.stderr);
  const input = read(inputPath);
  const evidence = read(path.join(candidate, "evaluations", "retrieval-runs.json"));
  assert.deepEqual(evidence.tokenizer, input.tokenizer);
  assert.equal(evidence.cacheOrBilledTokenSavings, false);
  assert.deepEqual(evidence.tasks.map(task => task.taskClass),
    ["SEND construction", "RECEIVE handling", "reply handling", "failure recovery"]);
  for (const task of evidence.tasks) {
    for (const run of Object.values(task.runs)) {
      const { measurement, totalTaskInputTokens } = run;
      for (const key of ["sharedContextTokens", "formatSpecificInstructionTokens", "toolResultContextTokens", "documentTokens"]) {
        assert.ok(measurement[key] > 0, `${task.id} ${key}`);
      }
      assert.equal(totalTaskInputTokens, measurement.componentTokenSum + measurement.boundaryTokenDelta);
    }
    for (const profile of ["full", "compact"]) {
      const { trace, loadedDocuments } = task.runs[profile];
      assert.equal(trace.selectedOperation, task.expectedOperation);
      assert.deepEqual(trace.loadedIndexShards.Operations, ["indexes/operations-broad.md"]);
      assert.equal(trace.conventionSelection.wholeFile, true);
      assert.ok(loadedDocuments.some(item => item.path === `${profile}/channels/orders.md`));
    }
    const normalized = JSON.parse(task.runs.baseline.loadedDocuments[0].normalizedText);
    assert.deepEqual(Object.keys(normalized.operations), [task.expectedOperation]);
    assert.equal(Object.hasOwn(normalized, "components"), false);
    assert.equal(Object.hasOwn(normalized, "channels"), false);
    const operation = normalized.operations[task.expectedOperation];
    assert.ok(operation.channel.address);
    assert.ok(operation.messages.every(message => message.payload && message.headers));
    if (task.expectedOperation === "sendCreateOrder") {
      assert.equal(operation.reply.channel.address, "orders.replies");
      assert.equal(operation.reply.messages[0].name, "OrderAccepted");
    }
    const behavior = JSON.parse(task.runs.baseline.loadedDocuments[1].normalizedText);
    assert.deepEqual(Object.keys(behavior.operationBehavior), [task.expectedOperation]);
    assert.deepEqual(Object.keys(behavior.operationFailures), [task.expectedOperation]);
  }
  for (const run of ["full", "compact", "baseline"]) {
    const totals = evidence.tasks.map(task => task.runs[run].totalTaskInputTokens).sort((a, b) => a - b);
    assert.deepEqual(evidence.aggregates[run], {
      p50: totals[Math.ceil(totals.length * .5) - 1],
      p95: totals[Math.ceil(totals.length * .95) - 1],
      maximum: totals.at(-1)
    });
  }
  for (const mode of ["fullVsBaseline", "compactVsBaseline"]) {
    assert.deepEqual(evidence.comparisons[mode].regressedTasks, evidence.tasks.map(task => task.id));
    assert.equal(evidence.comparisons[mode].allMeasuredTotalsLower, false);
  }
});

test("reader accounting accepts independently identified preinstalled readers only with a symmetric boundary", t => {
  const result = inputControl(t, input => {
    for (const run of ["full", "compact", "baseline"]) input.readerAccounting[run] = {
      mode: "preinstalled", implementation: { id: `${run}-reader`, version: "1.0.0" }
    };
  });
  assert.equal(result.status, 0, result.stderr);
});

for (const [label, mutate, pattern] of [
  ["DocAI-only exclusion", input => {
    for (const run of ["full", "compact"]) input.readerAccounting[run] = {
      mode: "preinstalled", implementation: { id: "docai-reader", version: "1.0.0" }
    };
  }, /symmetric/],
  ["baseline-only exclusion", input => {
    input.readerAccounting.baseline = { mode: "preinstalled", implementation: { id: "baseline-reader", version: "1.0.0" } };
  }, /symmetric/],
  ["missing reader version", input => {
    input.readerAccounting.full = { mode: "preinstalled", implementation: { id: "docai-reader" } };
  }, /identity and version/],
  ["missing baseline instructions", input => { delete input.formatSpecificInstructions.baseline; }, /format-specific instructions/],
  ["hidden instruction overhead", input => {
    for (const run of ["full", "compact", "baseline"]) input.readerAccounting[run] = {
      mode: "preinstalled", implementation: { id: `${run}-reader`, version: "1.0.0" }
    };
    input.formatSpecificInstructions.full = "";
  }, /format-specific instructions/],
]) test(`reader accounting rejects ${label}`, t => {
  const result = inputControl(t, mutate);
  assert.equal(result.status, 1);
  assert.match(result.stderr, pattern);
});

test("offline evidence verification rejects stale and unaccounted run context", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "docai-token-evidence-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const entry of ["full", "compact", "source", "evaluations"]) {
    fs.cpSync(path.join(candidate, entry), path.join(directory, entry), { recursive: true });
  }
  const tasks = path.join(directory, "evaluations", "tasks.json");
  const evidence = path.join(directory, "evaluations", "retrieval-runs.json");
  const original = read(evidence);
  for (const [mutate, pattern] of [
    [value => { value.tasks[0].runs.full.trace.loadedDocumentPaths.pop(); }, /retrieval trace is stale/],
    [value => { value.tasks[0].runs.baseline.measurement.toolResultContextTokens = 0; }, /token arithmetic/],
    [value => { value.tasks[0].runs.compact.totalTaskInputTokens += 1; }, /token arithmetic/],
    [value => { value.tasks[0].runs.full.measurement.envelopeSha256 = "wrong"; }, /envelope is stale/]
  ]) {
    const altered = structuredClone(original);
    mutate(altered);
    fs.writeFileSync(evidence, JSON.stringify(altered));
    const result = invoke("--validate", tasks);
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
  }
});
