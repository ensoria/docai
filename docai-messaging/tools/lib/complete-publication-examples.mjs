import { objectKeys, requireValue, uniqueStrings } from "./complete-corpus-contract.mjs";
import { evaluateSchemaRepresentationCase } from "./complete-schema-source.mjs";
import { equalExactJson, parseExactJson } from "./json-value.mjs";

const exampleClassifications = [
  "non-secret", "credential", "personal-data", "regulated-data", "confidential-production"
];

function validateCandidate(candidate) {
  if (candidate === undefined) return;
  objectKeys(candidate, ["valueSource", "scope", "classification"], [], "publication example candidate");
  requireValue(typeof candidate.valueSource === "string"
    && typeof candidate.scope === "string" && /^[a-z][a-z0-9-]*$/u.test(candidate.scope)
    && exampleClassifications.includes(candidate.classification), "invalid publication example candidate");
}

function matchesExample(left, right) {
  if (left === right) return true;
  try {
    return equalExactJson(parseExactJson(left), parseExactJson(right));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return false;
  }
}

function containsProtectedString(value, protectedStrings) {
  if (typeof value === "string") return protectedStrings.some(protectedValue => value.includes(protectedValue));
  if (Array.isArray(value)) return value.some(member => containsProtectedString(member, protectedStrings));
  if (value instanceof Map) {
    return [...value].some(([key, member]) => containsProtectedString(key, protectedStrings)
      || containsProtectedString(member, protectedStrings));
  }
  return false;
}

function jsonSourceContainsProtectedString(text, protectedStrings) {
  if (typeof text !== "string" || protectedStrings.length === 0) return false;
  if (containsProtectedString(text, protectedStrings)) return true;
  try {
    return containsProtectedString(parseExactJson(text), protectedStrings);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return false;
  }
}

export function evaluatePublicationExampleCase(entry, context) {
  objectKeys(entry, ["caseId", "sourceSpecification", "schemaSource", "capabilities", "distributionPolicy", "projected"],
    ["sourceExample", "syntheticExample", "missingBusinessInput"], "publication example case");
  const { distributionPolicy, sourceExample, syntheticExample, ...schemaCase } = entry;
  objectKeys(distributionPolicy, ["authorizedExampleScopes"], ["protectedStrings"], "example distribution policy");
  const { authorizedExampleScopes, protectedStrings = [] } = distributionPolicy;
  uniqueStrings(authorizedExampleScopes, "publication example scopes");
  uniqueStrings(protectedStrings, "protected example strings");
  requireValue(authorizedExampleScopes.every(scope => /^[a-z][a-z0-9-]*$/u.test(scope)),
    "invalid example distribution scope");
  validateCandidate(sourceExample);
  validateCandidate(syntheticExample);
  requireValue(!containsProtectedString(entry.caseId, protectedStrings),
    "example case ID must be publication-safe");
  requireValue(!jsonSourceContainsProtectedString(entry.schemaSource, protectedStrings),
    "example schema must be publication-safe");
  requireValue(!containsProtectedString(entry.missingBusinessInput, protectedStrings),
    "example business input label must be publication-safe");

  const prohibitedCandidates = [sourceExample, syntheticExample].filter(candidate =>
    candidate !== undefined && candidate.classification !== "non-secret");
  const matchesProhibitedValue = value => prohibitedCandidates.some(candidate => matchesExample(candidate.valueSource, value));
  const isAuthorized = candidate => candidate?.classification === "non-secret"
    && authorizedExampleScopes.includes(candidate.scope)
    && !jsonSourceContainsProtectedString(candidate.valueSource, protectedStrings)
    && !matchesProhibitedValue(candidate.valueSource);
  const sourceAllowed = isAuthorized(sourceExample);
  const syntheticAllowed = isAuthorized(syntheticExample);
  const { projected } = evaluateSchemaRepresentationCase({
    ...schemaCase,
    ...(sourceAllowed ? { sourceExample: sourceExample.valueSource } : {}),
    ...(syntheticAllowed ? { syntheticExample: syntheticExample.valueSource } : {})
  }, context);
  const claimed = entry.projected.example;
  const unsafeClaim = claimed !== null && (matchesProhibitedValue(claimed.valueSource)
    || jsonSourceContainsProtectedString(claimed.valueSource, protectedStrings)
    || (claimed.origin === "source" ? !sourceAllowed : !syntheticAllowed));
  return { projected, mismatchRule: unsafeClaim ? "DM-TRUST-003" : "DM-MSG-005" };
}
