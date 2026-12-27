import { evaluateSchemaFieldSourceExpectations } from "./validators/core.mjs";
import { equalExactJson, parseExactJson } from "./json-value.mjs";
import { objectKeys, requireValue } from "./complete-corpus-contract.mjs";

const asyncApiVersions = ["AsyncAPI 3.0.0", "AsyncAPI 3.1.0"];
const directions = ["SEND", "RECEIVE"];
const schemaTypes = ["string", "integer", "number", "boolean", "null", "object", "array"];
const utf8Text = value => typeof value === "string" && Buffer.from(value, "utf8").toString("utf8") === value;
const nullableText = value => value === null || utf8Text(value);
const conditionText = value => utf8Text(value) && value.length > 0 && value.trim() === value && !/[\r\n]/u.test(value);

export function validateSchemaDefaultProjection(projected) {
  objectKeys(projected, ["coverage", "fragment", "requiredBehavior", "requiredness"], ["condition"],
    "source expectation projected");
  requireValue(["complete", "requires-source"].includes(projected.coverage) && nullableText(projected.fragment)
    && ["annotation-only", "requiredness-unchanged", "send-effective-value-when-omitted",
      "receive-effective-value-when-absent", "localized-unsupported", "generation-failure"].includes(projected.requiredBehavior)
    && conditionText(projected.requiredness)
    && (!Object.hasOwn(projected, "condition") || conditionText(projected.condition)),
  "invalid projected schema default");
}

export function validateParameterDefaultProjection(projected) {
  objectKeys(projected, ["outcome", "reason", "placement", "defaultValue", "resolvedTemplate", "required", "sendDefault"],
    [], "source expectation projected");
  requireValue(["default", "alternate", "no-default", "generation-failure"].includes(projected.outcome)
    && ["Channel Parameters", "CONVENTIONS"].includes(projected.placement)
    && [projected.reason, projected.defaultValue, projected.resolvedTemplate].every(nullableText)
    && (projected.required === null || typeof projected.required === "boolean")
    && typeof projected.sendDefault === "boolean", "invalid projected parameter default");
}

function exactSource(value) {
  try {
    return { valid: true, value: parseExactJson(value) };
  } catch {
    return { valid: false };
  }
}

function matchesType(value, type) {
  if (value?.kind === "number") return type === "number" || (type === "integer" && value.exponent >= 0n);
  if (value === null) return type === "null";
  if (Array.isArray(value)) return type === "array";
  return typeof value === type;
}

export function evaluateSchemaDefaultCase(entry) {
  objectKeys(entry, ["caseId", "sourceSpecification", "direction", "requiredness",
    "valueSource", "runtimePreservesDefault", "projected"], ["type", "allowedValues", "condition"], "schema-default case");
  const { sourceSpecification, direction, requiredness, valueSource, runtimePreservesDefault, type, condition } = entry;
  const annotation = sourceSpecification === "JSON Schema Draft 07";
  requireValue(annotation || asyncApiVersions.includes(sourceSpecification), "unknown default schema dialect");
  requireValue(directions.includes(direction), "invalid schema-default direction");
  requireValue(direction === "SEND" ? ["yes", "no", "conditional", "unknown"].includes(requiredness)
    : conditionText(requiredness) && !["yes", "no", "conditional"].includes(requiredness),
    "invalid schema-default requiredness");
  requireValue(direction === "SEND" && requiredness === "conditional" ? conditionText(condition) : condition === undefined,
    "schema-default condition must accompany SEND conditional requiredness");
  requireValue(typeof valueSource === "string" && typeof runtimePreservesDefault === "boolean", "invalid schema-default input");
  requireValue(type === undefined || schemaTypes.includes(type), "invalid schema-default type");
  const omissionAllowed = direction === "SEND" ? ["no", "conditional"].includes(requiredness)
    : !["always", "unknown"].includes(requiredness);
  const allowedValues = entry.allowedValues ?? [];
  requireValue(!Object.hasOwn(entry, "allowedValues") || (Array.isArray(entry.allowedValues) && allowedValues.length > 0
    && allowedValues.every(value => typeof value === "string" && exactSource(value).valid)),
  "schema-default enumeration must contain valid exact JSON source");
  const [{ coverage, fragment, requiredBehavior }] = evaluateSchemaFieldSourceExpectations({
    cases: [{ caseId: entry.caseId, keyword: "default", sourceSpecification, direction, omissionAllowed, valueSource }]
  });
  let projected = { coverage, fragment, requiredBehavior, requiredness };
  if (fragment !== null && !annotation) {
    const value = exactSource(valueSource).value;
    if ((type !== undefined && !matchesType(value, type)) || (allowedValues.length > 0
      && !allowedValues.some(allowed => equalExactJson(exactSource(allowed).value, value)))) {
      projected = { coverage: "complete", fragment: null, requiredBehavior: "generation-failure", requiredness };
    }
  }
  if (projected.fragment !== null && !annotation && omissionAllowed && !runtimePreservesDefault) {
    projected = { coverage: "requires-source", fragment: null, requiredBehavior: "localized-unsupported", requiredness };
  }
  if (condition !== undefined) projected.condition = condition;
  return { projected };
}

export function evaluateParameterDefaultCase(entry) {
  objectKeys(entry, ["caseId", "sourceSpecification", "kind", "name", "template", "projected"],
    ["direction", "default", "enum", "alternate"], "parameter-default case");
  requireValue(asyncApiVersions.includes(entry.sourceSpecification), "unknown parameter-default source version");
  requireValue(["server-variable", "channel-parameter"].includes(entry.kind), "invalid parameter-default kind");
  const channel = entry.kind === "channel-parameter";
  requireValue(channel ? directions.includes(entry.direction) : entry.direction === undefined,
    "invalid parameter-default direction");
  requireValue(utf8Text(entry.name) && (channel ? /^[A-Za-z0-9_-]+$/u.test(entry.name)
    : entry.name.length > 0 && !/[{}\r\n]/u.test(entry.name)), "invalid parameter-default name");
  const placeholder = `{${entry.name}}`;
  requireValue(utf8Text(entry.template) && entry.template.includes(placeholder), "invalid parameter-default template");
  const { alternate } = entry;
  const domain = entry.enum;
  requireValue(domain === undefined || (Array.isArray(domain) && domain.every(utf8Text)),
    "parameter-default enum must be an array of UTF-8 strings");
  const permitted = value => utf8Text(value) && (domain === undefined || domain.includes(value));
  requireValue(alternate === undefined || permitted(alternate), "alternate sample must be within the parameter value domain");
  const hasDefault = Object.hasOwn(entry, "default");
  let reason = null;
  if (hasDefault && !permitted(entry.default)) reason = "invalid-default";
  const value = reason === null ? alternate ?? entry.default : undefined;
  const outcome = reason !== null ? "generation-failure"
    : alternate !== undefined ? "alternate" : hasDefault ? "default" : "no-default";
  return { projected: {
    outcome, reason, placement: channel ? "Channel Parameters" : "CONVENTIONS",
    defaultValue: reason === null && hasDefault ? entry.default : null,
    resolvedTemplate: value === undefined ? null : entry.template.replaceAll(placeholder, () => value),
    required: channel ? true : null, sendDefault: outcome === "default" && (!channel || entry.direction === "SEND")
  } };
}
