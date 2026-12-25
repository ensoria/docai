import { evaluateAdapterSourceExpectations } from "./validators/core.mjs";
import { objectKeys, requireValue } from "./complete-corpus-contract.mjs";

// This rule belongs to a synthetic publication scope used by source fixtures.
// Its display label has no client-visible behavior and is absent from the normalized schema.
const publicationScope = "complete-fixture-annotation-v1";
const displayLabel = "x-docai-fixture-display-label";
const schemaMapping = Object.freeze({
  adapterClass: "schema",
  target: "application/vnd.docai.fixture-annotation+json;version=1.0.0",
  ruleId: "fixture-display-label",
  ruleVersion: "1.0.0",
  sourceId: "fixture-schema-annotation-rule",
  defines: Object.freeze(["constraint-mapping", "example-value-projection", "logical-types", "runtime-schema-resolution"])
});

export function resolveSchemaAnnotationRule(selection, sourceSpecification, docaiMessagingVersion) {
  if (selection === undefined) return null;
  objectKeys(selection, ["publicationScope", "adapterClass", "target", "ruleId", "ruleVersion"], [],
    "annotation rule selection");
  requireValue(Object.values(selection).every(value => typeof value === "string" && value.length > 0
    && value.trim() === value && !/[\r\n]/u.test(value)
    && Buffer.from(value, "utf8").toString("utf8") === value), "invalid annotation rule identity");
  if (selection.publicationScope !== publicationScope || selection.adapterClass !== schemaMapping.adapterClass
    || sourceSpecification !== "JSON Schema Draft 07") return null;

  const [selected] = evaluateAdapterSourceExpectations({ docaiMessagingVersion, cases: [{
    caseId: "schema-annotation", adapterClass: selection.adapterClass,
    sourceSpecification, schemaFormat: selection.target, publicationMappings: ["0.17.1", "1.0.0"].map(version => ({ ...schemaMapping, docaiMessagingVersion: version }))
  }] });
  if (selected.resolution !== "publication-mapping" || selected.ruleId !== selection.ruleId
    || selected.ruleVersion !== selection.ruleVersion) return null;
  return { keyword: displayLabel, ruleId: selected.ruleId, ruleVersion: selected.ruleVersion };
}
