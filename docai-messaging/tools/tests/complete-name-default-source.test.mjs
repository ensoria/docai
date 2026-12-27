import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { validateCompleteSourceFixture } from "../lib/complete-source-fixture-validator.mjs";

const source = { id: "a", sourceKind: "asyncapi-3.1",
  sourceDocument: "source/注文.json", sourceLocation: "/operations/受信" };
const short = "op-br3pw6nk5gi5uwzrmp4ibtyb7y";
const expanded = "op-br3pw6nk5gi5uwzrmp4ibtyb72lzutdvvfi4bzk6i3u3ofnkgpaq";

function validate(t, evaluator, cases, assertions) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "messaging-source-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "recipe.json"), JSON.stringify({
    mode: "source-scenario", evaluator,
    scenario: { docaiMessagingVersion: "0.17.1", cases }, assertions
  }));
  return validateCompleteSourceFixture(root, { path: "recipe.json" });
}

function nameCase(members, assignments, extra = {}) {
  return { caseId: "names", scope: "operations", members, ...extra,
    projected: { outcome: "resolved", reason: null, assignments } };
}

function assignment(name, method, id = "a") {
  return { id, name, method };
}

test("stable names use UTF-8 byte lengths and expand a real prefix collision", t => {
  const entry = nameCase([source, { id: "b", sourceId: short }],
    [assignment(expanded, "expanded"), assignment(short, "source-id", "b")]);
  const result = validate(t, "stable-names", [entry], [
    { pointer: "/stableNameExpectations/0/assignments/0/name", equals: expanded }
  ]);
  assert.deepEqual(result.diagnostics, []);
});

test("source order cannot settle a remaining collision and a false result gets one diagnostic", t => {
  const members = [source, { id: "b", override: short }, { id: "c", sourceId: expanded }];
  const entry = nameCase(members, []);
  const assertions = [{ pointer: "/stableNameExpectations/0/reason", equals: "remaining-name-collision" }];
  const first = validate(t, "stable-names", [entry], assertions);
  const second = validate(t, "stable-names", [{ ...entry, members: [...members].reverse() }], assertions);
  assert.deepEqual(first.diagnostics.map(item => item.ruleId), ["DM-NAME-001"]);
  assert.deepEqual(first.facts, second.facts);
});

test("channel parameters retain required addressing and use the default on SEND only when needed", t => {
  const entry = { caseId: "parameter", sourceSpecification: "AsyncAPI 3.1.0", kind: "channel-parameter",
    name: "region", template: "orders/{region}", direction: "SEND", default: "east", enum: ["east", "west"],
    projected: { outcome: "default", reason: null, placement: "Channel Parameters",
      defaultValue: "east", resolvedTemplate: "orders/east", required: true, sendDefault: true } };
  const result = validate(t, "parameter-defaults", [entry], [
    { pointer: "/parameterDefaultExpectations/0/resolvedTemplate", equals: "orders/east" },
    { pointer: "/parameterDefaultExpectations/0/sendDefault", equals: true }
  ]);
  assert.deepEqual(result.diagnostics, []);
});

test("RECEIVE schema default preserves optional Presence or localizes runtime incompatibility", t => {
  const entry = { caseId: "receive", sourceSpecification: "AsyncAPI 3.0.0",
    direction: "RECEIVE", requiredness: "optional", valueSource: "\"east\"",
    runtimePreservesDefault: false, projected: { coverage: "requires-source", fragment: null,
      requiredBehavior: "localized-unsupported", requiredness: "optional" } };
  const result = validate(t, "schema-defaults", [entry], [
    { pointer: "/schemaDefaultExpectations/0/requiredness", equals: "optional" },
    { pointer: "/schemaDefaultExpectations/0/requiredBehavior", equals: "localized-unsupported" }
  ]);
  assert.deepEqual(result.diagnostics, []);
});

test("malformed projected name records are setup failures", t => {
  const entry = nameCase([source], [null]);
  assert.throws(() => validate(t, "stable-names", [entry], [
    { pointer: "/stableNameExpectations/0/outcome", equals: "resolved" }
  ]), /projected assignment/);
});

test("malformed projected default types are setup failures", t => {
  const entry = { caseId: "parameter", sourceSpecification: "AsyncAPI 3.1.0", kind: "channel-parameter",
    name: "region", template: "orders/{region}", direction: "SEND", default: "east",
    projected: { outcome: "default", reason: null, placement: "Channel Parameters",
      defaultValue: "east", resolvedTemplate: "orders/east", required: "yes", sendDefault: true } };
  assert.throws(() => validate(t, "parameter-defaults", [entry], [
    { pointer: "/parameterDefaultExpectations/0/required", equals: true }
  ]), /projected parameter/);
});

test("known SEND conditions stay attached to effective defaults", t => {
  const entry = { caseId: "conditional", sourceSpecification: "AsyncAPI 3.1.0",
    direction: "SEND", requiredness: "conditional", condition: "Required when mode is fixed.",
    valueSource: "false", runtimePreservesDefault: true,
    projected: { coverage: "complete", fragment: "`default=false`",
      requiredBehavior: "send-effective-value-when-omitted", requiredness: "conditional",
      condition: "Required when mode is fixed." } };
  const result = validate(t, "schema-defaults", [entry], [
    { pointer: "/schemaDefaultExpectations/0/condition", equals: "Required when mode is fixed." }
  ]);
  assert.deepEqual(result.diagnostics, []);
  assert.throws(() => validate(t, "schema-defaults", [{
    ...entry, direction: "RECEIVE", condition: undefined
  }], [{ pointer: "", equals: {} }]), /requiredness/);
});

test("an invalid supplied alternate cannot prove a generation failure from source", t => {
  const entry = { caseId: "parameter", sourceSpecification: "AsyncAPI 3.1.0", kind: "channel-parameter",
    name: "region", template: "orders/{region}", direction: "SEND", default: "east", enum: ["east"], alternate: "west",
    projected: { outcome: "generation-failure", reason: "invalid-default", placement: "Channel Parameters",
      defaultValue: null, resolvedTemplate: null, required: true, sendDefault: false } };
  assert.throws(() => validate(t, "parameter-defaults", [entry], [{ pointer: "", equals: {} }]), /alternate/);
});

test("unpaired surrogates in a parameter default cannot become emitted address text", t => {
  const entry = { caseId: "parameter", sourceSpecification: "AsyncAPI 3.1.0", kind: "channel-parameter",
    name: "region", template: "orders/{region}", direction: "SEND", default: "\ud800",
    projected: { outcome: "generation-failure", reason: "invalid-default", placement: "Channel Parameters",
      defaultValue: null, resolvedTemplate: null, required: true, sendDefault: false } };
  const result = validate(t, "parameter-defaults", [entry], [
    { pointer: "/parameterDefaultExpectations/0/outcome", equals: "generation-failure" }
  ]);
  assert.deepEqual(result.diagnostics, []);
});
