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

const workflowInputPath = path.join(candidate, "evaluations", "workflow-tasks.json");

test("workflow measurements retain required closure and charge every fallback retrieval unit", () => {
  const result = invoke("--validate", workflowInputPath);
  assert.equal(result.status, 0, result.stderr);
  const evidence = read(path.join(candidate, "evaluations", "workflow-retrieval-runs.json"));
  const tasks = new Map(evidence.tasks.map(task => [task.id, task]));
  for (const profile of ["full", "compact"]) {
    const required = tasks.get("alpha-required-selective").runs[profile];
    assert.deepEqual(required.trace.selectedOperations, ["a-operation", "m-operation"]);
    assert.deepEqual(required.trace.requiredContextPaths, ["workflows/alpha-delivery.md"]);
    assert.deepEqual(required.trace.loadedWorkflowPaths, ["workflows/alpha-delivery.md"]);
    assert.deepEqual(required.trace.loadedSupplementalContextPaths, []);
    assert.deepEqual(required.trace.workflowLookups, []);
    assert.equal(required.trace.operationLookups.length, 2);
    assert.deepEqual(required.trace.operationLookups[1].falsePositiveIndexPaths, ["indexes/operations-broad.md"]);
    assert.deepEqual(required.trace.falsePositiveIndexShards.Operations, []);
    assert.equal(required.trace.conventionSelection.wholeFile, false);
    const initial = required.loadedDocuments.find(document => document.unit === "selected-sections");
    const convention = fs.readFileSync(path.join(candidate, profile, "CONVENTIONS.md"));
    const exact = Buffer.concat(initial.ranges.map(([start, end]) => convention.subarray(start, end)));
    assert.equal(initial.bytes, exact.length);
    assert.match(exact.toString("utf8"), /^> docai-messaging:/u);
    assert.match(exact.toString("utf8"), /> docai-identity:/u);
    assert.doesNotMatch(exact.toString("utf8"), /## Environments/u);
    const fallback = tasks.get("alpha-supplemental-selective").runs[profile];
    assert.deepEqual(fallback.trace.conventionSelection.workflowFallbacks, ["workflows/alpha-observability.md"]);
    assert.equal(fallback.trace.conventionSelection.wholeFile, true);
    const conventionLoads = fallback.loadedDocuments.filter(document => document.path === `${profile}/CONVENTIONS.md`);
    assert.deepEqual(conventionLoads.map(document => document.unit), ["selected-sections", "whole-fallback"]);
    assert.equal(conventionLoads[0].sha256, initial.sha256);
    assert.equal(conventionLoads[1].bytes, convention.length);
    assert.ok(fallback.loadedDocuments.indexOf(conventionLoads[1]) <
      fallback.loadedDocuments.findIndex(document => document.path.endsWith("alpha-observability.md")));
    const direct = tasks.get("alpha-direct-workflow").runs[profile];
    assert.equal(direct.trace.conventionSelection.wholeFileReason, "direct-workflow");
    assert.deepEqual(direct.trace.workflowLookups.map(lookup => lookup.selector), [{ name: "Alpha delivery" }]);
    assert.equal(direct.loadedDocuments.filter(document => document.path === `${profile}/CONVENTIONS.md`).length, 1);
    const reference = tasks.get("middle-reference").runs[profile];
    assert.deepEqual(reference.trace.falsePositiveIndexShards.Operations, ["indexes/operations-broad.md"]);
    assert.deepEqual(reference.trace.loadedSupplementalContextPaths, ["references/middle-operations.md"]);
    assert.equal(reference.trace.conventionSelection.wholeFile, false);
  }
  for (const [group, selective, whole] of [
    ["required-workflow", "alpha-required-selective", "alpha-required-whole"],
    ["supplemental-workflow", "alpha-supplemental-selective", "alpha-supplemental-whole"]
  ]) {
    const first = tasks.get(selective), second = tasks.get(whole);
    assert.deepEqual(first.runs.baseline, second.runs.baseline);
    for (const run of ["full", "compact", "baseline"]) assert.equal(evidence.conventionControls[group][run],
      first.runs[run].totalTaskInputTokens - second.runs[run].totalTaskInputTokens);
  }
  assert.ok(evidence.conventionControls["required-workflow"].full < 0);
  assert.ok(evidence.conventionControls["supplemental-workflow"].full > 0);
  const baseline = tasks.get("alpha-supplemental-selective").runs.baseline;
  const source = JSON.parse(baseline.loadedDocuments[0].normalizedText);
  assert.deepEqual(Object.keys(source.operations), ["a-operation", "m-operation"]);
  assert.deepEqual(Object.keys(source.workflows), ["alpha-delivery", "alpha-observability"]);
  assert.ok(source.operationDefaults);
  assert.deepEqual(source.conventionDependencies.operations, { "a-operation": [], "m-operation": [] });
  assert.deepEqual(source.conventionDependencies.workflows, { "alpha-delivery": [], "alpha-observability": [] });
  const referenceSource = tasks.get("middle-reference").runs.baseline.loadedDocuments[1].normalizedText;
  assert.ok(referenceSource.startsWith("\uFEFF"));
  assert.ok(referenceSource.includes("\r\n"));
});

test("workflow controls reject task mismatch, ineligible supplemental selection and omitted fallback bytes", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "docai-workflow-evidence-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const entry of ["full", "compact", "source", "evaluations"]) {
    fs.cpSync(path.join(candidate, entry), path.join(directory, entry), { recursive: true });
  }
  const input = path.join(directory, "evaluations", "workflow-tasks.json");
  const evidence = path.join(directory, "evaluations", "workflow-retrieval-runs.json");
  const originalInput = read(input);
  const mismatched = structuredClone(originalInput);
  mismatched.tasks[1].taskPrompt += " Different contract.";
  fs.writeFileSync(input, JSON.stringify(mismatched));
  let result = invoke("--validate-input", input);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /compare the same task/);
  const unauthorized = structuredClone(originalInput);
  unauthorized.tasks.at(-1).selectedSupplemental = ["workflows/alpha-observability.md"];
  fs.writeFileSync(input, JSON.stringify(unauthorized));
  result = invoke("--validate", input);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /supplemental path is not independently eligible/);
  fs.copyFileSync(workflowInputPath, input);
  const altered = read(evidence);
  const run = altered.tasks.find(task => task.id === "alpha-supplemental-selective").runs.full;
  run.loadedDocuments = run.loadedDocuments.filter(document => document.unit !== "whole-fallback");
  fs.writeFileSync(evidence, JSON.stringify(altered));
  result = invoke("--validate", input);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /recorded documents are stale/);
});

const routingInputPath = path.join(candidate, "evaluations", "routing-tasks.json");

test("routing controls measure all catalog forms and false-positive paths with whole-set validation", () => {
  const result = invoke("--validate", routingInputPath);
  assert.equal(result.status, 0, result.stderr);
  const evidence = read(path.join(candidate, "evaluations", "routing-retrieval-runs.json"));
  const tasks = new Map(evidence.tasks.map(task => [task.id, task]));
  assert.equal(tasks.size, 15);
  for (const profile of ["full", "compact"]) {
    const traces = evidence.tasks.map(task => task.runs[profile].trace);
    for (const kind of ["Sources", "Operations", "Workflows", "Unprojected Operations"]) {
      assert.ok(traces.some(trace => trace.catalogForms[kind] === "direct"), kind);
      assert.ok(traces.some(trace => trace.catalogForms[kind] === "sharded"), kind);
      assert.ok(traces.some(trace => trace.falsePositiveIndexShards[kind].length > 0), kind);
    }
    const sourceFalse = tasks.get("unprojected-direct").runs[profile].trace;
    assert.deepEqual(sourceFalse.falsePositiveIndexShards.Sources, ["indexes/sources-contexts-behavior.md"]);
    assert.deepEqual(sourceFalse.sourceProvenance.loadedPaths,
      ["indexes/sources-asyncapi.md", "indexes/sources-contexts-behavior.md"]);
    assert.deepEqual(tasks.get("operation-load-all").runs[profile].trace.falsePositiveIndexShards.Operations,
      ["indexes/operations-middle.md"]);
    const workflowFalse = tasks.get("workflow-false-positive").runs[profile].trace;
    assert.deepEqual(workflowFalse.falsePositiveIndexShards.Workflows, ["indexes/workflows-outer.md"]);
    assert.deepEqual(tasks.get("workflow-existing-false-positive-load-all").runs[profile].trace.falsePositiveIndexShards.Workflows,
      workflowFalse.falsePositiveIndexShards.Workflows);
    const unprojected = tasks.get("unprojected-false-positive").runs[profile].trace;
    assert.deepEqual(unprojected.falsePositiveIndexShards["Unprojected Operations"], ["indexes/unprojected-context.md"]);
    assert.equal(unprojected.selectedUnprojectedKeys.length, 1);
    assert.equal(unprojected.candidateUnprojectedKeys.length, 2);
    const allUnprojected = tasks.get("unprojected-overlap-load-all").runs[profile].trace;
    assert.equal(allUnprojected.loadAllFallback, true);
    assert.equal(allUnprojected.loadedIndexShards["Unprojected Operations"].length, 3);
    assert.equal(allUnprojected.candidateUnprojectedKeys.length, 3);
    assert.deepEqual(allUnprojected.selectedUnprojectedKeys, unprojected.selectedUnprojectedKeys);
    const allWorkflows = tasks.get("workflow-overlap-load-all").runs[profile].trace;
    assert.equal(allWorkflows.loadAllFallback, true);
    assert.deepEqual(allWorkflows.loadedIndexShards.Workflows, ["indexes/workflows-inner.md", "indexes/workflows-outer.md"]);
    assert.equal(allWorkflows.workflowLookups[0].candidateWorkflowNames.length, 5);
    assert.equal(allWorkflows.workflowLookups[0].selector, null);
  }
  for (const pair of [["operation-direct", "operation-sharded"], ["workflow-direct", "workflow-sharded"],
    ["unprojected-direct", "unprojected-sharded"]]) {
    const [first, second] = pair.map(id => tasks.get(id));
    assert.deepEqual(first.runs.baseline, second.runs.baseline);
    for (const profile of ["full", "compact"]) {
      assert.equal(first.runs[profile].trace.identity.projectionDigest, second.runs[profile].trace.identity.projectionDigest);
      assert.notEqual(first.runs[profile].trace.identity.setDigest, second.runs[profile].trace.identity.setDigest);
    }
  }
  const fallback = tasks.get("full-profile-fallback").runs;
  assert.equal(fallback.full.trace.fullProfileFallback, false);
  assert.equal(fallback.compact.trace.fullProfileFallback, true);
  assert.equal(fallback.compact.trace.profileFallbackDecision.selectedRoot, "full");
  assert.equal(fallback.compact.trace.entryProfileIdentity.projectionDigest, fallback.full.trace.identity.projectionDigest);
  assert.equal(fallback.compact.loadedDocuments[0].path, "compact/INDEX.md");
  assert.deepEqual(fallback.compact.loadedDocuments.slice(1), fallback.full.loadedDocuments);
  assert.ok(fallback.compact.totalTaskInputTokens > fallback.full.totalTaskInputTokens);
});

test("routing controls reject different task contracts and stale fallback context", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "docai-routing-evidence-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const entry of ["full", "compact", "source", "focused", "evaluations", "cases.json"]) {
    fs.cpSync(path.join(candidate, entry), path.join(directory, entry), { recursive: true });
  }
  const input = path.join(directory, "evaluations", "routing-tasks.json");
  const evidence = path.join(directory, "evaluations", "routing-retrieval-runs.json");
  const mismatched = read(input);
  mismatched.tasks[1].taskPrompt += " Different operation.";
  fs.writeFileSync(input, JSON.stringify(mismatched));
  let result = invoke("--validate-input", input);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /compare the same task/);
  fs.copyFileSync(routingInputPath, input);
  const altered = read(evidence);
  altered.tasks.find(task => task.id === "full-profile-fallback").runs.compact.loadedDocuments.shift();
  fs.writeFileSync(evidence, JSON.stringify(altered));
  result = invoke("--validate", input);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /recorded documents are stale/);
});

test("integrated evidence verifies constituent records and rejects stale evidence", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "docai-integrated-evidence-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const entry of ["full", "compact", "source", "focused", "evaluations", "cases.json", "TOKEN-EVIDENCE.md"]) {
    fs.cpSync(path.join(candidate, entry), path.join(directory, entry), { recursive: true });
  }
  const input = path.join(directory, "evaluations", "tasks.json");
  const summaryPath = path.join(directory, "evaluations", "evidence-summary.json");
  const run = () => spawnSync("python3", [builder, "--integrate", "--validate", input], { encoding: "utf8" });
  let result = run();
  assert.equal(result.status, 0, result.stderr);
  const summary = read(summaryPath);
  assert.equal(summary.tasks.length, 25);
  assert.equal(summary.sourceShardTasks.length, 2);
  summary.facts.cacheOrBilledTokenSavings = true;
  fs.writeFileSync(summaryPath, JSON.stringify(summary));
  result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /recorded evidence is stale: evidence-summary.json/);
  fs.copyFileSync(path.join(candidate, "evaluations", "evidence-summary.json"), summaryPath);
  const routingPath = path.join(directory, "evaluations", "routing-retrieval-runs.json");
  const routing = read(routingPath);
  routing.tasks[0].runs.full.measurement.toolResultContextTokens = 0;
  fs.writeFileSync(routingPath, JSON.stringify(routing));
  result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /token evidence:/);
});

test("a measurement input cannot relabel another version's projection", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "docai-versioned-evidence-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const entry of ["source", "full", "compact", "evaluations"]) {
    fs.cpSync(path.join(candidate, entry), path.join(directory, entry), { recursive: true });
  }
  const input = path.join(directory, "evaluations", "tasks.json");
  fs.writeFileSync(input, JSON.stringify({ ...read(input), docaiMessaging: "1.0.0" }));
  const result = invoke("--validate", input);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /measurement version differs from projection/);
});
