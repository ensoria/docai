import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { validateCompleteSourceFixture } from "../lib/complete-source-fixture-validator.mjs";

function verify(t, input, expected, projected = expected) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-schema-source-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "schema.json"), JSON.stringify({
    mode: "source-scenario", evaluator: "schema-representation",
    scenario: { docaiMessagingVersion: "0.17.1", cases: [{
      caseId: "schema", sourceSpecification: "JSON Schema Draft 07",
      capabilities: { produceExample: true, validateExample: true },
      ...input, projected
    }] },
    assertions: [{ pointer: "/schemaRepresentationExpectations/0", equals: { caseId: "schema", ...expected } }]
  }));
  return validateCompleteSourceFixture(root, { path: "schema.json" });
}

function result(outcome, reason = null, extra = {}) {
  return { outcome, reason, example: null, issues: [], ...extra };
}

test("a source example is checked against the exact intersection and referenced fields", t => {
  const input = {
    schemaSource: '{"definitions":{"id":{"type":"integer","exclusiveMinimum":9007199254740992}},"type":"object","required":["id"],"properties":{"id":{"$ref":"#/definitions/id"}},"allOf":[{"minProperties":1},{"maxProperties":1}]}',
    sourceExample: '{"id":9007199254740992}',
    syntheticExample: '{"id":9007199254740993}'
  };
  const expected = result("validated-example", null, {
    example: { origin: "synthetic", valueSource: '{"id":9007199254740993}' }
  });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("contradictory exact bounds across an intersection replace the representation", t => {
  const input = {
    schemaSource: '{"type":"number","allOf":[{"minimum":9007199254740993},{"exclusiveMaximum":9007199254740993.0}]}'
  };
  const expected = result("replacement-unsupported", "provably-empty-supported-schema");
  assert.deepEqual(verify(t, input, expected, { ...expected, outcome: "generation-failure" })
    .diagnostics.map(issue => issue.ruleId), ["DM-MSG-005"]);
});

test("nested unsupported keywords are attributed to the affected schema node", t => {
  const input = {
    schemaSource: '{"type":"object","properties":{"a/b":{"type":"array","items":[{"type":"string"}]},"neighbor":{"type":"number"}}}'
  };
  const expected = result("replacement-unsupported", "unsupported-schema-feature", {
    issues: [{ path: "#/properties/a~1b", keyword: "items", reason: "tuple-array", placement: "replacement" }]
  });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("a reference cycle reports recursion without traversing it forever", t => {
  const input = { schemaSource: '{"definitions":{"node":{"type":"object","properties":{"next":{"$ref":"#/definitions/node"}}}},"$ref":"#/definitions/node"}' };
  const expected = result("replacement-unsupported", "unsupported-schema-feature", {
    issues: [{ path: "#/definitions/node/properties/next", useSite: "#/properties/next",
      keyword: "$ref", reason: "recursive-schema", placement: "replacement" }]
  });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("an illustrative missing-business-value outcome requires a verified example", t => {
  const input = { schemaSource: '{"type":"string","pattern":"^ord_","minLength":5}',
    syntheticExample: '"bad"', missingBusinessInput: "merchant-issued identifier" };
  const expected = result("generation-failure", "no-constraint-valid-example");
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
  assert.deepEqual(verify(t, { ...input, syntheticExample: '"ord_X"' }, result("illustrative-example",
    "missing-business-values", {
      example: { origin: "synthetic", valueSource: '"ord_X"' },
      unknown: "**unknown**: valid example values require merchant-issued identifier"
    })).diagnostics, []);
});

test("nested schema IDs prevent a root reference from validating against the wrong resource", t => {
  const input = { schemaSource: '{"definitions":{"value":{"type":"number"}},"type":"object","properties":{"p":{"$id":"child.json","definitions":{"value":{"type":"string"}},"properties":{"x":{"$ref":"#/definitions/value"}}}}}',
    sourceExample: '{"p":{"x":1}}' };
  const expected = result("generation-failure", "schema-reference-resolution-unavailable", {
    issues: [{ path: "#/properties/p", keyword: "$id", reason: "nested-schema-resource", placement: "unresolved" }]
  });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("references cannot reinterpret a document example as a schema", t => {
  const input = { schemaSource: '{"examples":[{"type":"number"}],"$ref":"#/examples/0"}', sourceExample: "123" };
  const expected = result("generation-failure", "schema-reference-resolution-unavailable", {
    issues: [{ path: "#", keyword: "$ref", reason: "unresolved-schema-reference", placement: "unresolved" }]
  });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("Draft 07 validation ignores assertions next to a reference", t => {
  const input = { schemaSource: '{"definitions":{"value":{"type":"string"}},"$ref":"#/definitions/value","type":"number"}',
    sourceExample: '"kept"' };
  const expected = result("validated-example", null, {
    example: { origin: "source", valueSource: '"kept"' }
  });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("non-applicable numeric constraints do not make a nullable schema empty", t => {
  const input = { schemaSource: '{"type":["integer","null"],"minimum":10,"maximum":1}', sourceExample: "null" };
  const expected = result("validated-example", null, { example: { origin: "source", valueSource: "null" } });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("runtime capability flags cannot certify an unchecked asserting format", t => {
  const input = { sourceSpecification: "AsyncAPI 3.1.0",
    schemaSource: '{"type":"string","format":"date-time"}', sourceExample: '"2016-12-31T23:59:60Z"' };
  const expected = result("generation-failure", "example-validation-unavailable");
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("an isolated surrogate is never counted as a Unicode scalar value", t => {
  for (const sourceExample of ['"\ud800"', '"\\ud800"']) {
    const expected = result("generation-failure", "no-constraint-valid-example");
    assert.deepEqual(verify(t, { schemaSource: '{"type":"string","minLength":1}', sourceExample }, expected).diagnostics, []);
  }
  const expected = result("validated-example", null, { example: { origin: "source", valueSource: '"🌱"' } });
  assert.deepEqual(verify(t, { schemaSource: '{"type":"string","minLength":1,"maxLength":1}',
    sourceExample: '"🌱"' }, expected).diagnostics, []);
});

test("a malformed recognized construct is a setup failure", t => {
  assert.throws(() => verify(t, { schemaSource: '{"if":3}' }, result("generation-failure")),
    /invalid schema feature if/);
  assert.throws(() => verify(t, { schemaSource: '{"oneOf":false}' }, result("generation-failure")),
    /invalid schema feature oneOf/);
});

const taggedSchema = '{"oneOf":[{"type":"object","required":["kind"],"properties":{"kind":{"const":9007199254740992}}},{"type":"object","required":["kind"],"properties":{"kind":{"const":9007199254740993}}}]}';
const taggedRule = { kind: "tagged", field: "kind", branches: [
  { selector: "9007199254740992.0", exampleSource: '{"kind":9007199254740992}' },
  { selector: "9007199254740993", exampleSource: '{"kind":9007199254740993}' }
] };
const taggedMapping = { keyword: "oneOf", kind: "tagged", field: "kind", branches: [
  { path: "#/oneOf/0", selector: "9007199254740992.0", exampleSource: '{"kind":9007199254740992}' },
  { path: "#/oneOf/1", selector: "9007199254740993", exampleSource: '{"kind":9007199254740993}' }
] };

test("tagged oneOf can prove and report exact branch mapping beyond IEEE 754", t => {
  const expected = result("validated-example", null, {
    example: { origin: "source", valueSource: '{"kind":9007199254740993}' },
    variantMapping: taggedMapping
  });
  assert.deepEqual(verify(t, { schemaSource: taggedSchema, variantRule: taggedRule,
    sourceExample: '{"kind":9007199254740993}' }, expected).diagnostics, []);
});

test("a branch example that satisfies a different branch cannot certify the mapping", t => {
  const rule = { ...taggedRule, branches: [taggedRule.branches[0], {
    ...taggedRule.branches[1], exampleSource: '{"kind":9007199254740992}'
  }] };
  const expected = result("generation-failure", "no-constraint-valid-variant-example");
  assert.deepEqual(verify(t, { schemaSource: taggedSchema, variantRule: rule,
    sourceExample: '{"kind":9007199254740993}' }, expected).diagnostics, []);
});

test("untagged anyOf requires disjoint decoded root types", t => {
  const rule = { kind: "untagged", branches: [
    { selector: "quantity", exampleSource: "1" }, { selector: "label", exampleSource: '"ready"' }
  ] };
  const expected = result("validated-example", null, {
    example: { origin: "source", valueSource: '"ready"' },
    variantMapping: { kind: "untagged", keyword: "anyOf", branches: [
      { path: "#/anyOf/0", ...rule.branches[0], domains: ["integer"] },
      { path: "#/anyOf/1", ...rule.branches[1], domains: ["string"] }
    ] }
  });
  assert.deepEqual(verify(t, { schemaSource: '{"anyOf":[{"type":"integer"},{"type":"string"}]}',
    variantRule: rule, sourceExample: '"ready"' }, expected).diagnostics, []);
  const unresolved = result("generation-failure", "exact-variant-mapping-unavailable", {
    issues: [{ path: "#", keyword: "anyOf", reason: "exact-variant-mapping-unavailable", placement: "unresolved" }]
  });
  assert.deepEqual(verify(t, { schemaSource: '{"anyOf":[{"type":"integer"},{"type":"number"}]}',
    variantRule: rule, sourceExample: "1" }, unresolved).diagnostics, []);
});

test("valid examples in every branch suffice without a common example", t => {
  const expected = result("validated-variants", null, { variantMapping: taggedMapping });
  assert.deepEqual(verify(t, { schemaSource: taggedSchema, variantRule: taggedRule }, expected).diagnostics, []);
});

test("numerically equal discriminator values cannot distinguish two branches", t => {
  const schemaSource = taggedSchema.replace("9007199254740993", "9007199254740992e0");
  const rule = { ...taggedRule, branches: [taggedRule.branches[0], {
    selector: "9007199254740992e0", exampleSource: '{"kind":9007199254740992}'
  }] };
  const expected = result("generation-failure", "exact-variant-mapping-unavailable", {
    issues: [{ path: "#", keyword: "oneOf", reason: "exact-variant-mapping-unavailable", placement: "unresolved" }]
  });
  assert.deepEqual(verify(t, { schemaSource, variantRule: rule }, expected).diagnostics, []);
});

test("a variant example must satisfy surrounding root constraints as well as its branch", t => {
  const schemaSource = taggedSchema.replace('{"oneOf":', '{"minProperties":2,"oneOf":');
  const expected = result("generation-failure", "no-constraint-valid-variant-example");
  assert.deepEqual(verify(t, { schemaSource, variantRule: taggedRule }, expected).diagnostics, []);
});

test("an untagged rule cannot reuse the exact tagged delimiter", t => {
  const rule = { kind: "untagged", branches: [
    { selector: "kind = 1", exampleSource: "1" }, { selector: "label", exampleSource: '"ready"' }
  ] };
  assert.throws(() => verify(t, { schemaSource: '{"anyOf":[{"type":"integer"},{"type":"string"}]}', variantRule: rule },
    result("generation-failure")), /invalid untagged variant label/);
});

test("malformed projected branch examples are setup failures", t => {
  const expected = result("validated-variants", null, { variantMapping: taggedMapping });
  const projected = result("validated-variants", null, { variantMapping: { ...taggedMapping, branches: [
    { ...taggedMapping.branches[0], exampleSource: "not JSON" }, taggedMapping.branches[1]
  ] } });
  assert.throws(() => verify(t, { schemaSource: taggedSchema, variantRule: taggedRule }, expected, projected),
    /invalid projected variant example/);
});

test("reused unsupported definitions attribute issues to each escaped use site", t => {
  const input = {
    schemaSource: '{"type":"object","definitions":{"amount/value":{"type":"string","format":"custom-amount"}},"properties":{"debit":{"$ref":"#/definitions/amount~1value"},"credit~pending":{"$ref":"#/definitions/amount~1value"},"note":{"type":"string"}}}'
  };
  const source = { path: "#/definitions/amount~1value", keyword: "format", reason: "unrecognized-format", placement: "localized" };
  const expected = result("localized-unsupported", "unrecognized-format", { issues: [
    { ...source, useSite: "#/properties/credit~0pending" },
    { ...source, useSite: "#/properties/debit" }
  ] });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("use-site pointers accumulate through alias chains and container positions", t => {
  const input = {
    schemaSource: '{"definitions":{"record":{"type":"object","properties":{"unit/name":{"type":"string","format":"custom-unit"}}},"alias":{"$ref":"#/definitions/record"}},"type":"array","items":{"$ref":"#/definitions/alias"}}'
  };
  const expected = result("localized-unsupported", "unrecognized-format", { issues: [{
    path: "#/definitions/record/properties/unit~1name", useSite: "#/items/properties/unit~1name",
    keyword: "format", reason: "unrecognized-format", placement: "localized"
  }] });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("recursive references retain the source cycle and each affected use site", t => {
  const input = {
    schemaSource: '{"definitions":{"node":{"type":"object","properties":{"next":{"$ref":"#/definitions/node"}}}},"type":"object","properties":{"left":{"$ref":"#/definitions/node"},"right":{"$ref":"#/definitions/node"}}}'
  };
  const source = { path: "#/definitions/node/properties/next", keyword: "$ref", reason: "recursive-schema", placement: "replacement" };
  const expected = result("replacement-unsupported", "unsupported-schema-feature", { issues: [
    { ...source, useSite: "#/properties/left/properties/next" },
    { ...source, useSite: "#/properties/right/properties/next" }
  ] });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

const annotationRule = {
  publicationScope: "complete-fixture-annotation-v1", adapterClass: "schema",
  target: "application/vnd.docai.fixture-annotation+json;version=1.0.0",
  ruleId: "fixture-display-label", ruleVersion: "1.0.0"
};
const annotationKeyword = "x-docai-fixture-display-label";
const annotationExample = { origin: "source", valueSource: '"ready"' };
const annotationProof = { path: "#", keyword: annotationKeyword, ruleId: "fixture-display-label", ruleVersion: "1.0.0" };

test("only the exact trusted annotation rule allows the fixture display label", t => {
  const schemaSource = '{"type":"string","minLength":5,"x-docai-fixture-display-label":"Choose a status"}';
  const input = { schemaSource, sourceExample: '"ready"' };
  const accepted = result("validated-example", null, { example: annotationExample, annotations: [annotationProof] });
  assert.deepEqual(verify(t, { ...input, annotationRule }, accepted).diagnostics, []);
  const unsupported = result("replacement-unsupported", "unsupported-schema-feature", { issues: [
    { path: "#", keyword: annotationKeyword, reason: "unknown-schema-keyword", placement: "replacement" }
  ] });
  for (const mismatch of [
    undefined, { ...annotationRule, ruleVersion: "1.0.1" },
    { ...annotationRule, target: annotationRule.target.toUpperCase() },
    { ...annotationRule, adapterClass: "payload-wire" },
    { ...annotationRule, publicationScope: "another-scope" }
  ]) {
    assert.deepEqual(verify(t, { ...input, annotationRule: mismatch }, unsupported).diagnostics, []);
  }
});

test("accepting the label preserves standard assertions and per-use annotation provenance", t => {
  const schemaSource = '{"type":"object","definitions":{"label":{"type":"string","minLength":5,"x-docai-fixture-display-label":"Label"}},"required":["a","b"],"properties":{"a":{"$ref":"#/definitions/label"},"b":{"$ref":"#/definitions/label"}}}';
  const expected = result("generation-failure", "no-constraint-valid-example", { annotations: [
    { ...annotationProof, path: "#/definitions/label", useSite: "#/properties/a" },
    { ...annotationProof, path: "#/definitions/label", useSite: "#/properties/b" }
  ] });
  assert.deepEqual(verify(t, { schemaSource, annotationRule, sourceExample: '{"a":"short","b":"no"}' }, expected).diagnostics, []);
});

test("untrusted source data cannot broaden the selected rule's value domain", t => {
  const schemaSource = '{"type":"string","x-docai-fixture-display-label":{"annotationOnly":true}}';
  const expected = result("replacement-unsupported", "unsupported-schema-feature", { issues: [
    { path: "#", keyword: annotationKeyword, reason: "unproved-annotation-value", placement: "replacement" }
  ] });
  assert.deepEqual(verify(t, { schemaSource, annotationRule, sourceExample: '"ready"' }, expected).diagnostics, []);
});

test("malformed rule identities fail setup before selecting an annotation rule", t => {
  assert.throws(() => verify(t, { schemaSource: '{"type":"string"}', sourceExample: '"ready"',
    annotationRule: { ...annotationRule, ruleVersion: "\ud800" } },
  result("validated-example", null, { example: annotationExample })), /invalid annotation rule identity/);
});

const replacementContext = {
  messageName: "events", mediaType: 'application/json;title="雪: UTF-8"',
  sourceLocation: "source.json#/payload"
};

test("an unrepresentable tuple names only its exact payload representation", t => {
  const expected = result("replacement-unsupported", "unsupported-schema-feature", {
    issues: [{ path: "#", keyword: "items", reason: "tuple-array", placement: "replacement" }],
    replacement: '**unsupported**: replaces payload representation events 35:application/json;title="雪: UTF-8": tuple array at source.json#/payload'
  });
  assert.deepEqual(verify(t, { schemaSource: '{"type":"array","items":[{"type":"string"}]}', replacementContext },
    expected).diagnostics, []);
});

test("a replacement without a publication-safe location fails generation", t => {
  const expected = result("generation-failure", "publication-safe-source-location-unavailable", {
    issues: [{ path: "#", keyword: "patternProperties", reason: "unsupported-schema-keyword", placement: "replacement" }]
  });
  assert.deepEqual(verify(t, {
    schemaSource: '{"type":"object","patternProperties":{"^x":{"type":"string"}}}',
    replacementContext: { ...replacementContext, sourceLocation: null }
  }, expected).diagnostics, []);
});

test("a local format omission cannot expand to representation replacement", t => {
  const expected = result("localized-unsupported", "unrecognized-format", {
    issues: [{ path: "#", keyword: "format", reason: "unrecognized-format", placement: "localized" }]
  });
  const projected = { ...expected, replacement: "**unsupported**: replaces payload representation events 16:application/json: custom format at source.json#/payload" };
  assert.deepEqual(verify(t, { schemaSource: '{"type":"string","format":"fixture-value"}', replacementContext },
    expected, projected).diagnostics.map(item => item.ruleId), ["DM-MSG-005"]);
});

test("a type union without a verified mapping is an evaluator limitation", t => {
  const expected = result("generation-failure", "exact-variant-mapping-unavailable", {
    issues: [{ path: "#", keyword: "type", reason: "exact-variant-mapping-unavailable", placement: "unresolved" }]
  });
  assert.deepEqual(verify(t, { schemaSource: '{"type":["string","number"]}', replacementContext },
    expected).diagnostics, []);
});

test("AsyncAPI date formats validate calendar days, including Gregorian century rules", t => {
  const input = { sourceSpecification: "AsyncAPI 3.0.0",
    schemaSource: '{"type":"string","format":"date"}', sourceExample: '"1900-02-29"', syntheticExample: '"2000-02-29"' };
  const expected = result("validated-example", null, { example: { origin: "synthetic", valueSource: '"2000-02-29"' } });
  assert.deepEqual(verify(t, input, expected).diagnostics, []);
});

test("AsyncAPI date-time requires valid time fields and an explicit RFC 3339 offset", t => {
  const base = { sourceSpecification: "AsyncAPI 3.1.0", schemaSource: '{"type":"string","format":"date-time"}' };
  const sample = '"2024-02-29t14:25:00.0000000001-00:00"';
  const valid = result("validated-example", null, { example: { origin: "source", valueSource: sample } });
  assert.deepEqual(verify(t, { ...base, sourceExample: sample }, valid).diagnostics, []);
  for (const value of ["2024-02-29T14:25:00", "2024-02-29T24:00:00Z", "2024-02-29T14:25:00+23:60",
    "2024-02-29 14:25:00Z", "2024-02-29T14:25:00.Z"]) {
    assert.deepEqual(verify(t, { ...base, sourceExample: JSON.stringify(value) },
      result("generation-failure", "no-constraint-valid-example")).diagnostics, []);
  }
});

test("RFC 3339 leap-sensitive seconds are evaluated at their UTC instant", t => {
  const base = { sourceSpecification: "AsyncAPI 3.1.0", schemaSource: '{"type":"string","format":"date-time"}' };
  for (const value of ["2016-12-31T23:59:60z", "2017-01-01T05:29:60+05:30", "2016-12-31T23:59:59Z"]) {
    assert.deepEqual(verify(t, { ...base, sourceExample: JSON.stringify(value) },
      result("generation-failure", "example-validation-unavailable")).diagnostics, []);
  }
  for (const value of ["2016-12-31T23:59:60+05:30", "2016-12-30T23:59:60Z"]) {
    assert.deepEqual(verify(t, { ...base, sourceExample: JSON.stringify(value) },
      result("generation-failure", "no-constraint-valid-example")).diagnostics, []);
  }
});

test("Draft 07 date-time annotation does not assert the AsyncAPI calendar constraint", t => {
  const sourceExample = '"not a date-time"';
  const expected = result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } });
  assert.deepEqual(verify(t, { schemaSource: '{"type":"string","format":"date-time"}', sourceExample },
    expected).diagnostics, []);
});

test("AsyncAPI byte validates canonical RFC 4648 encodings while preserving source spelling", t => {
  const base = { schemaSource: '{"type":"string","format":"byte"}' };
  for (const [sourceSpecification, actual] of [
    ["AsyncAPI 3.0.0", "Zg=="], ["AsyncAPI 3.1.0", "Zm8="], ["AsyncAPI 3.1.0", "Zm9v"],
    ["AsyncAPI 3.1.0", "+/8="], ["AsyncAPI 3.1.0", ""]
  ]) {
    const sourceExample = JSON.stringify(actual);
    const expected = result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } });
    assert.deepEqual(verify(t, { ...base, sourceSpecification, sourceExample }, expected).diagnostics, []);
  }
});

test("the byte checker rejects noncanonical spellings accepted by permissive decoders", t => {
  const input = { sourceSpecification: "AsyncAPI 3.1.0", schemaSource: '{"type":"string","format":"byte"}' };
  const expected = result("generation-failure", "no-constraint-valid-example");
  for (const value of ["Zg", "Zg===", "Zg=Z", "Zg==\n", "Z g==", "Zh==", "Zm9=", "-_8=", "☃="]) {
    assert.deepEqual(verify(t, { ...input, sourceExample: JSON.stringify(value) }, expected).diagnostics, []);
  }
  assert.deepEqual(verify(t, { ...input, sourceExample: '"Zh=="', syntheticExample: '"Zg=="' },
    result("validated-example", null, { example: { origin: "synthetic", valueSource: '"Zg=="' } })).diagnostics, []);
});

test("byte validation composes with string constraints and nullable values", t => {
  const sourceSpecification = "AsyncAPI 3.1.0";
  const schemaSource = '{"type":["string","null"],"format":"byte","minLength":4,"maxLength":4}';
  for (const sourceExample of ['"Zg=="', 'null']) {
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample },
      result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
  }
  for (const sourceExample of ['""', '"Zm9vYg=="']) {
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample },
      result("generation-failure", "no-constraint-valid-example")).diagnostics, []);
  }
});

test("binary needs exact octet mapping even when its example happens to be base64", t => {
  const sourceSpecification = "AsyncAPI 3.1.0";
  for (const sourceExample of ['"Zg=="', '"literal text"']) {
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource: '{"type":"string","format":"binary"}', sourceExample },
      result("generation-failure", "example-validation-unavailable")).diagnostics, []);
  }
});

test("Draft 07 does not inherit the AsyncAPI byte format and password stays annotation-only", t => {
  const expected = result("localized-unsupported", "unrecognized-format", { issues: [
    { path: "#", keyword: "format", reason: "unrecognized-format", placement: "localized" }
  ] });
  assert.deepEqual(verify(t, { schemaSource: '{"type":"string","format":"byte"}', sourceExample: '"AA=="' },
    expected).diagnostics, []);
  const sourceExample = '"synthetic label"';
  assert.deepEqual(verify(t, { sourceSpecification: "AsyncAPI 3.0.0",
    schemaSource: '{"type":"string","format":"password"}', sourceExample },
  result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
});

test("signed integer formats prove empty exact intersections", t => {
  const expected = result("replacement-unsupported", "provably-empty-supported-schema");
  for (const [sourceSpecification, schemaSource] of [
    ["AsyncAPI 3.0.0", '{"type":"integer","format":"int32","minimum":2147483648}'],
    ["AsyncAPI 3.1.0", '{"type":"number","format":"int64","exclusiveMaximum":-9223372036854775808}'],
    ["AsyncAPI 3.1.0", '{"type":"number","allOf":[{"format":"int32"},{"format":"int64","exclusiveMinimum":2147483647}]}']
  ]) {
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource }, expected).diagnostics, []);
  }
});

test("signed integer format bounds accept exact endpoints, preserve other value domains and reject adjacent values", t => {
  const sourceSpecification = "AsyncAPI 3.1.0";
  for (const [format, minimum, maximum, below, above] of [
    ["int32", "-2147483648", "2147483647", "-2147483649", "2147483648"],
    ["int64", "-9223372036854775808", "9223372036854775807", "-9223372036854775809", "9223372036854775808"]
  ]) {
    const schemaSource = JSON.stringify({ type: "number", format });
    for (const sourceExample of [minimum, maximum, maximum + ".0"]) {
      assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample },
        result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
    }
    for (const sourceExample of [below, above, maximum + ".1", "0.5"]) {
      assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample },
        result("generation-failure", "no-constraint-valid-example")).diagnostics, []);
    }
  }
  for (const [schemaSource, sourceExample] of [
    ['{"type":["integer","null"],"format":"int32","minimum":2147483648}', "null"],
    ['{"format":"int64","exclusiveMaximum":-9223372036854775808}', '"outside the numeric domain"']
  ]) {
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample },
      result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
  }
});

test("float and double keep exact validation unavailable after applicable constraints pass", t => {
  for (const [sourceSpecification, format, sourceExample] of [
    ["AsyncAPI 3.0.0", "float", "0.1"],
    ["AsyncAPI 3.1.0", "double", "9007199254740993"]
  ]) {
    const schemaSource = JSON.stringify({ type: "number", format, minimum: 0 });
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample },
      result("generation-failure", "example-validation-unavailable")).diagnostics, []);
    assert.deepEqual(verify(t, { sourceSpecification, schemaSource, sourceExample: "-1" },
      result("generation-failure", "no-constraint-valid-example")).diagnostics, []);
  }
});

for (const [label, schemaSource] of [
  ["positive fractional bounds", '{"type":"integer","minimum":0.1,"maximum":0.9}'],
  ["negative fractional bounds", '{"type":"integer","minimum":-2.9,"maximum":-2.1}'],
  ["adjacent exclusive integers", '{"type":"integer","exclusiveMinimum":-100,"exclusiveMaximum":-99}'],
  ["exact bounds across allOf", '{"type":"integer","allOf":[{"minimum":9007199254740992.1},{"exclusiveMaximum":9007199254740993.0}]}'],
  ["signed format at an exclusive endpoint", '{"type":"number","format":"int64","exclusiveMinimum":9223372036854775806,"exclusiveMaximum":9223372036854775807}'],
  ["huge negative exponents", '{"type":"integer","minimum":1e-9999999999999999,"maximum":2e-9999999999999999}']
]) {
  test(`source proves an empty integer interval with ${label}`, t => {
    assert.deepEqual(verify(t, { sourceSpecification: "AsyncAPI 3.1.0", schemaSource },
      result("replacement-unsupported", "provably-empty-supported-schema")).diagnostics, []);
  });
}

test("source keeps nonempty integer intervals and other value domains", t => {
  for (const [schemaSource, sourceExample] of [
    ['{"type":"integer","minimum":-2.1,"maximum":-1.9}', "-2"],
    ['{"type":"integer","exclusiveMinimum":-1,"exclusiveMaximum":1}', "0"],
    ['{"type":"integer","exclusiveMinimum":99,"maximum":100}', "100"],
    ['{"type":"integer","minimum":99,"exclusiveMaximum":100}', "99"],
    ['{"type":"integer","exclusiveMinimum":1e9999999999999999,"exclusiveMaximum":3e9999999999999999}', "2e9999999999999999"],
    ['{"type":"number","minimum":0.1,"maximum":0.9}', "0.5"],
    ['{"type":["integer","null"],"minimum":0.1,"maximum":0.9}', "null"]
  ]) {
    assert.deepEqual(verify(t, { schemaSource, sourceExample },
      result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
  }
});

for (const [label, schemaSource] of [
  ["fractional step",
    '{"type":"number","minimum":0.21,"maximum":0.29,"multipleOf":0.1}'],
  ["negative open bounds",
    '{"type":"number","exclusiveMinimum":-0.6,"exclusiveMaximum":-0.3,"multipleOf":0.3}'],
  ["fractional step with an integer type",
    '{"type":"integer","minimum":1,"maximum":2,"multipleOf":0.6}'],
  ["multiple independent steps",
    '{"type":"number","minimum":5.9,"maximum":10,"allOf":[{"multipleOf":4},{"multipleOf":6}]}'],
  ["steps with different decimal scales",
    '{"type":"number","minimum":0.2,"maximum":0.29,"allOf":[{"multipleOf":0.03},{"multipleOf":0.2}]}'],
  ["signed format limits",
    '{"type":"number","format":"int64","minimum":9223372036854775807,"multipleOf":2}'],
  ["exact bounds beyond safe integers",
    '{"type":"number","minimum":9007199254740993.01,"maximum":9007199254740993.09,"multipleOf":0.1}']
]) {
  test(`source proves an empty multipleOf interval with ${label}`, t => {
    assert.deepEqual(verify(t, { sourceSpecification: "AsyncAPI 3.1.0", schemaSource },
      result("replacement-unsupported", "provably-empty-supported-schema")).diagnostics, []);
  });
}

test("source preserves valid multipleOf witnesses and alternative value domains", t => {
  for (const [schemaSource, sourceExample] of [
    ['{"type":"number","minimum":-0.6,"exclusiveMaximum":-0.3,"multipleOf":0.3}', "-0.60"],
    ['{"type":"integer","minimum":1,"maximum":3,"multipleOf":0.6}', "3"],
    ['{"type":"number","minimum":0.2,"maximum":0.6,"allOf":[{"multipleOf":0.03},{"multipleOf":0.2}]}', "0.60"],
    ['{"type":"number","minimum":0.21,"maximum":0.3,"multipleOf":0.1}', "0.3"],
    ['{"type":"number","minimum":-0.4,"maximum":0,"multipleOf":1e9999999999999999}', "0"],
    ['{"type":"number","minimum":0.1,"maximum":0.2,"multipleOf":1e-9999999999999999}', "0.2"],
    ['{"type":"number","minimum":1,"multipleOf":3}', "3"],
    ['{"type":["number","null"],"minimum":0.21,"maximum":0.29,"multipleOf":0.1}', "null"]
  ]) {
    assert.deepEqual(verify(t, { schemaSource, sourceExample },
      result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
  }
});

for (const [label, schemaSource] of [
  ["required child false", '{"type":"object","required":["id"],"properties":{"id":false}}'],
  ["required child constraints intersected through a reference",
    '{"type":"object","definitions":{"id":{"type":"integer","minimum":2}},"required":["id"],"properties":{"id":{"$ref":"#/definitions/id"}},"allOf":[{"properties":{"id":{"maximum":1}}}]}'],
  ["required names split across clauses exceed maxProperties",
    '{"type":"object","maxProperties":1,"allOf":[{"required":["a"]},{"required":["b"]}]}'],
  ["closed allOf branch excludes a required name even when another branch declares it",
    '{"type":"object","required":["id"],"properties":{"id":true},"allOf":[{"additionalProperties":false}]}'],
  ["intersection of typed additional properties gives a finite key set",
    '{"type":"object","minProperties":2,"properties":{"ok":true},"additionalProperties":{"type":"string"},"allOf":[{"properties":{"ok":true},"additionalProperties":{"type":"integer"}}]}'],
  ["positive minimum with empty item schema",
    '{"type":"array","minItems":1,"allOf":[{"items":{"type":"integer"}},{"items":{"type":"string"}}]}'],
  ["uniqueItems counts recursively equivalent exact enum values only once",
    '{"type":"array","minItems":3,"uniqueItems":true,"items":{"enum":[{"n":9007199254740993},{"n":9007199254740993.0},{"n":9007199254740992}]}}'],
  ["uniqueItems uses the effective finite item domain from allOf",
    '{"type":"array","minItems":2,"uniqueItems":true,"allOf":[{"items":{"enum":[1,2,3]}},{"items":{"maximum":1}}]}']
]) {
  test(`source proves an empty container domain with ${label}`, t => {
    assert.deepEqual(verify(t, { schemaSource },
      result("replacement-unsupported", "provably-empty-supported-schema")).diagnostics, []);
  });
}

test("source preserves valid container instances and alternative domains", t => {
  for (const [schemaSource, sourceExample] of [
    ['{"type":"object","properties":{"omitted":false}}', '{}'],
    ['{"type":"object","maxProperties":1,"allOf":[{"required":["id"]},{"required":["id"]}]}', '{"id":1}'],
    ['{"type":"object","required":["id"],"properties":{"id":true},"additionalProperties":false}', '{"id":1}'],
    ['{"type":"object","minProperties":2,"properties":{"ok":true},"additionalProperties":true}', '{"ok":1,"extra":2}'],
    ['{"type":"object","minProperties":2,"properties":{"a":true},"additionalProperties":{"type":"string"},"allOf":[{"properties":{"b":true},"additionalProperties":{"type":"integer"}}]}', '{"a":1,"b":"text"}'],
    ['{"type":"object","required":["id"],"properties":{"id":{"type":"integer","minimum":2}},"allOf":[{"additionalProperties":{"maximum":2}}]}', '{"id":2}'],
    ['{"type":"array","items":false,"minItems":0}', '[]'],
    ['{"type":"array","minItems":2,"items":{"const":1}}', '[1,1]'],
    ['{"type":"array","minItems":2,"uniqueItems":true,"items":{"enum":[9007199254740992,9007199254740993]}}', '[9007199254740992,9007199254740993]'],
    ['{"type":["array","null"],"minItems":1,"items":false}', 'null']
  ]) {
    assert.deepEqual(verify(t, { schemaSource, sourceExample },
      result("validated-example", null, { example: { origin: "source", valueSource: sourceExample } })).diagnostics, []);
  }
});

test("unavailable item validation is not proof of an empty array", t => {
  assert.deepEqual(verify(t, { sourceSpecification: "AsyncAPI 3.1.0",
    schemaSource: '{"type":"array","minItems":2,"uniqueItems":true,"items":{"type":"number","format":"double","enum":[0.1,0.2]}}',
    sourceExample: '[0.1,0.2]' },
  result("generation-failure", "example-validation-unavailable")).diagnostics, []);
});
