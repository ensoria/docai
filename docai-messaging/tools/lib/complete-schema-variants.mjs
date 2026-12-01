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

function discriminatorMatches(branch, field, selector) {
  if (branch.types?.length !== 1 || branch.types[0] !== "object" || !branch.required.includes(field)) return false;
  const definition = branch.properties.get(field);
  const exact = definition?.fragments?.find(fragment => fragment.keyword === "const");
  return exact !== undefined && equalExactJson(exact.value, selector);
}

export function proveVariantMapping(keyword, branches, rule, selectors, domainsForTypes) {
  if (branches.length !== rule.branches.length) return null;
  if (selectors.some((selector, index) => selectors.slice(0, index).some(other => equalExactJson(selector, other)))) return null;
  const mapped = rule.branches.map((branch, index) => ({ path: `#/${keyword}/${index}`, ...branch }));
  if (rule.kind === "tagged") {
    if (!branches.every((branch, index) => discriminatorMatches(branch, rule.field, selectors[index]))) return null;
    return { keyword, kind: rule.kind, field: rule.field, branches: mapped };
  }
  const domains = branches.map(branch => Array.isArray(branch.types) ? domainsForTypes(branch.types) : []);
  if (domains.some((domain, index) => domain.length === 0
    || domains.slice(0, index).some(other => domain.some(type => other.includes(type))))) return null;
  return { keyword, kind: rule.kind, branches: mapped.map((branch, index) => ({ ...branch, domains: domains[index] })) };
}
