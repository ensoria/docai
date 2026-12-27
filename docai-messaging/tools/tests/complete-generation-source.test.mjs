import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { validateCompleteSourceFixture } from "../lib/complete-source-fixture-validator.mjs";

function verify(t, evaluator, factKey, input, actual, projected = actual) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-generation-source-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "scenario.json"), JSON.stringify({
    mode: "source-scenario", evaluator,
    scenario: { docaiMessagingVersion: "0.17.1", cases: [{ caseId: "test-case", ...input, projected }] },
    assertions: [{ pointer: `/${factKey}/0`, equals: { caseId: "test-case", ...actual } }]
  }));
  return validateCompleteSourceFixture(root, { path: "scenario.json" });
}

const precedence = { "message-contract": [["asyncapi", "annotations"], ["defaults"]] };
const orderedInput = {
  factDomain: "message-contract", precedence,
  inputs: [
    { sourceId: "b", inputClass: "annotations", valueSource: '{"n":9007199254740993.0,"k":null}' },
    { sourceId: "c", inputClass: "defaults", valueSource: "{}" },
    { sourceId: "a", inputClass: "asyncapi", valueSource: '{"k":null,"n":9007199254740993}' }
  ]
};

test("equal highest-tier facts use exact JSON equality and stable provenance", t => {
  const expected = { outcome: "resolved", reason: null, sourceIds: ["a", "b"], valueSource: '{"k":null,"n":9007199254740993}' };
  const check = input => verify(t, "input-precedence", "inputPrecedenceExpectations", input, expected);
  assert.deepEqual(check(orderedInput).diagnostics, []);
  assert.deepEqual(check({ ...orderedInput, inputs: [...orderedInput.inputs].reverse() }).facts, check(orderedInput).facts);
});

test("adjacent exact integers at equal authority fail generation", t => {
  const input = { ...orderedInput, inputs: orderedInput.inputs.map(item =>
    item.sourceId === "a" ? { ...item, valueSource: '{"k":null,"n":9007199254740992}' } : item) };
  const expected = { outcome: "generation-failure", reason: "authoritative-conflict", sourceIds: ["a", "b"], valueSource: null };
  const result = verify(t, "input-precedence", "inputPrecedenceExpectations", input, expected,
    { ...expected, outcome: "unknown" });
  assert.deepEqual(result.diagnostics.map(issue => issue.ruleId), ["DM-INC-001"]);
});

const completeSibling = { mediaType: "application/vnd.sibling+json", nullable: "no", adapter: "supported",
  sourceLocation: "source.json#/sibling", variants: [{ label: "finished", fields: ["status"] }] };
const unknownRepresentation = { mediaType: "application/json", nullable: "unknown", adapter: "supported",
  sourceLocation: "source.json#/target", variants: [{ label: 'kind = "created"', fields: ["kind", "id"] },
    { label: 'kind = "rejected"', fields: ["kind", null] }] };
const payloadInput = { direction: "SEND", messageName: "events", payloadState: "yes",
  wireInput: "source.json#/payload", representations: [unknownRepresentation, completeSibling] };
const localized = { form: "representations", coverage: "complete", knowledge: "requires-input", markers: ["**payload_required**: yes"],
  representations: [
    { mediaType: "application/json", form: "field-collection-unknown", markers: [
      "**media_type**: application/json", "**payload_nullable**: unknown",
      "**unknown**: payload nullability requires source.json#/target",
      "unknown", "**unknown**: payload field collection requires source.json#/target"
    ], variants: [] },
    { mediaType: completeSibling.mediaType, form: "expanded", markers: [
      "**media_type**: application/vnd.sibling+json", "**payload_nullable**: no"
    ], variants: completeSibling.variants }
  ] };

test("one missing polymorphic field replaces the affected collection and preserves the sibling", t => {
  const result = verify(t, "polymorphic-fallback", "polymorphicFallbackExpectations", payloadInput, localized);
  assert.deepEqual(result.diagnostics, []);
});

test("a missing media identity replaces the entire representation set", t => {
  const input = { ...payloadInput, representations: [{ ...unknownRepresentation, mediaType: null }, completeSibling] };
  const expected = { form: "representation-set-unknown", coverage: "complete", knowledge: "requires-input",
    markers: ["**payload_required**: yes", "unknown", "**unknown**: payload representation set requires source.json#/payload"],
    representations: [] };
  const result = verify(t, "polymorphic-fallback", "polymorphicFallbackExpectations", input, expected, localized);
  assert.deepEqual(result.diagnostics.map(issue => issue.ruleId), ["DM-INC-005"]);
});

const purpose = { publishable: true, sentence: "Coordinate the synthetic order." };
const successfulOutcome = { publishable: true, sentence: "The synthetic order is confirmed." };
const success = { outcome: "introduction-ready", reason: null, fact: null,
  introduction: "Coordinate the synthetic order. The synthetic order is confirmed." };

test("a Workflow introduction requires both authorized source facts", t => {
  assert.deepEqual(verify(t, "workflow-introduction", "workflowIntroductionExpectations",
    { purpose, successfulOutcome }, success).diagnostics, []);
  const expected = { outcome: "generation-failure", reason: "missing-fact", fact: "successful-outcome", introduction: null };
  assert.deepEqual(verify(t, "workflow-introduction", "workflowIntroductionExpectations",
    { purpose, successfulOutcome: null }, expected, success).diagnostics.map(issue => issue.ruleId), ["DM-WF-004"]);
});

test("withheld Workflow source text stays out of facts and diagnostics", t => {
  const expected = { outcome: "generation-failure", reason: "publication-prohibited", fact: "purpose", introduction: null };
  const result = verify(t, "workflow-introduction", "workflowIntroductionExpectations",
    { purpose: { publishable: false, sentence: "Synthetic withheld detail." }, successfulOutcome }, expected, success);
  assert.deepEqual(result.diagnostics.map(issue => issue.ruleId), ["DM-WF-004"]);
  assert.doesNotMatch(JSON.stringify(result), /withheld detail/);
});

test("leading list items and blockquotes cannot become a Workflow introductory paragraph", t => {
  const expected = { outcome: "generation-failure", reason: "unrepresentable-introduction",
    fact: "purpose", introduction: null };
  for (const prefix of ["- ", "+ ", "* ", "1) ", "> "]) {
    const input = { purpose: { ...purpose, sentence: prefix + purpose.sentence }, successfulOutcome };
    assert.deepEqual(verify(t, "workflow-introduction", "workflowIntroductionExpectations", input, expected).diagnostics, []);
  }
  const definition = { ...purpose, sentence: "[recovery]: /workflow." };
  assert.deepEqual(verify(t, "workflow-introduction", "workflowIntroductionExpectations",
    { purpose: definition, successfulOutcome }, expected).diagnostics, []);
  const link = { ...purpose, sentence: "<mailto:ops@example> coordinates the synthetic order." };
  assert.deepEqual(verify(t, "workflow-introduction", "workflowIntroductionExpectations",
    { purpose: link, successfulOutcome },
    { ...success, introduction: `${link.sentence} ${successfulOutcome.sentence}` }).diagnostics, []);
  const prose = { ...purpose, sentence: "[route]: <https://events/run>." };
  assert.deepEqual(verify(t, "workflow-introduction", "workflowIntroductionExpectations",
    { purpose: prose, successfulOutcome },
    { ...success, introduction: `${prose.sentence} ${successfulOutcome.sentence}` }).diagnostics, []);
});

test("reserved Sources identifiers cannot appear as precedence provenance", t => {
  const invalid = { ...orderedInput, inputs: [{ sourceId: "all", inputClass: "asyncapi", valueSource: "null" }] };
  const expected = { outcome: "unknown", reason: "no-authoritative-value", sourceIds: [], valueSource: null };
  assert.throws(() => verify(t, "input-precedence", "inputPrecedenceExpectations", invalid, expected),
    /invalid authoritative source identity/);
});

test("a malformed projected precedence value cannot serve as a source negative", t => {
  const expected = { outcome: "resolved", reason: null, sourceIds: ["a", "b"], valueSource: '{"k":null,"n":9007199254740993}' };
  assert.throws(() => verify(t, "input-precedence", "inputPrecedenceExpectations", orderedInput, expected,
    { ...expected, valueSource: "not JSON" }), /invalid projected precedence JSON/);
});
