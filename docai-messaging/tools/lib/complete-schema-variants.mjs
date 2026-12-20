import { objectKeys, requireValue, uniqueStrings } from "./complete-corpus-contract.mjs";
import { equalExactJson } from "./json-value.mjs";
import { parseCompactJson } from "./validators/core-messages.mjs";

const nonemptyLine = value => typeof value === "string" && value.length > 0
  && !/[\r\n]/u.test(value) && Buffer.from(value, "utf8").toString("utf8") === value;
export const schemaValueDomains = ["null", "boolean", "string", "object", "array", "integer", "number"];

function validateSelector(value, kind) {
  requireValue(nonemptyLine(value), "invalid variant selector");
  if (kind === "tagged") {
    const parsed = parseCompactJson(value);
    requireValue(parsed !== null && !(parsed.value instanceof Map) && !Array.isArray(parsed.value)
      && (typeof parsed.value !== "string" || Buffer.from(parsed.value, "utf8").toString("utf8") === parsed.value),
    "tagged variant selector must be compact exact scalar JSON");
    return parsed.value;
  }
  requireValue(!value.startsWith(" ") && !value.endsWith(" ") && !value.includes(" = "),
    "invalid untagged variant label");
  return value;
}

function validateField(rule) {
  if (rule.kind === "tagged") {
    requireValue(typeof rule.field === "string" && /^[A-Za-z0-9_-]+$/u.test(rule.field),
      "finite tagged mapping requires a simple top-level discriminator name");
  }
}

export function validateVariantRule(rule) {
  requireValue(rule?.kind === "tagged" || rule?.kind === "untagged", "invalid variant rule kind");
  objectKeys(rule, rule.kind === "tagged" ? ["kind", "field", "branches"] : ["kind", "branches"], [], "variant rule");
  validateField(rule);
  requireValue(Array.isArray(rule.branches) && rule.branches.length >= 2, "variant rule requires two or more branches");
  return rule.branches.map(branch => {
    objectKeys(branch, ["selector", "exampleSource"], [], "variant rule branch");
    requireValue(typeof branch.exampleSource === "string", "variant branch example must be exact JSON source text");
    return validateSelector(branch.selector, rule.kind);
  });
}

export function validateVariantMapping(mapping, parseExample) {
  requireValue(mapping?.kind === "tagged" || mapping?.kind === "untagged", "invalid projected variant kind");
  objectKeys(mapping, mapping.kind === "tagged" ? ["keyword", "kind", "field", "branches"]
    : ["keyword", "kind", "branches"], [], "projected variant mapping");
  validateField(mapping);
  requireValue(["oneOf", "anyOf"].includes(mapping.keyword) && Array.isArray(mapping.branches)
    && mapping.branches.length >= 2, "invalid projected variant branches");
  for (const branch of mapping.branches) {
    objectKeys(branch, mapping.kind === "untagged" ? ["path", "selector", "exampleSource", "domains"]
      : ["path", "selector", "exampleSource"], [], "projected variant branch");
    requireValue(nonemptyLine(branch.path), "invalid projected variant branch path");
    requireValue(typeof branch.exampleSource === "string" && parseExample(branch.exampleSource).valid,
      "invalid projected variant example");
    validateSelector(branch.selector, mapping.kind);
    if (mapping.kind === "untagged") {
      uniqueStrings(branch.domains, "projected variant domains", { nonempty: true });
      requireValue(branch.domains.every(domain => schemaValueDomains.includes(domain)), "invalid projected variant domain");
    }
  }
}

export function intersectionClauses(schema) {
  return [schema, ...(schema.allOf ?? []).flatMap(intersectionClauses)];
}

function effectiveDomains(clauses, domainsForTypes) {
  if (clauses.some(clause => clause.boolean === false)) return [];
  return schemaValueDomains.filter(domain => clauses.every(clause =>
    clause.boolean === true || ((clause.types === null || Array.isArray(clause.types))
      && domainsForTypes(clause.types).includes(domain))));
}

function discriminatorMatches(clauses, domains, field, selector) {
  if (domains.length !== 1 || domains[0] !== "object"
    || !clauses.some(clause => clause.required?.includes(field))) return false;
  const definitions = clauses.flatMap(clause => clause.properties?.has(field)
    ? intersectionClauses(clause.properties.get(field)) : []);
  const valueSets = definitions.flatMap(definition => (definition.fragments ?? []).flatMap(fragment => {
    if (fragment.keyword === "const") return [[fragment.value]];
    if (fragment.keyword === "enum") return [fragment.value];
    return [];
  }));
  if (valueSets.length === 0) return false;
  // Every allowed tag must lie in the exact intersection of the finite value sets.
  const [firstSet, ...otherSets] = valueSets;
  const common = firstSet.filter(value => otherSets.every(set => set.some(candidate => equalExactJson(value, candidate))));
  return common.length > 0 && common.every(value => equalExactJson(value, selector));
}

export function proveVariantMapping(keyword, branches, rule, selectors, domainsForTypes, sharedSchema) {
  if (branches.length !== rule.branches.length) return null;
  if (selectors.some((selector, index) => selectors.slice(0, index).some(other => equalExactJson(selector, other)))) return null;
  const mapped = rule.branches.map((branch, index) => ({ path: `#/${keyword}/${index}`, ...branch }));
  const sharedClauses = intersectionClauses(sharedSchema);
  const clauses = branches.map(branch => [...sharedClauses, ...intersectionClauses(branch)]);
  const domains = clauses.map(branch => effectiveDomains(branch, domainsForTypes));
  if (rule.kind === "tagged") {
    if (!clauses.every((branch, index) => discriminatorMatches(branch, domains[index], rule.field, selectors[index]))) return null;
    return { keyword, kind: rule.kind, field: rule.field, branches: mapped };
  }
  if (domains.some((domain, index) => domain.length === 0
    || domains.slice(0, index).some(other => domain.some(type => other.includes(type))))) return null;
  return { keyword, kind: rule.kind, branches: mapped.map((branch, index) => ({ ...branch, domains: domains[index] })) };
}
