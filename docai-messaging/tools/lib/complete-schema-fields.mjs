import { objectKeys, requireValue } from "./complete-corpus-contract.mjs";
import { parseExactJson, stringifyExactJson } from "./json-value.mjs";
import { dataDomain, inspectSchemaFieldMappingSource, matchSchema, proveEmpty } from "./complete-schema-source.mjs";
import { resolveMessageTraitHeaderSource } from "./complete-schema-traits.mjs";
import { normalizeSchemaFieldIntersection } from "./complete-schema-field-intersection.mjs";
import { evaluateSchemaFieldSourceExpectations } from "./validators/core.mjs";
import { CONSTRAINT_KEYWORDS, constraintsCompatibleWithType, constraintsSatisfiable, escapePathSegment,
  validFieldPath, validType } from "./validators/core-messages.mjs";

const scalarTypes = new Map([["string", "string"], ["integer", "int"], ["number", "number"],
  ["boolean", "bool"], ["null", "null"]]);
const anySchema = { boolean: true };
const sources = ["JSON Schema Draft 07", "AsyncAPI 3.0.0", "AsyncAPI 3.1.0"];

function unrepresentableName(name) {
  return name.length === 0 || /[\r\n]/u.test(name);
}

function fieldLayout(schema) {
  if (schema.boolean === true) return { type: "any" };
  if (schema.boolean === false || schema.allOf.length > 0 || schema.union !== null) return null;
  const finiteFragments = schema.fragments.filter(fragment => ["const", "enum"].includes(fragment.keyword));
  let types = schema.types;
  if (types === null && finiteFragments.length > 0) {
    const finite = finiteFragments[0];
    const candidates = finite.keyword === "const" ? [finite.value] : finite.value;
    const inferred = new Set(candidates.filter(value => matchSchema(value, schema) !== false).map(dataDomain));
    if (inferred.has("number")) inferred.delete("integer");
    if (inferred.size === 0 || [...inferred].some(type => !scalarTypes.has(type))) return null;
    types = [...inferred];
  }
  const nonNull = types?.filter(type => type !== "null") ?? [];
  if (nonNull.length > 1) return null;
  const nullOnly = finiteFragments.some(fragment => fragment.keyword === "const"
    ? fragment.value === null : fragment.value.every(value => value === null));
  if ((types !== null && nonNull.length === 0) || nullOnly) {
    return matchSchema(null, schema) === true ? { type: "null" } : null;
  }
  const type = nonNull[0];
  if (scalarTypes.has(type)) return { type: scalarTypes.get(type) };
  if (type === "array") {
    const item = schema.items ?? anySchema;
    const layout = fieldLayout(item);
    return layout === null ? null : { type: `${layout.type}[]`, item };
  }
  if (type === "object") {
    const additional = schema.additional ?? anySchema;
    const properties = new Map(schema.properties);
    for (const name of schema.required) {
      if (!properties.has(name)) properties.set(name, additional);
    }
    if ([...properties.keys()].some(unrepresentableName)) return null;
    const open = additional.boolean !== false;
    const typed = open && additional.boolean !== true;
    const additionalLayout = open ? fieldLayout(additional) : null;
    if (open && additionalLayout === null) return null;
    if (typed && properties.size === 0) {
      return { type: `map<string, ${additionalLayout.type}>`, additional, properties, pureMap: true };
    }
    return { type: "object", properties, ...(open ? { additional } : {}),
      openness: { allowed: open, valueType: additionalLayout?.type ?? null } };
  }
  if (schema.types === null && schema.fragments.length === 0 && schema.format === null
    && schema.properties.size === 0 && schema.required.length === 0
    && (schema.items === null || schema.items.boolean === true)
    && (schema.additional === null || schema.additional.boolean === true)) return { type: "any" };
  return null;
}

function fieldFragments(schema, direction, requiredness, sourceSpecification) {
  const fragments = (schema.fragments ?? []).filter(fragment => fragment.keyword !== "uniqueItems" || fragment.value);
  if (schema.format != null) fragments.push({ keyword: "format", value: schema.format });
  if (schema.formatAnnotation != null) fragments.push({ keyword: "format_annotation", value: schema.formatAnnotation });
  let defaultBehavior = null;
  if (schema.defaultValue !== undefined) {
    const [evaluated] = evaluateSchemaFieldSourceExpectations({ cases: [{
      caseId: "field-default", keyword: "default", sourceSpecification, direction,
      omissionAllowed: ["no", "optional"].includes(requiredness), valueSource: stringifyExactJson(schema.defaultValue)
    }] });
    if (sourceSpecification !== "JSON Schema Draft 07" && matchSchema(schema.defaultValue, schema) !== true) return null;
    defaultBehavior = evaluated.requiredBehavior;
    fragments.push({ keyword: sourceSpecification === "JSON Schema Draft 07" ? "default_annotation" : "default",
      value: schema.defaultValue });
  }
  const ordered = fragments.sort((a, b) => CONSTRAINT_KEYWORDS.indexOf(a.keyword) - CONSTRAINT_KEYWORDS.indexOf(b.keyword));
  return { fragments: ordered.map(({ keyword, value }) => ({ keyword, valueSource: stringifyExactJson(value) })), defaultBehavior };
}

export function validateSchemaFieldMappingProjection(projected) {
  objectKeys(projected, ["payloadNullable", "rows", "reason"], [], "schema field mapping projection");
  requireValue([null, "yes", "no"].includes(projected.payloadNullable)
    && (projected.reason === null || typeof projected.reason === "string") && Array.isArray(projected.rows),
  "invalid schema field mapping projection");
  for (const row of projected.rows) {
    objectKeys(row, ["path", "type", "requiredness", "nullable", "openness", "fragments", "defaultBehavior"],
      [], "schema field row");
    requireValue(typeof row.path === "string" && validFieldPath(row.path)
      && typeof row.type === "string" && validType(row.type)
      && ["yes", "no", "always", "optional"].includes(row.requiredness) && ["yes", "no"].includes(row.nullable)
      && Array.isArray(row.fragments) && (row.defaultBehavior === null || typeof row.defaultBehavior === "string"),
    "invalid schema field row");
    if (row.openness !== null) {
      objectKeys(row.openness, ["allowed", "valueType"], [], "schema object openness");
      requireValue(typeof row.openness.allowed === "boolean" && (row.openness.valueType === null
        || (typeof row.openness.valueType === "string" && validType(row.openness.valueType))), "invalid schema object openness");
    }
    for (const fragment of row.fragments) {
      objectKeys(fragment, ["keyword", "valueSource"], [], "schema field fragment");
      requireValue(CONSTRAINT_KEYWORDS.includes(fragment.keyword) && typeof fragment.valueSource === "string",
        "invalid schema field fragment");
    }
  }
}

export function evaluateSchemaFieldMappingCase(entry) {
  objectKeys(entry, ["caseId", "sourceSpecification", "schemaSource", "direction", "objectOpennessDefault", "projected"],
    ["messageComponent"], "schema field mapping case");
  const { sourceSpecification, schemaSource, direction, objectOpennessDefault } = entry;
  requireValue(sources.includes(sourceSpecification) && typeof schemaSource === "string" && ["SEND", "RECEIVE"].includes(direction)
    && [null, "closed", "open-any"].includes(objectOpennessDefault), "invalid schema field mapping source");
  const traitSource = entry.messageComponent === undefined ? schemaSource
    : resolveMessageTraitHeaderSource(schemaSource, sourceSpecification, entry.messageComponent);
  if (traitSource === undefined) return { projected: unavailableFieldMapping("trait-resolution-unavailable") };
  const { schema, issues } = inspectSchemaFieldMappingSource(traitSource, sourceSpecification);
  if (issues.length > 0) return { projected: unavailableFieldMapping("unsupported-schema-feature") };
  const projected = deriveSchemaFieldMapping(schema, sourceSpecification, direction, objectOpennessDefault);
  if (entry.messageComponent !== undefined && projected.reason === null) {
    const root = projected.rows.find(row => row.path === "$");
    if (projected.payloadNullable !== "no" || (root !== undefined && root.type !== "object" && !root.type.startsWith("map<string, "))) {
      return { projected: unavailableFieldMapping("trait-resolution-unavailable") };
    }
  }
  return { projected };
}

function unavailableFieldMapping(reason) {
  return { payloadNullable: null, rows: [], reason };
}

export function deriveSchemaFieldMapping(schema, sourceSpecification, direction, objectOpennessDefault) {
  if (proveEmpty([schema])) return unavailableFieldMapping("provably-empty-supported-schema");
  const rows = [];
  const requiredValue = direction === "SEND" ? "yes" : "always";
  const optionalValue = direction === "SEND" ? "no" : "optional";
  const rootNullable = matchSchema(null, schema) === true ? "yes" : "no";
  function append(node, path, requiredness) {
    const layout = fieldLayout(node);
    if (layout === null) return false;
    const fields = fieldFragments(node, direction, requiredness, sourceSpecification);
    if (fields === null) return false;
    const nullable = matchSchema(null, node) === true ? "yes" : "no";
    const constraints = fields.fragments.map(({ keyword, valueSource }) => ({ keyword, value: parseExactJson(valueSource) }));
    if (!constraintsCompatibleWithType(layout.type, nullable, constraints)
      || !constraintsSatisfiable(constraints, nullable) || /^(?: )| $/u.test(path)) return false;
    const openness = layout.openness ?? null;
    const defaultMatches = openness !== null && (objectOpennessDefault === "closed" && !openness.allowed
      || objectOpennessDefault === "open-any" && openness.allowed && openness.valueType === "any");
    const omitRoot = path === "$" && layout.type === "object" && layout.properties.size > 0
      && defaultMatches && fields.fragments.length === 0;
    if (!omitRoot) rows.push({ path, type: layout.type, requiredness, nullable, openness, ...fields });
    if (layout.item !== undefined && !append(layout.item, `${path}[]`, requiredValue)) return false;
    for (const [name, child] of layout.properties ?? []) {
      const childPath = path === "$" ? escapePathSegment(name) : `${path}.${escapePathSegment(name)}`;
      if (!append(child, childPath, node.required.includes(name) ? requiredValue : optionalValue)) return false;
    }
    if (layout.additional !== undefined) {
      const childPath = path === "$" && !layout.pureMap ? "{key}" : `${path}.{key}`;
      if (!append(layout.additional, childPath, requiredValue)) return false;
    }
    return true;
  }
  const normalized = normalizeSchemaFieldIntersection(schema);
  if (normalized === null || !append(normalized, "$", requiredValue)) return unavailableFieldMapping("exact-field-mapping-unavailable");
  return { payloadNullable: rootNullable, rows, reason: null };
}
