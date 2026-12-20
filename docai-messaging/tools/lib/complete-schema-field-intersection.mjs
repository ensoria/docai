import { commonExactMultiple, compareExactJsonNumbers, equalExactJson } from "./json-value.mjs";
import { matchSchema } from "./complete-schema-source.mjs";
import { intersectionClauses, schemaValueDomains } from "./complete-schema-variants.mjs";

const lowerBounds = new Set(["minimum", "exclusiveMinimum", "minLength", "minItems", "minProperties"]);
const upperBounds = new Set(["maximum", "exclusiveMaximum", "maxLength", "maxItems", "maxProperties"]);

function intersectTypes(clauses) {
  const declared = clauses.filter(clause => clause.types !== null);
  if (declared.length === 0) return null;
  const domains = schemaValueDomains.filter(domain => declared.every(({ types }) =>
    types.includes(domain) || (domain === "integer" && types.includes("number"))));
  // JSON Schema's number type already includes the integer domain.
  return domains.filter(domain => domain !== "integer" || !domains.includes("number"));
}

function intersectFragments(clauses) {
  const values = new Map();
  for (const { keyword, value } of clauses.flatMap(clause => clause.fragments)) {
    if (!values.has(keyword)) {
      values.set(keyword, value);
      continue;
    }
    const previous = values.get(keyword);
    if (equalExactJson(previous, value)) continue;
    if (lowerBounds.has(keyword) || upperBounds.has(keyword)) {
      const comparison = compareExactJsonNumbers(value, previous);
      if (comparison === (lowerBounds.has(keyword) ? 1 : -1)) values.set(keyword, value);
    } else if (keyword === "enum") {
      const common = previous.filter(candidate => value.some(other => equalExactJson(candidate, other)));
      if (common.length === 0) return null;
      values.set(keyword, common);
    } else if (keyword === "multipleOf") {
      values.set(keyword, commonExactMultiple(previous, value));
    } else if (keyword === "uniqueItems") {
      values.set(keyword, previous || value);
    } else {
      // A single canonical fragment cannot encode arbitrary distinct patterns
      // or conflicting constants without a separate equivalence proof.
      return null;
    }
  }
  return [...values].map(([keyword, value]) => ({ keyword, value }));
}

function sameAnnotation(clauses, key, absent) {
  const values = clauses.map(clause => clause[key]).filter(value => value !== absent);
  return { compatible: values.every(value => equalExactJson(value, values[0])),
    value: values.length === 0 ? absent : values[0] };
}

function intersectChildren(clauses) {
  const properties = new Map();
  const required = [...new Set(clauses.flatMap(clause => clause.required))];
  const names = new Set([...clauses.flatMap(clause => [...clause.properties.keys()]), ...required]);
  for (const name of names) {
    // Each additionalProperties applies only to keys absent from that same
    // clause's properties, even if another clause declares the key.
    const definitions = clauses.map(clause => clause.properties.get(name) ?? clause.additional)
      .filter(schema => schema !== null);
    const child = intersectSchemas(definitions);
    if (child === null) return null;
    properties.set(name, child);
  }
  const additional = intersectOptionalChildren(clauses.map(clause => clause.additional));
  const items = intersectOptionalChildren(clauses.map(clause => clause.items));
  if (!additional.compatible || !items.compatible) return null;
  return { properties, required, additional: additional.value, items: items.value };
}

function intersectOptionalChildren(children) {
  const defined = children.filter(child => child !== null);
  if (defined.length === 0) return { compatible: true, value: null };
  const value = intersectSchemas(defined);
  return { compatible: value !== null, value };
}

function intersectSchemas(schemas) {
  const clauses = schemas.flatMap(intersectionClauses).filter(clause => clause.boolean !== true);
  if (clauses.length === 0) return { boolean: true };
  if (clauses.some(clause => clause.boolean === false)) return { boolean: false };
  if (clauses.some(clause => clause.union !== null)) return null;

  const types = intersectTypes(clauses);
  if (types?.length === 0) return { boolean: false };
  const fragments = intersectFragments(clauses);
  const format = sameAnnotation(clauses, "format", null);
  const formatAnnotation = sameAnnotation(clauses, "formatAnnotation", null);
  const defaultValue = sameAnnotation(clauses, "defaultValue", undefined);
  if (fragments === null || !format.compatible || !formatAnnotation.compatible || !defaultValue.compatible
    || (format.value !== null && formatAnnotation.value !== null)) return null;
  if (clauses.length > 1) {
    const enumeration = fragments.find(fragment => fragment.keyword === "enum");
    if (enumeration !== undefined) {
      enumeration.value = enumeration.value.filter(value => schemas.every(schema => matchSchema(value, schema) !== false));
      if (enumeration.value.length === 0) return { boolean: false };
    }
  }
  const children = intersectChildren(clauses);
  if (children === null) return null;
  return { types, fragments, format: format.value, formatAnnotation: formatAnnotation.value,
    defaultValue: defaultValue.value, ...children, allOf: [], union: null };
}

export function normalizeSchemaFieldIntersection(schema) {
  return intersectSchemas([schema]);
}
