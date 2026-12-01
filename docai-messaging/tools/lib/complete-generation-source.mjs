import { objectKeys, requireValue, uniqueStrings } from "./complete-corpus-contract.mjs";
import { equalExactJson, parseExactJson } from "./json-value.mjs";
import { canonicalizeMediaType } from "./media-type.mjs";
import { validateSentenceLine } from "./sentence.mjs";

const utf8Text = value => typeof value === "string" && Buffer.from(value, "utf8").toString("utf8") === value;
const singleLine = value => utf8Text(value) && value.length > 0 && value.trim() === value && !/[\r\n]/u.test(value);
const nullableText = value => value === null || utf8Text(value);
const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const validSourceId = value => typeof value === "string" && value !== "all" && /^[A-Za-z0-9._-]+$/u.test(value);

function parsePrecedenceValue(valueSource, label) {
  requireValue(utf8Text(valueSource), `${label} must be exact JSON source text`);
  try {
    return parseExactJson(valueSource);
  } catch {
    requireValue(false, `invalid ${label}`);
  }
}

export function validateInputPrecedenceProjection(projected) {
  objectKeys(projected, ["outcome", "reason", "sourceIds", "valueSource"], [], "projected precedence fact");
  uniqueStrings(projected.sourceIds, "projected precedence source IDs");
  requireValue(projected.sourceIds.every(validSourceId)
    && ["resolved", "none", "unknown", "generation-failure"].includes(projected.outcome)
    && nullableText(projected.reason) && nullableText(projected.valueSource), "invalid projected precedence result");
  if (projected.valueSource !== null) parsePrecedenceValue(projected.valueSource, "projected precedence JSON");
}

export function evaluateInputPrecedenceCase(entry) {
  objectKeys(entry, ["caseId", "factDomain", "precedence", "inputs", "projected"], [], "input precedence case");
  requireValue(singleLine(entry.factDomain) && entry.precedence !== null && typeof entry.precedence === "object"
    && !Array.isArray(entry.precedence), "invalid fact-domain precedence mapping");
  const domains = new Map();
  let ambiguous = false;
  for (const [domain, tiers] of Object.entries(entry.precedence)) {
    requireValue(singleLine(domain) && Array.isArray(tiers) && tiers.length > 0, "invalid fact-domain priority tiers");
    const ranks = new Map();
    for (const [rank, tier] of tiers.entries()) {
      requireValue(Array.isArray(tier) && tier.length > 0 && tier.every(singleLine), "invalid priority tier");
      for (const inputClass of tier) {
        if (ranks.has(inputClass)) ambiguous = true;
        ranks.set(inputClass, rank);
      }
    }
    domains.set(domain, ranks);
  }

  requireValue(Array.isArray(entry.inputs), "authoritative inputs must be an array");
  uniqueStrings(entry.inputs.map(input => input?.sourceId), "authoritative source IDs");
  const inputs = entry.inputs.map(input => {
    objectKeys(input, ["sourceId", "inputClass"], ["valueSource", "knownAbsent"], "authoritative input");
    requireValue(validSourceId(input.sourceId) && singleLine(input.inputClass), "invalid authoritative source identity");
    requireValue(input.knownAbsent === undefined || (input.knownAbsent === true && input.valueSource === undefined),
      "known absence cannot also carry a source value");
    if (input.valueSource === undefined) return input;
    return { ...input, value: parsePrecedenceValue(input.valueSource, "authoritative JSON source value") };
  });
  const result = (outcome, reason, sourceIds = [], valueSource = null) => ({
    projected: { outcome, reason, sourceIds, valueSource }
  });
  const ranks = domains.get(entry.factDomain);
  if (ambiguous || ranks === undefined || inputs.some(input => !ranks.has(input.inputClass))) {
    return result("generation-failure", "precedence-unresolved");
  }
  const candidates = inputs.filter(input => input.knownAbsent || input.valueSource !== undefined);
  if (candidates.length === 0) return result("unknown", "no-authoritative-value");
  const highest = candidates.reduce((rank, input) => Math.min(rank, ranks.get(input.inputClass)), Infinity);
  const selected = candidates.filter(input => ranks.get(input.inputClass) === highest)
    .sort((left, right) => compare(left.sourceId, right.sourceId));
  const [first] = selected;
  const sourceIds = selected.map(input => input.sourceId);
  if (selected.some(input => input.knownAbsent !== first.knownAbsent
    || (!input.knownAbsent && !equalExactJson(input.value, first.value)))) {
    return result("generation-failure", "authoritative-conflict", sourceIds);
  }
  return first.knownAbsent ? result("none", null, sourceIds) : result("resolved", null, sourceIds, first.valueSource);
}

function validateVariants(variants) {
  requireValue(Array.isArray(variants), "variants must be an array");
  uniqueStrings(variants.map(variant => variant?.label), "variant labels");
  for (const variant of variants) {
    objectKeys(variant, ["label", "fields"], [], "normalized variant");
    requireValue(singleLine(variant.label) && Array.isArray(variant.fields) && variant.fields.length > 0
      && variant.fields.every(nullableText), "invalid normalized variant fields");
    requireValue(new Set(variant.fields.filter(name => name !== null)).size === variant.fields.filter(name => name !== null).length,
      "duplicate known field name in a variant");
  }
}

const representationForms = ["expanded", "field-collection-unknown", "representation-unsupported"];

function validateMarkers(markers) {
  requireValue(Array.isArray(markers) && markers.every(singleLine), "invalid projected payload markers");
}

export function validatePolymorphicFallbackProjection(projected) {
  objectKeys(projected, ["form", "coverage", "knowledge", "markers", "representations"], [], "projected polymorphic payload");
  requireValue(["representations", "representation-set-unknown"].includes(projected.form)
    && ["complete", "requires-source"].includes(projected.coverage)
    && ["complete", "requires-input"].includes(projected.knowledge) && Array.isArray(projected.representations),
  "invalid projected polymorphic payload");
  validateMarkers(projected.markers);
  for (const representation of projected.representations) {
    objectKeys(representation, ["mediaType", "form", "markers", "variants"], [], "projected representation");
    requireValue(singleLine(representation.mediaType) && representationForms.includes(representation.form),
      "invalid projected representation form");
    validateMarkers(representation.markers);
    validateVariants(representation.variants);
  }
}

function validateRepresentation(representation) {
  objectKeys(representation, ["mediaType", "nullable", "adapter", "sourceLocation", "variants"], [], "source representation");
  requireValue(["yes", "no", "unknown"].includes(representation.nullable) && singleLine(representation.sourceLocation)
    && ["supported", "incompatible"].includes(representation.adapter), "invalid source representation facts");
  if (representation.mediaType !== null) {
    requireValue(singleLine(representation.mediaType)
      && canonicalizeMediaType(representation.mediaType) === representation.mediaType, "invalid canonical media type");
  }
  validateVariants(representation.variants);
  requireValue(representation.variants.length > 0, "source representation requires known variants");
}

function projectRepresentation(representation, messageName) {
  const { mediaType, nullable, adapter, sourceLocation, variants } = representation;
  const fields = variants.flatMap(variant => variant.fields);
  const invalidName = fields.some(name => name !== null && (name === "" || /[\r\n]/u.test(name)));
  if (adapter === "incompatible" || invalidName) {
    const reason = adapter === "incompatible" ? "incompatible schema or wire adapter" : "unrepresentable field name";
    return { mediaType, form: "representation-unsupported", markers: [
      `**unsupported**: replaces payload representation ${messageName} ${Buffer.byteLength(mediaType, "utf8")}:${mediaType}: ${reason} at ${sourceLocation}`
    ], variants: [] };
  }

  const markers = [`**media_type**: ${mediaType}`, `**payload_nullable**: ${nullable}`];
  if (nullable === "unknown") markers.push(`**unknown**: payload nullability requires ${sourceLocation}`);
  if (fields.includes(null)) {
    markers.push("unknown", `**unknown**: payload field collection requires ${sourceLocation}`);
    return { mediaType, form: "field-collection-unknown", markers, variants: [] };
  }
  return { mediaType, form: "expanded", markers, variants };
}

export function evaluatePolymorphicFallbackCase(entry) {
  objectKeys(entry, ["caseId", "direction", "messageName", "payloadState", "wireInput", "representations", "projected"],
    ["payloadStateInput"], "polymorphic fallback case");
  requireValue(["SEND", "RECEIVE"].includes(entry.direction) && typeof entry.messageName === "string"
    && /^[A-Za-z0-9._-]+$/u.test(entry.messageName) && singleLine(entry.wireInput), "invalid source payload identity");
  requireValue(entry.direction === "SEND" ? ["yes", "no", "unknown"].includes(entry.payloadState)
    : singleLine(entry.payloadState) && !["yes", "no", "conditional"].includes(entry.payloadState),
    "invalid source payload requiredness or presence");
  requireValue(entry.payloadState === "unknown" ? singleLine(entry.payloadStateInput) : entry.payloadStateInput === undefined,
    "unknown payload state requires its own input reference");
  requireValue(Array.isArray(entry.representations) && entry.representations.length > 0, "missing source representations");
  entry.representations.forEach(validateRepresentation);
  uniqueStrings(entry.representations.map(item => item.mediaType).filter(value => value !== null), "concrete media types");

  const payloadKey = entry.direction === "SEND" ? "payload_required" : "payload_presence";
  const markers = [`**${payloadKey}**: ${entry.payloadState}`];
  if (entry.payloadState === "unknown") {
    const state = entry.direction === "SEND" ? "requiredness" : "presence";
    markers.push(`**unknown**: payload ${state} requires ${entry.payloadStateInput}`);
  }
  if (entry.representations.some(item => item.mediaType === null)) {
    markers.push("unknown", `**unknown**: payload representation set requires ${entry.wireInput}`);
    return { projected: { form: "representation-set-unknown", coverage: "complete",
      knowledge: "requires-input", markers, representations: [] } };
  }

  const representations = entry.representations.map(item => projectRepresentation(item, entry.messageName));
  const unsupported = representations.some(item => item.form === "representation-unsupported");
  const unknown = entry.payloadState === "unknown" || representations.some(item =>
    item.markers.some(marker => marker.startsWith("**unknown**: ")));
  return { projected: { form: "representations", coverage: unsupported ? "requires-source" : "complete",
    knowledge: unknown ? "requires-input" : "complete", markers, representations } };
}

export function validateWorkflowIntroductionProjection(projected) {
  objectKeys(projected, ["outcome", "reason", "fact", "introduction"], [], "projected Workflow introduction");
  requireValue(["introduction-ready", "generation-failure"].includes(projected.outcome)
    && nullableText(projected.reason) && nullableText(projected.fact) && nullableText(projected.introduction),
    "invalid projected Workflow introduction");
}

const introBlockStart = /^(?:#{1,6}[ \t]|\||`{3,}|~{3,}|>|[-+*][ \t]|\d{1,9}[.)][ \t]|<[A-Za-z!?/]|(?:Full|Compact) set: |\*\*[^*]+\*\*:)/u;

export function evaluateWorkflowIntroductionCase(entry) {
  objectKeys(entry, ["caseId", "purpose", "successfulOutcome", "projected"], [], "Workflow source introduction case");
  const facts = [["purpose", entry.purpose], ["successful-outcome", entry.successfulOutcome]];
  for (const [label, fact] of facts) {
    if (fact === null) continue;
    objectKeys(fact, ["publishable", "sentence"], [], `Workflow source ${label}`);
    requireValue(typeof fact.publishable === "boolean" && nullableText(fact.sentence), "invalid Workflow source fact");
  }
  // Each non-null sentence is an author-approved pass-through rendering of one source fact.
  // This scenario does not infer whether a different rendering would be faithful.
  const failures = facts.map(([label, fact]) => {
    if (fact === null) return [label, "missing-fact"];
    if (!fact.publishable) return [label, "publication-prohibited"];
    if (!singleLine(fact.sentence) || validateSentenceLine(fact.sentence, 1, 1).value === null
      || (label === "purpose" && introBlockStart.test(fact.sentence))) {
      return [label, "unrepresentable-introduction"];
    }
    return null;
  });
  const firstFailure = failures.find(Boolean);
  if (firstFailure) {
    const [fact, reason] = firstFailure;
    return { projected: { outcome: "generation-failure", reason, fact, introduction: null } };
  }
  return { projected: { outcome: "introduction-ready", reason: null, fact: null,
    introduction: `${entry.purpose.sentence} ${entry.successfulOutcome.sentence}` } };
}
