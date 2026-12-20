import { objectKeys, requireValue } from "./complete-corpus-contract.mjs";
import { parseExactJson } from "./json-value.mjs";
import { evaluateSchemaRepresentationCase } from "./complete-schema-source.mjs";

const componentName = /^[A-Za-z0-9._-]+$/u;
const nativeVersions = ["AsyncAPI 3.0.0", "AsyncAPI 3.1.0"];

function exactSource(value) {
  if (value instanceof Map) {
    return `{${[...value].map(([name, child]) => `${JSON.stringify(name)}:${exactSource(child)}`).join(",")}}`;
  }
  if (Array.isArray(value)) return `[${value.map(exactSource).join(",")}]`;
  if (value?.kind === "number") {
    const sign = value.sign < 0 ? "-" : "";
    return `${sign}${value.coefficient}e${value.exponent}`;
  }
  return JSON.stringify(value);
}

function inheritedName(reference) {
  if (typeof reference !== "string" || !reference.startsWith("#")) return null;
  try {
    const match = /^\/components\/schemas\/([A-Za-z0-9._-]+)$/u.exec(decodeURIComponent(reference.slice(1)));
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function allOfItems(schema) {
  if (!(schema instanceof Map)) return [];
  const items = schema.get("allOf");
  return Array.isArray(items) ? items : [];
}

function inheritedNames(schema) {
  if (!(schema instanceof Map)) return [];
  if (schema.has("$ref")) return [inheritedName(schema.get("$ref"))];
  return allOfItems(schema).flatMap(inheritedNames);
}

function directClauses(schema) {
  if (!(schema instanceof Map) || schema.has("$ref")) return [];
  return [schema, ...allOfItems(schema).flatMap(directClauses)];
}

function overriddenTag(schema, field, name) {
  const valueSets = directClauses(schema).flatMap(clause =>
    directClauses(clause.get("properties")?.get?.(field)).flatMap(property => {
      const sets = [];
      if (property.has("const")) sets.push([property.get("const")]);
      if (property.has("enum")) sets.push(property.get("enum"));
      return sets;
    }));
  if (valueSets.length === 0) return name;
  if (!valueSets.every(set => Array.isArray(set) && set.every(value => typeof value === "string"))) return null;
  const [first, ...rest] = valueSets;
  const values = [...new Set(first.filter(value => rest.every(set => set.includes(value))))];
  return values.length === 1 ? values[0] : null;
}

function failure(reason) {
  return { projected: { outcome: "generation-failure", reason, example: null, issues: [] } };
}

export function evaluateNativeDiscriminatorCase(entry, context) {
  objectKeys(entry, ["caseId", "sourceSpecification", "schemasSource", "baseSchema", "examples", "capabilities", "projected"],
    [], "native discriminator case");
  const { caseId, sourceSpecification, schemasSource, baseSchema, examples, capabilities } = entry;
  requireValue(nativeVersions.includes(sourceSpecification) && typeof schemasSource === "string"
    && typeof baseSchema === "string" && componentName.test(baseSchema), "invalid native discriminator source");
  objectKeys(capabilities, ["produceExample", "validateExample"], [], "native discriminator capabilities");
  requireValue(Object.values(capabilities).every(value => typeof value === "boolean"), "invalid native discriminator capabilities");
  const schemas = parseExactJson(schemasSource);
  requireValue(schemas instanceof Map && [...schemas].every(([name, schema]) =>
    componentName.test(name) && (schema instanceof Map || typeof schema === "boolean")),
  "invalid named schema catalog");
  objectKeys(examples, [], [...schemas.keys()], "native discriminator examples");
  requireValue(Object.values(examples).every(value => typeof value === "string"), "invalid native discriminator example");
  // Catalog aliases require identity resolution before a complete inheritance family can be proved.
  if ([...schemas.values()].some(schema => schema instanceof Map && schema.has("$ref"))) {
    return failure("schema-reference-resolution-unavailable");
  }
  const base = schemas.get(baseSchema);
  const field = base instanceof Map ? base.get("discriminator") : undefined;
  if (typeof field !== "string" || !/^[A-Za-z0-9_-]+$/u.test(field) || !base.get("properties")?.has?.(field)
    || !Array.isArray(base.get("required")) || !base.get("required").includes(field)) {
    return failure("exact-variant-mapping-unavailable");
  }

  const parents = new Map([...schemas].map(([name, schema]) => [name, inheritedNames(schema)]));
  const ancestors = new Map();
  function visit(name, active) {
    if (ancestors.has(name)) return ancestors.get(name);
    if (!parents.has(name) || active.has(name)) return null;
    const next = new Set([...active, name]);
    const result = new Set();
    for (const parent of parents.get(name)) {
      const inherited = visit(parent, next);
      if (inherited === null) return null;
      result.add(parent);
      for (const ancestor of inherited) result.add(ancestor);
    }
    ancestors.set(name, result);
    return result;
  }
  if ([...schemas.keys()].some(name => visit(name, new Set()) === null)) {
    return failure("schema-reference-resolution-unavailable");
  }
  const members = [...schemas.keys()].filter(name => name === baseSchema || ancestors.get(name).has(baseSchema)).sort();
  if (members.length < 2) return failure("exact-variant-mapping-unavailable");

  const tags = members.map(name => name === baseSchema ? name : overriddenTag(schemas.get(name), field, name));
  if (tags.includes(null) || new Set(tags).size !== tags.length) return failure("exact-variant-mapping-unavailable");
  if (members.some(name => !Object.hasOwn(examples, name))) return failure("no-constraint-valid-variant-example");

  function expand(schema, name) {
    if (!(schema instanceof Map)) return schema;
    if (schema.has("$ref")) {
      const parent = inheritedName(schema.get("$ref"));
      return expand(schemas.get(parent), parent);
    }
    const result = new Map(schema);
    if (name === baseSchema && schema === base) result.delete("discriminator");
    if (Array.isArray(result.get("allOf"))) {
      result.set("allOf", allOfItems(schema).map(child => expand(child, name)));
    }
    return result;
  }
  const branches = members.map((name, index) => {
    const tag = new Map([["properties", new Map([[field, new Map([["const", tags[index]]])]])]]);
    return new Map([["allOf", [expand(schemas.get(name), name), tag]]]);
  });
  const variantRule = { kind: "tagged", field, branches: members.map((name, index) => ({
    selector: JSON.stringify(tags[index]), exampleSource: examples[name]
  })) };
  const { projected } = evaluateSchemaRepresentationCase({
    caseId, sourceSpecification, capabilities, variantRule,
    schemaSource: exactSource(new Map([["oneOf", branches]])), projected: entry.projected
  }, context);
  if (projected.variantMapping !== undefined) {
    projected.variantMapping.branches.forEach((branch, index) => { branch.path = `#/components/schemas/${members[index]}`; });
  }
  return { projected };
}
