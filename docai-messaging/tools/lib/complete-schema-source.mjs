import { compareExactJsonNumbers, equalExactJson, parseExactJson, proveNoExactMultipleInInterval } from "./json-value.mjs";
import { evaluateSchemaFieldSourceExpectations } from "./validators/core.mjs";
import { constraintsSatisfiable, satisfiesConstraints } from "./validators/core-messages.mjs";
import { objectKeys, requireValue } from "./complete-corpus-contract.mjs";
import { intersectionClauses, proveVariantMapping, schemaValueDomains, validateVariantMapping, validateVariantRule } from "./complete-schema-variants.mjs";
import { deriveSchemaFieldMapping } from "./complete-schema-fields.mjs";
import { resolveSchemaAnnotationRule } from "./complete-schema-annotation.mjs";
import { canonicalizeMediaType, formatPayloadRepresentationReplacement } from "./media-type.mjs";
import { validateDateTime, validateFullDate } from "./rfc3339-source-format.mjs";

const sourceVersions = new Set(["JSON Schema Draft 07", "AsyncAPI 3.0.0", "AsyncAPI 3.1.0"]);
const constraintGroups = new Map([
  ["number", ["minimum", "exclusiveMinimum", "maximum", "exclusiveMaximum", "multipleOf"]],
  ["string", ["minLength", "maxLength", "pattern"]],
  ["array", ["minItems", "maxItems", "uniqueItems"]],
  ["object", ["minProperties", "maxProperties"]]
]);
const constraintKeywords = new Set(["const", "enum", ...[...constraintGroups.values()].flat()]);
const standardAnnotations = new Set(["title", "description", "$comment", "$id", "examples", "default"]);
const unsupportedKeywords = new Set(["if", "then", "else", "not", "patternProperties", "propertyNames",
  "contains", "dependencies", "dependentRequired", "dependentSchemas", "unevaluatedProperties", "unevaluatedItems",
  "additionalItems"]);
const keywords = new Set(["type", "format", "properties", "required", "items", "additionalProperties",
  "definitions", "$ref", "$schema", "allOf", "oneOf", "anyOf", "discriminator",
  ...standardAnnotations, ...constraintKeywords, ...unsupportedKeywords]);
const outcomes = ["validated-example", "validated-variants", "illustrative-example", "replacement-unsupported",
  "localized-unsupported", "generation-failure"];
const identifier = value => typeof value === "string" && value.length > 0;
const utf8Text = value => Buffer.from(value, "utf8").toString("utf8") === value;
const singleLine = value => identifier(value) && value.trim() === value && !/[\r\n]/u.test(value)
  && utf8Text(value);
const asciiCompare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const pointer = (base, key) => `${base}/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`;
const schemaPointer = value => typeof value === "string" && (value === "#" || value.startsWith("#/"))
  && !/~(?![01])/u.test(value) && utf8Text(value);
const compareLocations = (left, right) =>
  asciiCompare(left.path, right.path) || asciiCompare(left.useSite ?? left.path, right.useSite ?? right.path)
    || asciiCompare(left.keyword, right.keyword);
const isExactNumber = value => value?.kind === "number";
const integerStep = parseExactJson("1");
const integerFormatBounds = new Map([
  ["int32", ["-2147483648", "2147483647"]],
  ["int64", ["-9223372036854775808", "9223372036854775807"]]
].map(([format, [minimum, maximum]]) => [format, [
  { keyword: "minimum", value: parseExactJson(minimum) },
  { keyword: "maximum", value: parseExactJson(maximum) }
]]));

export function validateSchemaRepresentationProjection(projected) {
  objectKeys(projected, ["outcome", "reason", "example", "issues"],
    ["unknown", "variantMapping", "annotations", "replacement"], "projected schema representation");
  requireValue(outcomes.includes(projected.outcome) && (projected.reason === null || identifier(projected.reason))
    && Array.isArray(projected.issues), "invalid projected schema outcome");
  if (projected.example !== null) {
    objectKeys(projected.example, ["origin", "valueSource"], [], "projected schema example");
    requireValue(["source", "synthetic"].includes(projected.example.origin)
      && typeof projected.example.valueSource === "string" && utf8Text(projected.example.valueSource),
      "invalid projected schema example");
  }
  for (const issue of projected.issues) {
    objectKeys(issue, ["path", "keyword", "reason", "placement"], ["useSite"], "projected schema issue");
    requireValue(identifier(issue.path) && identifier(issue.keyword) && identifier(issue.reason)
      && ["localized", "replacement", "unresolved"].includes(issue.placement), "invalid projected schema issue");
    if (issue.useSite !== undefined) {
      requireValue(schemaPointer(issue.useSite), "invalid projected schema use-site pointer");
    }
  }
  requireValue(projected.unknown === undefined || singleLine(projected.unknown), "invalid projected example unknown marker");
  requireValue(projected.replacement === undefined || singleLine(projected.replacement), "invalid projected schema replacement marker");
  if (projected.variantMapping !== undefined) validateVariantMapping(projected.variantMapping, sourceJson);
  if (projected.annotations !== undefined) {
    requireValue(Array.isArray(projected.annotations) && projected.annotations.length > 0, "invalid projected schema annotations");
    for (const annotation of projected.annotations) {
      objectKeys(annotation, ["path", "keyword", "ruleId", "ruleVersion"], ["useSite"], "projected schema annotation");
      requireValue(schemaPointer(annotation.path) && (annotation.useSite === undefined || schemaPointer(annotation.useSite))
        && [annotation.keyword, annotation.ruleId, annotation.ruleVersion].every(singleLine), "invalid projected schema annotation evidence");
    }
  }
}

function scalarStrings(value) {
  if (typeof value === "string") return utf8Text(value);
  if (Array.isArray(value)) return value.every(scalarStrings);
  if (value instanceof Map) return [...value].every(([key, child]) => utf8Text(key) && scalarStrings(child));
  return true;
}

function sourceJson(value) {
  try {
    const parsed = parseExactJson(value);
    return utf8Text(value) && scalarStrings(parsed) ? { valid: true, value: parsed } : { valid: false };
  } catch {
    return { valid: false };
  }
}

function schemaObject(value) {
  return value instanceof Map || typeof value === "boolean";
}

function validateFeatureShape(keyword, value, path) {
  let valid;
  if (["patternProperties", "dependentSchemas"].includes(keyword)) {
    valid = value instanceof Map && [...value.values()].every(schemaObject);
  } else if (["dependencies", "dependentRequired"].includes(keyword)) {
    valid = value instanceof Map && [...value.values()].every(dependency =>
      (Array.isArray(dependency) && dependency.every(name => typeof name === "string"))
      || (keyword === "dependencies" && schemaObject(dependency)));
  } else if (["oneOf", "anyOf"].includes(keyword)) {
    valid = Array.isArray(value) && value.length > 0 && value.every(schemaObject);
  } else if (keyword === "discriminator") {
    valid = identifier(value);
  } else {
    valid = schemaObject(value);
  }
  requireValue(valid, `invalid schema feature ${keyword} at ${path}`);
}

export function dataDomain(value) {
  if (value === null) return "null";
  if (value instanceof Map) return "object";
  if (Array.isArray(value)) return "array";
  if (isExactNumber(value)) return value.exponent >= 0n ? "integer" : "number";
  return typeof value;
}

function typeAllows(types, domain) {
  return types === null || types.includes(domain) || (domain === "integer" && types.includes("number"));
}

function applicableConstraints(fragments, domain) {
  const group = constraintGroups.get(domain === "integer" ? "number" : domain) ?? [];
  return fragments.filter(({ keyword, value }) => keyword === "const" || keyword === "enum"
    || (group.includes(keyword) && (keyword !== "uniqueItems" || value)));
}

function validateConstraint(keyword, value, path) {
  let valid = true;
  if (keyword === "enum") valid = Array.isArray(value) && value.length > 0;
  if (constraintGroups.get("number").includes(keyword)) {
    valid = isExactNumber(value) && (keyword !== "multipleOf" || value.sign > 0);
  }
  if (/^(?:min|max)(?:Length|Items|Properties)$/u.test(keyword)) {
    valid = isExactNumber(value) && value.sign >= 0 && value.exponent >= 0n;
  }
  if (keyword === "uniqueItems") valid = typeof value === "boolean";
  if (keyword === "pattern") {
    valid = typeof value === "string";
    if (valid) {
      try { new RegExp(value, "u"); } catch { valid = false; }
    }
  }
  requireValue(valid, `invalid schema constraint ${keyword} at ${path}`);
}

export function resolveReference(reference, root, componentDocument = false) {
  if (typeof reference !== "string" || !reference.startsWith("#")) return null;
  let fragment;
  try { fragment = decodeURIComponent(reference.slice(1)); } catch { return null; }
  if (fragment === "") return componentDocument ? null : { value: root, path: "#" };
  if (!fragment.startsWith("/") || /~(?![01])/u.test(fragment)) return null;
  const tokens = fragment.slice(1).split("/")
    .map(encoded => encoded.replaceAll("~1", "/").replaceAll("~0", "~"));
  let value = root;
  let path = "#";
  if (componentDocument) {
    if (tokens.length < 3 || tokens[0] !== "components" || tokens[1] !== "schemas") return null;
    const components = root.get("components");
    const schemas = components instanceof Map ? components.get("schemas") : null;
    if (!(schemas instanceof Map)) return null;
    const name = tokens[2];
    value = schemas.get(name);
    path = pointer("#/components/schemas", name);
    tokens.splice(0, 3);
    if (value instanceof Map && value.has("$id")) return null;
  }
  for (let index = 0; index < tokens.length; index += 1) {
    if (!(value instanceof Map) || (value !== root && value.has("$id"))) return null;
    const keyword = tokens[index];
    const child = value.get(keyword);
    path = pointer(path, keyword);
    if (["properties", "definitions"].includes(keyword) && child instanceof Map && index + 1 < tokens.length) {
      const key = tokens[++index];
      value = child.get(key);
      path = pointer(path, key);
    } else if (["allOf", "oneOf", "anyOf"].includes(keyword) && Array.isArray(child) && index + 1 < tokens.length) {
      const itemIndex = tokens[++index];
      if (!/^(?:0|[1-9][0-9]*)$/u.test(itemIndex)) return null;
      value = child[itemIndex];
      path = pointer(path, itemIndex);
    } else if (["items", "additionalProperties"].includes(keyword) && schemaObject(child)) {
      value = child;
    } else {
      return null;
    }
  }
  return schemaObject(value) ? { value, path } : null;
}

function recognizedFormat(format, sourceSpecification) {
  const [expected] = evaluateSchemaFieldSourceExpectations({ cases: [{
    caseId: "format", keyword: "format", sourceSpecification, valueSource: JSON.stringify(format)
  }] });
  return expected.requiredBehavior;
}

function inspectSchema(root, sourceSpecification, variantRule, selectors, annotationRule) {
  const issues = new Map();
  const annotations = new Map();
  const active = new Set();
  function issue(path, keyword, reason, placement = "replacement", useSite = path) {
    const item = { path, keyword, reason, placement, ...(path === useSite ? {} : { useSite }) };
    issues.set(JSON.stringify(item), item);
  }
  function read(schema, path, useSite = path) {
    requireValue(schemaObject(schema), `invalid subschema at ${path}`);
    if (typeof schema === "boolean") return { boolean: schema };

    const reportIssue = (keyword, reason, placement, ...segments) =>
      issue(segments.reduce(pointer, path), keyword, reason, placement, segments.reduce(pointer, useSite));
    const readChild = (child, ...segments) => read(child, segments.reduce(pointer, path), segments.reduce(pointer, useSite));
    active.add(schema);
    try {
      if (schema.has("$schema")) {
        const dialect = schema.get("$schema");
        requireValue(identifier(dialect), `invalid schema dialect at ${path}`);
        if (dialect !== "http://json-schema.org/draft-07/schema#") {
          reportIssue("$schema", "unsupported-schema-dialect");
          return {};
        }
      }
      if (schema.has("$ref")) {
        const reference = schema.get("$ref");
        requireValue(typeof reference === "string", `invalid schema reference at ${path}`);
        if (path !== "#" && schema.has("$id")) {
          reportIssue("$id", "nested-schema-resource", "unresolved");
          return {};
        }
        const target = resolveReference(reference, root);
        if (!target) reportIssue("$ref", "unresolved-schema-reference", "unresolved");
        else if (active.has(target.value)) reportIssue("$ref", "recursive-schema");
        else return read(target.value, target.path, useSite);
        return {};
      }
      if (schema.has("$id")) {
        requireValue(identifier(schema.get("$id")), `invalid schema ID at ${path}`);
        if (path !== "#") {
          reportIssue("$id", "nested-schema-resource", "unresolved");
          return {};
        }
      }
      for (const [keyword, value] of schema) {
        if (unsupportedKeywords.has(keyword)) {
          validateFeatureShape(keyword, value, path);
          reportIssue(keyword, "unsupported-schema-keyword");
        } else if (!keywords.has(keyword)) {
          if (annotationRule?.keyword !== keyword) reportIssue(keyword, "unknown-schema-keyword");
          else if (typeof value !== "string") reportIssue(keyword, "unproved-annotation-value");
          else {
            const annotation = { path, ...annotationRule, ...(path === useSite ? {} : { useSite }) };
            annotations.set(JSON.stringify(annotation), annotation);
          }
        }
      }
      const unionKeywords = ["oneOf", "anyOf"].filter(keyword => schema.has(keyword));
      const canProveUnion = path === "#" && variantRule !== undefined && unionKeywords.length === 1 && !schema.has("discriminator");
      for (const keyword of [...unionKeywords, "discriminator"]) {
        if (!schema.has(keyword)) continue;
        if (keyword === "discriminator" && sourceSpecification === "JSON Schema Draft 07") {
          reportIssue(keyword, "unknown-schema-keyword");
        } else {
          validateFeatureShape(keyword, schema.get(keyword), path);
          if (keyword === "discriminator" || !canProveUnion) {
            reportIssue(keyword, "exact-variant-mapping-unavailable", "unresolved");
          }
        }
      }
      const declaredType = schema.get("type");
      const types = schema.has("type") ? Array.isArray(declaredType) ? declaredType : [declaredType] : null;
      if (types !== null) {
        requireValue(types.length > 0 && types.every(type => schemaValueDomains.includes(type))
          && new Set(types).size === types.length, `invalid schema type at ${path}`);
        if (types.filter(type => type !== "null").length > 1) {
          reportIssue("type", "exact-variant-mapping-unavailable", "unresolved");
        }
      }
      const fragments = [];
      for (const [keyword, value] of schema) {
        if (!constraintKeywords.has(keyword)) continue;
        validateConstraint(keyword, value, path);
        fragments.push({ keyword, value });
      }
      let format = null;
      let formatAnnotation = null;
      if (schema.has("format")) {
        const value = schema.get("format");
        requireValue(typeof value === "string", `invalid format at ${path}`);
        const role = recognizedFormat(value, sourceSpecification);
        if (role === "localized-unsupported") reportIssue("format", "unrecognized-format", "localized");
        if (role === "constraint-catalog") format = value;
        if (role === "annotation-catalog") formatAnnotation = value;
      }
      const properties = new Map();
      if (schema.has("properties")) {
        const fields = schema.get("properties");
        requireValue(fields instanceof Map, `invalid schema properties at ${path}`);
        for (const [name, child] of fields) {
          if (name === "" || /[\r\n]/u.test(name)) {
            reportIssue("properties", "unrepresentable-field-name", "replacement", "properties", name);
          } else {
            properties.set(name, readChild(child, "properties", name));
          }
        }
      }
      const required = schema.has("required") ? schema.get("required") : [];
      requireValue(Array.isArray(required) && required.every(name => typeof name === "string")
        && new Set(required).size === required.length, `invalid required property list at ${path}`);
      let items = null;
      if (schema.has("items")) {
        const item = schema.get("items");
        if (Array.isArray(item)) {
          requireValue(item.length > 0 && item.every(schemaObject), `invalid tuple schema at ${path}`);
          reportIssue("items", "tuple-array");
        } else {
          items = readChild(item, "items");
        }
      }
      const additional = schema.has("additionalProperties")
        ? readChild(schema.get("additionalProperties"), "additionalProperties") : null;
      let allOf = [];
      if (schema.has("allOf")) {
        const branches = schema.get("allOf");
        requireValue(Array.isArray(branches) && branches.length > 0, `invalid allOf at ${path}`);
        allOf = branches.map((branch, index) => readChild(branch, "allOf", index));
      }
      let union = null;
      if (canProveUnion) {
        const [keyword] = unionKeywords;
        const branches = schema.get(keyword).map((branch, index) => readChild(branch, keyword, index));
        const shared = { types, fragments, format, formatAnnotation, defaultValue: schema.get("default"),
          properties, required, items, additional, allOf, union: null };
        let proof = null;
        if (issues.size === 0) {
          const nullMatches = matchSchema(null, shared) === true
            ? branches.filter(branch => matchSchema(null, branch) === true).length : 0;
          const nullable = (keyword === "oneOf" ? nullMatches === 1 : nullMatches > 0) ? "yes" : "no";
          proof = {
            intersectionEmpty: (left, right) => proveEmpty([shared, left, right]),
            canMapBranch: (branch, uniformRootNullability) => {
              const mapped = deriveSchemaFieldMapping({ ...shared, allOf: [...allOf, branch] },
                sourceSpecification, "SEND", null);
              // Keep the existing example-failure classification for an
              // impossible branch. Type-disjoint selection can distinguish null
              // by domain. The other proofs require uniform root nullability.
              return mapped.reason === "provably-empty-supported-schema"
                || (mapped.reason === null && (!uniformRootNullability
                  || mapped.rows.every(row => row.path !== "$" || row.nullable === nullable)));
            }
          };
        }
        const mapping = proveVariantMapping(keyword, branches, variantRule, selectors,
          branchTypes => schemaValueDomains.filter(domain => typeAllows(branchTypes, domain)), shared, proof);
        if (mapping === null) reportIssue(keyword, "exact-variant-mapping-unavailable", "unresolved");
        else union = { keyword, branches, mapping };
      }
      return { types, fragments, format, formatAnnotation, defaultValue: schema.get("default"),
        properties, required, items, additional, allOf, union };
    } finally {
      active.delete(schema);
    }
  }

  if (!sourceVersions.has(sourceSpecification)) {
    issue("#", "$schema", "unsupported-schema-dialect");
    return { schema: null, issues: [...issues.values()], annotations: [] };
  }
  const schema = read(root, "#");
  if (variantRule !== undefined && schema.union == null && issues.size === 0) {
    issue("#", "variantRule", "exact-variant-mapping-unavailable", "unresolved");
  }
  return { schema, issues: [...issues.values()].sort(compareLocations),
    annotations: [...annotations.values()].sort(compareLocations) };
}

function checkFormat(value, format, domain) {
  if (format === null) return true;
  const bounds = integerFormatBounds.get(format);
  if (bounds !== undefined) {
    if (domain !== "integer" && domain !== "number") return true;
    return domain === "integer" && satisfiesConstraints(value, bounds);
  }
  if (["float", "double"].includes(format)) return domain === "integer" || domain === "number" ? null : true;
  if (domain !== "string") return true;
  if (format === "date") return validateFullDate(value);
  if (format === "date-time") return validateDateTime(value);
  // Require canonical encoded text, including padding and zero pad bits.
  if (format === "byte") return Buffer.from(value, "base64").toString("base64") === value;
  // Binary needs an exact schema adapter mapping from strings to octets.
  return null;
}

function propertySchema(schema, name) {
  return schema.properties.get(name) ?? schema.additional;
}

export function matchSchema(value, schema) {
  if (typeof schema.boolean === "boolean") return schema.boolean;
  const domain = dataDomain(value);
  if (!typeAllows(schema.types, domain)
    || !satisfiesConstraints(value, applicableConstraints(schema.fragments, domain))) return false;
  let result = checkFormat(value, schema.format, domain);
  if (result === false) return false;
  const children = schema.allOf.map(branch => [value, branch]);
  if (domain === "object") {
    if (schema.required.some(name => !value.has(name))) return false;
    for (const [name, child] of value) {
      const definition = propertySchema(schema, name);
      if (definition !== null) children.push([child, definition]);
    }
  }
  if (domain === "array" && schema.items !== null) {
    for (const child of value) children.push([child, schema.items]);
  }
  for (const [child, definition] of children) {
    const match = matchSchema(child, definition);
    if (match === false) return false;
    if (match === null) result = null;
  }
  if (schema.union !== null) {
    const matches = schema.union.branches.map(branch => matchSchema(value, branch));
    const matched = matches.filter(match => match === true).length;
    if (schema.union.keyword === "oneOf" && matched > 1) return false;
    if (matched === 0) return matches.includes(null) ? null : false;
    if ((schema.union.keyword === "oneOf" || schema.union.mapping.overlapRule === "all-matching")
      && matches.includes(null)) return null;
  }
  return result;
}

function integerEndpoint(bound, direction) {
  const { value } = bound;
  if (value.exponent >= 0n) return bound;
  const digits = BigInt(value.coefficient.length) + value.exponent;
  const magnitude = digits <= 0n ? 0n : BigInt(value.coefficient.slice(0, Number(digits)));
  const truncated = magnitude * BigInt(value.sign);
  const rounded = value.sign === direction ? truncated + BigInt(direction) : truncated;
  return { value: parseExactJson(rounded.toString()), excluded: false };
}

function areAdjacentIntegers(lower, upper) {
  // Consecutive integers cannot both be multiples of ten. Step from the
  // endpoint whose coefficient already expresses the integer without scaling.
  if (lower.exponent === 0n) {
    const successor = BigInt(lower.coefficient) * BigInt(lower.sign) + 1n;
    return compareExactJsonNumbers(parseExactJson(successor.toString()), upper) === 0;
  }
  if (upper.exponent === 0n) {
    const predecessor = BigInt(upper.coefficient) * BigInt(upper.sign) - 1n;
    return compareExactJsonNumbers(lower, parseExactJson(predecessor.toString())) === 0;
  }
  return false;
}

function strongestNumericBound(fragments, inclusive, exclusive, direction) {
  let bound = null;
  for (const { keyword, value } of fragments) {
    if (keyword !== inclusive && keyword !== exclusive) continue;
    const excluded = keyword === exclusive;
    const comparison = bound === null ? direction : compareExactJsonNumbers(value, bound.value);
    if (comparison === direction || (comparison === 0 && excluded)) bound = { value, excluded };
  }
  return bound;
}

function hasEmptyNumericInterval(fragments, integersOnly) {
  let minimum = strongestNumericBound(fragments, "minimum", "exclusiveMinimum", 1);
  let maximum = strongestNumericBound(fragments, "maximum", "exclusiveMaximum", -1);
  if (minimum === null || maximum === null) return false;
  if (integersOnly) {
    minimum = integerEndpoint(minimum, 1);
    maximum = integerEndpoint(maximum, -1);
  }
  const comparison = compareExactJsonNumbers(minimum.value, maximum.value);
  if (comparison > 0 || (comparison === 0 && (minimum.excluded || maximum.excluded))) return true;
  if (integersOnly && minimum.excluded && maximum.excluded
    && areAdjacentIntegers(minimum.value, maximum.value)) return true;

  const divisors = fragments.filter(({ keyword }) => keyword === "multipleOf").map(({ value }) => value);
  if (divisors.length === 0) return false;
  if (integersOnly) divisors.push(integerStep);
  return proveNoExactMultipleInInterval(minimum, maximum, divisors);
}

function finiteCandidates(fragments) {
  const finite = fragments.find(({ keyword }) => keyword === "const" || keyword === "enum");
  if (finite === undefined) return null;
  return finite.keyword === "const" ? [finite.value] : finite.value;
}

function couldMatch(value, schemas) {
  return schemas.every(schema => matchSchema(value, schema) !== false);
}

function violatesCountBound(fragments, keyword, count, direction) {
  const exact = parseExactJson(String(count));
  return fragments.some(fragment => fragment.keyword === keyword
    && compareExactJsonNumbers(exact, fragment.value) === direction);
}

function hasEmptyObjectDomain(clauses, fragments) {
  const required = new Set(clauses.flatMap(clause => clause.required));
  if (violatesCountBound(fragments, "maxProperties", required.size, 1)) return true;
  const excludesProperty = name =>
    proveEmpty(clauses.map(clause => propertySchema(clause, name)).filter(schema => schema !== null));
  if ([...required].some(excludesProperty)) return true;
  if (!violatesCountBound(fragments, "minProperties", required.size, -1)) return false;

  // Unlisted names are all governed by the intersection of the additional
  // property schemas. If that intersection is empty, only named keys can count.
  const additional = clauses.map(clause => clause.additional).filter(schema => schema !== null);
  if (!proveEmpty(additional)) return false;
  const names = new Set(clauses.flatMap(clause => [...clause.properties.keys()]));
  let possible = required.size;
  for (const name of names) {
    if (required.has(name) || excludesProperty(name)) continue;
    possible += 1;
    if (!violatesCountBound(fragments, "minProperties", possible, -1)) return false;
  }
  return true;
}

function hasEmptyArrayDomain(clauses, fragments) {
  if (!violatesCountBound(fragments, "minItems", 0, -1)) return false;
  const items = clauses.map(clause => clause.items).filter(schema => schema !== null);
  const unique = fragments.some(fragment => fragment.keyword === "uniqueItems");
  if (!unique) return proveEmpty(items);
  const candidates = finiteCandidates(items.flatMap(intersectionClauses).flatMap(clause => clause.fragments ?? []));
  if (candidates === null) return proveEmpty(items);
  const possible = [];
  for (const candidate of candidates) {
    if (possible.some(value => equalExactJson(value, candidate)) || !couldMatch(candidate, items)) continue;
    possible.push(candidate);
    if (!violatesCountBound(fragments, "minItems", possible.length, -1)) return false;
  }
  return true;
}

export function proveEmpty(schemas) {
  const clauses = schemas.flatMap(intersectionClauses).filter(clause => clause.boolean !== true);
  if (clauses.length === 0) return false;
  if (clauses.some(clause => clause.boolean === false)) return true;
  const fragments = clauses.flatMap(clause => clause.fragments);
  const candidates = finiteCandidates(fragments);
  if (candidates !== null) return candidates.every(value => !couldMatch(value, schemas));
  const formatBounds = clauses.flatMap(clause => integerFormatBounds.get(clause.format) ?? []);
  return schemaValueDomains.every(domain => {
    if (clauses.some(clause => !typeAllows(clause.types, domain))) return true;
    // The number domain here contains only non-integers.
    if (domain === "number" && formatBounds.length > 0) return true;
    const applicable = applicableConstraints(fragments, domain);
    if (domain === "integer") return hasEmptyNumericInterval([...applicable, ...formatBounds], true);
    if (domain === "number") return hasEmptyNumericInterval(applicable, false);
    if (applicable.some((left, index) => applicable.slice(index + 1).some(right =>
      left.keyword !== right.keyword && !constraintsSatisfiable([left, right], "no")))) return true;
    if (domain === "object") return hasEmptyObjectDomain(clauses, applicable);
    return domain === "array" && hasEmptyArrayDomain(clauses, applicable);
  });
}

export function inspectSchemaFieldMappingSource(schemaSource, sourceSpecification) {
  const input = sourceJson(schemaSource);
  requireValue(input.valid && schemaObject(input.value), "schema source must be an exact JSON schema object or boolean");
  return inspectSchema(input.value, sourceSpecification);
}

function readExample(text, schema) {
  if (text === undefined) return false;
  const decoded = sourceJson(text);
  return decoded.valid ? matchSchema(decoded.value, schema) : false;
}

function validateReplacementContext(context) {
  if (context === undefined) return;
  objectKeys(context, ["messageName", "mediaType", "sourceLocation"], [], "schema replacement context");
  requireValue(typeof context.messageName === "string" && /^[A-Za-z0-9._-]+$/u.test(context.messageName),
    "invalid replacement message name");
  requireValue(singleLine(context.mediaType) && canonicalizeMediaType(context.mediaType) === context.mediaType,
    "invalid canonical replacement media type");
  requireValue(context.sourceLocation === null || singleLine(context.sourceLocation), "invalid publication-safe source location");
}

const replacementFeature = new Map([
  ["tuple-array", "tuple array"],
  ["recursive-schema", "recursive schema"],
  ["unknown-schema-keyword", "unregistered schema keyword"],
  ["unsupported-schema-dialect", "unregistered schema dialect"],
  ["unrepresentable-field-name", "unrepresentable field name"],
  ["unproved-annotation-value", "unproved annotation value"],
  ["provably-empty-supported-schema", "effective supported schema permits no valid decoded instance"]
]);

export function evaluateSchemaRepresentationCase(entry, { docaiMessagingVersion } = {}) {
  objectKeys(entry, ["caseId", "sourceSpecification", "schemaSource", "capabilities", "projected"],
    ["sourceExample", "sourceExampleClaimedValid", "syntheticExample", "missingBusinessInput", "variantRule", "annotationRule",
      "replacementContext"], "schema representation case");
  const { sourceSpecification, schemaSource, capabilities, sourceExample, syntheticExample, missingBusinessInput, variantRule } = entry;
  requireValue(identifier(sourceSpecification) && typeof schemaSource === "string", "invalid schema representation source");
  objectKeys(capabilities, ["produceExample", "validateExample"], [], "schema example capabilities");
  requireValue(Object.values(capabilities).every(value => typeof value === "boolean"), "schema example capabilities must be boolean");
  requireValue([sourceExample, syntheticExample].every(value => value === undefined || typeof value === "string"),
    "schema example must be exact JSON source text");
  requireValue(entry.sourceExampleClaimedValid === undefined
    || (typeof entry.sourceExampleClaimedValid === "boolean" && sourceExample !== undefined),
  "a source example validity claim requires a source example");
  requireValue(missingBusinessInput === undefined || singleLine(missingBusinessInput), "invalid missing business input");
  validateReplacementContext(entry.replacementContext);
  const input = sourceJson(schemaSource);
  requireValue(input.valid && schemaObject(input.value), "schema source must be an exact JSON schema object or boolean");
  const selectors = variantRule === undefined ? null : validateVariantRule(variantRule);
  const annotationRule = resolveSchemaAnnotationRule(entry.annotationRule, sourceSpecification, docaiMessagingVersion);
  const { schema, issues, annotations } = inspectSchema(input.value, sourceSpecification, variantRule, selectors, annotationRule);
  let variantMapping;
  const result = (outcome, reason, example = null, replacement) => ({ projected: { outcome, reason, example, issues,
    ...(annotations.length === 0 ? {} : { annotations }),
    ...(variantMapping === undefined ? {} : { variantMapping }),
    ...(replacement === undefined ? {} : { replacement }) } });
  function replacementResult(reason, blockingIssues) {
    const context = entry.replacementContext;
    if (context === undefined) return result("replacement-unsupported", reason);
    if (context.sourceLocation === null) return result("generation-failure", "publication-safe-source-location-unavailable");
    const descriptions = blockingIssues.map(issue => issue.reason === "unsupported-schema-keyword"
      ? `schema keyword ${issue.keyword}` : replacementFeature.get(issue.reason));
    if (descriptions.length === 0) descriptions.push(replacementFeature.get(reason));
    requireValue(descriptions.every(Boolean), "missing publication-safe replacement feature wording");
    const replacement = formatPayloadRepresentationReplacement(context.messageName, context.mediaType,
      `${[...new Set(descriptions)].join(", ")} at ${context.sourceLocation}`);
    return result("replacement-unsupported", reason, null, replacement);
  }
  if (issues.length > 0) {
    const blockingIssues = issues.filter(item => item.placement === "replacement");
    if (blockingIssues.length > 0) return replacementResult("unsupported-schema-feature", blockingIssues);
    if (issues.some(item => item.placement === "unresolved")) {
      const referenceUnavailable = issues.some(item => item.placement === "unresolved" && ["$ref", "$id"].includes(item.keyword));
      return result("generation-failure", referenceUnavailable
        ? "schema-reference-resolution-unavailable" : "exact-variant-mapping-unavailable");
    }
    return result("localized-unsupported", "unrecognized-format");
  }
  if (proveEmpty([schema])) {
    return entry.sourceExampleClaimedValid
      ? result("generation-failure", "authoritative-conflict")
      : replacementResult("provably-empty-supported-schema", []);
  }
  if (!capabilities.validateExample) return result("generation-failure", "example-validation-unavailable");
  if (schema.union != null) {
    const mapping = schema.union.mapping;
    const matches = mapping.branches.map(({ exampleSource }, index) => {
      const decoded = sourceJson(exampleSource);
      if (!decoded.valid) return { valid: false };
      const branchMatch = matchSchema(decoded.value, schema.union.branches[index]);
      const valid = branchMatch === true ? matchSchema(decoded.value, schema) : branchMatch;
      if (valid !== true || mapping.overlapRule === undefined) return { valid };
      const matchingSelectors = mapping.branches.filter((_, branchIndex) =>
        matchSchema(decoded.value, schema.union.branches[branchIndex]) === true).map(branch => branch.selector);
      return { valid, matchingSelectors };
    });
    if (matches.some(match => match.valid === false)) return result("generation-failure", "no-constraint-valid-variant-example");
    if (matches.some(match => match.valid === null)) return result("generation-failure", "example-validation-unavailable");
    variantMapping = mapping.overlapRule === undefined ? mapping : { ...mapping,
      branches: mapping.branches.map((branch, index) => ({ ...branch, matchingSelectors: matches[index].matchingSelectors })) };
    if (sourceExample === undefined && syntheticExample === undefined && missingBusinessInput === undefined) {
      return result("validated-variants", null);
    }
  }
  const sourceMatch = readExample(sourceExample, schema);
  if (sourceMatch === false && entry.sourceExampleClaimedValid) return result("generation-failure", "authoritative-conflict");
  if (sourceMatch === true) return result("validated-example", null, { origin: "source", valueSource: sourceExample });
  if (!capabilities.produceExample) {
    return result("generation-failure", sourceMatch === null ? "example-validation-unavailable" : "example-production-unavailable");
  }
  const syntheticMatch = readExample(syntheticExample, schema);
  if (syntheticMatch !== true) {
    return result("generation-failure", sourceMatch === null || syntheticMatch === null
      ? "example-validation-unavailable" : "no-constraint-valid-example");
  }
  const example = { origin: "synthetic", valueSource: syntheticExample };
  if (missingBusinessInput === undefined) return result("validated-example", null, example);
  const illustrative = result("illustrative-example", "missing-business-values", example);
  illustrative.projected.unknown = `**unknown**: valid example values require ${missingBusinessInput}`;
  return illustrative;
}
