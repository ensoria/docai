import { objectKeys, requireValue, uniqueStrings } from "./complete-corpus-contract.mjs";
import { evaluatePublicationSafetySourceExpectations } from "./validators/core.mjs";

const mandatoryRoles = ["mandatory-structural-value", "mandatory-catalog-cell"];
const featureClasses = ["broker host", "channel name", "ACL name", "schema subject", "credential",
  "personal data", "regulated data", "source location"];
const valueClassifications = ["non-secret", "credential", "personal-data", "regulated-data"];

function singleLine(value) {
  return typeof value === "string" && value.length > 0 && value.trim() === value && !/[\p{Cc}\u2028\u2029]/u.test(value);
}

function scopeId(value) {
  return typeof value === "string" && /^[a-z][a-z0-9-]*$/u.test(value);
}

function containsWithheldValue(value, withheldValues) {
  return withheldValues.some(withheld => value.includes(withheld));
}

function validateScopedValue(input, fields, label) {
  objectKeys(input, ["value", "scope", ...fields], [], label);
  requireValue(singleLine(input.value) && scopeId(input.scope), `invalid ${label}`);
}

export function validatePublicationMetadataProjection(projected) {
  objectKeys(projected, ["outcome"], ["emittedValue", "markerReason", "reason", "coverage", "knowledge"],
    "publication metadata projection");
  // Even incorrect claims must be explicit one-line projections. The evaluator compares them to the derived result.
  requireValue(Object.values(projected).every(singleLine), "invalid publication metadata projection");
}

export function evaluatePublicationMetadataCase(entry) {
  objectKeys(entry, ["caseId", "factRole", "featureClass", "source", "distributionPolicy", "projected"],
    ["sourceLocation", "safeOverride"], "publication metadata case");
  const { caseId, factRole, featureClass, source, distributionPolicy, sourceLocation, safeOverride } = entry;
  const mandatory = mandatoryRoles.includes(factRole);
  requireValue((mandatory || factRole === "client-relevant-contract") && featureClasses.includes(featureClass),
    "invalid publication metadata role or feature class");
  validateScopedValue(source, ["classification"], "publication metadata source");
  requireValue(valueClassifications.includes(source.classification), "invalid publication metadata source classification");
  objectKeys(distributionPolicy, ["authorizedScopes"], [], "metadata distribution policy");
  const { authorizedScopes } = distributionPolicy;
  uniqueStrings(authorizedScopes, "metadata distribution scopes");
  requireValue(authorizedScopes.every(scopeId), "invalid metadata distribution scope");
  if (sourceLocation !== undefined) validateScopedValue(sourceLocation, [], "metadata source location");
  if (safeOverride !== undefined) {
    validateScopedValue(safeOverride, ["sourceAuthorized"], "metadata override");
    requireValue(typeof safeOverride.sourceAuthorized === "boolean", "invalid metadata override authority");
  }

  const allows = candidate => candidate !== undefined && authorizedScopes.includes(candidate.scope);
  const withheldValues = [sourceLocation, safeOverride].filter(value => value && !allows(value)).map(({ value }) => value);
  const sourceAllowed = source.classification === "non-secret" && allows(source)
    && !(mandatory && ["none", "unknown"].includes(source.value))
    && !containsWithheldValue(source.value, withheldValues);
  if (!sourceAllowed) withheldValues.push(source.value);
  const locationAllowed = allows(sourceLocation)
    && !containsWithheldValue(sourceLocation.value, withheldValues)
    && !containsWithheldValue(featureClass, withheldValues);
  const overrideAllowed = allows(safeOverride) && safeOverride.sourceAuthorized
    && !["none", "unknown"].includes(safeOverride.value)
    && !containsWithheldValue(safeOverride.value, withheldValues);
  requireValue(singleLine(caseId) && !containsWithheldValue(caseId, withheldValues),
    "publication metadata case ID must be publication-safe");

  const [{ caseId: evaluatedId, prohibitedOutputValues, ...projected }] = evaluatePublicationSafetySourceExpectations({
    cases: [{
      caseId, factRole,
      featureClass: mandatory ? undefined : featureClass,
      sourceValue: source.value,
      valueClassification: sourceAllowed ? "non-secret" : undefined,
      distributionPolicyAuthorized: sourceAllowed || (mandatory && overrideAllowed),
      publicationSafeLocation: !mandatory && locationAllowed ? sourceLocation.value : null,
      contractEquivalentSafeOverride: mandatory && overrideAllowed ? safeOverride.value : null,
      safeOverrideAuthorizedBySource: overrideAllowed
    }]
  });
  return { projected };
}
