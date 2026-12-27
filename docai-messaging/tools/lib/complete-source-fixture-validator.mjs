import { isDeepStrictEqual } from "node:util";
import { validateAdapterSourceExpectations, validateAdapterPublicationExpectations,
  validatePayloadMediaIdentityExpectations, evaluateAsyncApiReplyMessageSelection,
  evaluateSourceApiIdentityExpectations, evaluateAdapterSourceExpectations } from "./validators/core.mjs";
import { diagnostic } from "./diagnostics.mjs";
import { canonicalizeMediaType, knownStructuredWireMediaType } from "./media-type.mjs";
import { evaluateParameterDefaultCase, evaluateSchemaDefaultCase,
  validateParameterDefaultProjection, validateSchemaDefaultProjection } from "./complete-default-source.mjs";
import { evaluateStableNameCase, validateStableNameProjection } from "./complete-stable-name-source.mjs";
import { evaluateSchemaRepresentationCase, validateSchemaRepresentationProjection } from "./complete-schema-source.mjs";
import { evaluatePublicationExampleCase } from "./complete-publication-examples.mjs";
import { evaluatePublicationMetadataCase, validatePublicationMetadataProjection } from "./complete-publication-metadata.mjs";
import { evaluateMessageCorrelationCase, validateMessageCorrelationProjection } from "./complete-message-correlation.mjs";
import { evaluateBindingScopeCase, validateBindingScopeProjection } from "./complete-binding-scope.mjs";
import { evaluateProfileFallbackCase, validateProfileFallbackProjection } from "./complete-profile-fallback.mjs";
import { evaluateContextPlacementCase, validateContextPlacementProjection } from "./complete-context-placement-source.mjs";
import { evaluateConventionDependencyCase, validateConventionDependencyProjection } from "./complete-convention-dependencies.mjs";
import { evaluateNativeDiscriminatorCase } from "./complete-native-discriminator.mjs";
import { evaluateSchemaFieldMappingCase, validateSchemaFieldMappingProjection } from "./complete-schema-fields.mjs";
import { evaluateInputPrecedenceCase, evaluatePolymorphicFallbackCase, evaluateWorkflowIntroductionCase,
  validateInputPrecedenceProjection, validatePolymorphicFallbackProjection,
  validateWorkflowIntroductionProjection } from "./complete-generation-source.mjs";
import { evaluateTokenEvidenceCase, validateTokenEvidenceProjection } from "./complete-token-evidence-source.mjs";
import { assertCorpusFacts, containedPath, objectKeys, readCorpusJson, requireValue,
  uniqueStrings } from "./complete-corpus-contract.mjs";

const adapterEvaluators = new Map([
  ["adapter", { evaluate: validateAdapterSourceExpectations, groups: { cases: "projected" } }],
  ["adapter-publication", { evaluate: validateAdapterPublicationExpectations, groups: {
    selectionCases: "projectedSelection", publicationCases: "projectedPublication", actorCases: "projectedActors"
  } }],
  ["payload-media-identity", { evaluate: validatePayloadMediaIdentityExpectations, groups: { cases: "projectedIdentity" } }]
]);

function evaluateReplySelectionCase(entry) {
  objectKeys(entry, ["caseId", "source", "projected"], [], "AsyncAPI Reply selection case");
  const { source } = entry;
  objectKeys(source, ["asyncapi", "channels", "operations"], ["components"], "AsyncAPI Reply selection source");
  requireValue(["3.0.0", "3.1.0"].includes(source.asyncapi), "unregistered AsyncAPI Reply selection version");
  requireValue([source.channels, source.operations].every(value =>
    value !== null && typeof value === "object" && !Array.isArray(value)), "invalid AsyncAPI Reply selection catalogs");
  for (const operation of Object.values(source.operations)) {
    objectKeys(operation, ["channel"], ["messages", "reply"], "AsyncAPI Reply selection operation");
    requireValue(!Object.hasOwn(operation, "messages") || Array.isArray(operation.messages),
      "primary message selection must be an array");
    if (Object.hasOwn(operation, "reply")) {
      objectKeys(operation.reply, [], ["channel", "messages"], "AsyncAPI Reply selection facts");
    }
  }
  const { sourceSpecification, ...projected } = evaluateAsyncApiReplyMessageSelection(source);
  return { projected, facts: { sourceSpecification } };
}

function validateReplySelectionProjection(projected) {
  objectKeys(projected, ["projectedOperationIds", "operations", "selectionInputFailures"], [],
    "projected AsyncAPI Reply selection");
  uniqueStrings(projected.projectedOperationIds, "projected operation IDs");
  requireValue([projected.operations, projected.selectionInputFailures].every(Array.isArray),
    "projected AsyncAPI Reply selection requires operation and failure lists");
  uniqueStrings(projected.operations.map(operation => operation?.operationId), "projected Reply operation IDs");
  for (const operation of projected.operations) {
    objectKeys(operation, ["operationId", "outcome", "channelId", "replyMessages", "indexReplyEntries"],
      ["reason", "selection", "resolution", "candidateMessages", "primaryOperationRetained"], "projected Reply operation");
    requireValue(typeof operation.outcome === "string" && operation.outcome.length > 0
      && (operation.channelId === null || typeof operation.channelId === "string"), "invalid projected Reply outcome or channel");
    uniqueStrings(operation.replyMessages, "projected Reply message names");
    uniqueStrings(operation.indexReplyEntries, "projected Reply INDEX entries");
  }
  for (const failure of projected.selectionInputFailures) {
    objectKeys(failure, ["operationId", "reason"], [], "projected Reply selection failure");
    requireValue([failure.operationId, failure.reason].every(value => typeof value === "string" && value.length > 0),
      "invalid projected Reply selection failure values");
  }
}

function singleLineText(value) {
  return typeof value === "string" && value.length > 0 && value.trim() === value && !/[\r\n]/u.test(value);
}

function knownSourceCatalogCell(value) {
  return singleLineText(value) && value !== "unknown" && value !== "none";
}

function evaluateSourceCatalogCase(entry) {
  objectKeys(entry, ["caseId", "sourceId", "source", "projected"], [], "AsyncAPI source catalog case");
  requireValue(/^[A-Za-z0-9._-]+$/u.test(entry.sourceId ?? "") && typeof entry.sourceId === "string"
    && entry.sourceId !== "all", "invalid source catalog ID");
  const { source, sourceId } = entry;
  objectKeys(source, ["asyncapi", "info"], ["id"], "AsyncAPI source catalog facts");
  requireValue(["3.0.0", "3.1.0"].includes(source.asyncapi), "unregistered AsyncAPI source catalog version");
  objectKeys(source.info, [], ["title", "version"], "AsyncAPI source catalog info");
  requireValue(!Object.hasOwn(source, "id") || knownSourceCatalogCell(source.id), "invalid source API identity");
  requireValue(!Object.hasOwn(source.info, "version") || knownSourceCatalogCell(source.info.version),
    "invalid source API contract version");
  const [identity] = evaluateSourceApiIdentityExpectations({ cases: [entry] });
  const markers = [];
  if (!Object.hasOwn(source.info, "version")) {
    markers.push(`**unknown**: API contract version for source ${sourceId} requires authoritative API contract version input`);
  }
  if (identity.outcome === "emit-unknown") markers.push(identity.marker);
  return { projected: {
    specification: `AsyncAPI ${source.asyncapi}`,
    api: identity.identity ?? identity.api,
    contractVersion: source.info.version ?? "unknown",
    markers,
    knowledge: markers.length === 0 ? "complete" : "requires-input"
  } };
}

function validateSourceCatalogProjection(projected) {
  objectKeys(projected, ["specification", "api", "contractVersion", "markers", "knowledge"], [],
    "projected AsyncAPI source catalog");
  requireValue([projected.specification, projected.api, projected.contractVersion].every(singleLineText)
    && ["complete", "requires-input"].includes(projected.knowledge), "invalid projected source catalog cells or knowledge");
  uniqueStrings(projected.markers, "projected source catalog markers");
}

const opaqueContractFields = ["description", "sizeLimit", "integrity"];

function evaluateOpaqueWireCase(entry) {
  objectKeys(entry, ["caseId", "source", "projected"], [], "opaque wire case");
  const { source } = entry;
  objectKeys(source, ["mediaType", "decodedValueModel", ...opaqueContractFields], [], "opaque wire source");
  const { mediaType, decodedValueModel, ...contract } = source;
  requireValue(typeof mediaType === "string" && canonicalizeMediaType(mediaType) === mediaType,
    "invalid canonical opaque wire media type");
  requireValue(["opaque-bytes", "structured", "text", null].includes(decodedValueModel), "invalid wire decoded-value model");
  requireValue(opaqueContractFields.every(field => contract[field] === null
    || (singleLineText(contract[field]) && contract[field] !== "unknown")),
    "invalid opaque wire contract facts");
  requireValue(contract.description !== "none", "opaque wire description must identify the content");
  const rawEligible = decodedValueModel === "opaque-bytes" && !knownStructuredWireMediaType(mediaType)
    && opaqueContractFields.every(field => contract[field] !== null);
  return { projected: { mediaType, raw: rawEligible ? contract : null } };
}

function validateOpaqueWireProjection(projected) {
  objectKeys(projected, ["mediaType", "raw"], [], "projected opaque wire contract");
  requireValue(typeof projected.mediaType === "string" && canonicalizeMediaType(projected.mediaType) === projected.mediaType,
    "invalid projected wire media type");
  if (projected.raw === null) return;
  objectKeys(projected.raw, opaqueContractFields, [], "projected raw contract");
  requireValue(opaqueContractFields.every(field => singleLineText(projected.raw[field])), "invalid projected raw contract facts");
}

function validatePayloadAdapterMappings(mappings) {
  requireValue(Array.isArray(mappings), "payload adapter mappings must be an array");
  for (const mapping of mappings) {
    const wire = mapping?.adapterClass === "payload-wire";
    const identity = ["sourceId", "docaiMessagingVersion", "adapterClass", "target", "ruleId", "ruleVersion"];
    const wireKeys = ["emittedMediaType", "parameterHandling", "compatibleSchemaTargets"];
    objectKeys(mapping, [...identity, "defines", ...(wire ? wireKeys : [])],
      wire ? ["projectionDigestCovered"] : [], "payload adapter mapping");
    requireValue(["schema", "payload-wire"].includes(mapping.adapterClass)
      && identity.every(key => singleLineText(mapping[key])), "invalid payload adapter identity");
    uniqueStrings(mapping.defines, "payload adapter definitions");
    if (wire) {
      uniqueStrings(mapping.compatibleSchemaTargets, "compatible payload schema targets");
      requireValue(singleLineText(mapping.emittedMediaType) && singleLineText(mapping.parameterHandling)
        && (mapping.projectionDigestCovered === undefined || typeof mapping.projectionDigestCovered === "boolean"),
      "invalid wire mapping normalization facts");
    }
  }
}

function evaluatePayloadAdapterCase(entry, { docaiMessagingVersion }) {
  objectKeys(entry, ["caseId", "source", "projected"], ["publicationMappings"], "AsyncAPI payload adapter case");
  const { caseId, source, publicationMappings = [] } = entry;
  objectKeys(source, ["asyncapi", "message"], ["defaultContentType"], "AsyncAPI payload adapter source");
  requireValue(["3.0.0", "3.1.0"].includes(source.asyncapi), "unregistered AsyncAPI payload adapter version");
  const { message } = source;
  objectKeys(message, ["payload"], ["contentType"], "AsyncAPI payload adapter message");
  objectKeys(message.payload, [], ["schemaFormat"], "AsyncAPI payload schema selection");
  for (const [object, key] of [[source, "defaultContentType"], [message, "contentType"], [message.payload, "schemaFormat"]]) {
    requireValue(!Object.hasOwn(object, key) || typeof object[key] === "string", `invalid source ${key}`);
  }
  validatePayloadAdapterMappings(publicationMappings);

  const [schema] = evaluateAdapterSourceExpectations({ docaiMessagingVersion, cases: [{
    caseId, adapterClass: "schema", sourceSpecification: `AsyncAPI ${source.asyncapi}`,
    schemaFormat: message.payload.schemaFormat ?? null, publicationMappings
  }] });
  const mediaType = message.contentType ?? source.defaultContentType;
  const [wire] = evaluateAdapterSourceExpectations({ docaiMessagingVersion, cases: [{
    caseId, adapterClass: "payload-wire", mediaType, schemaTarget: schema.effectiveTarget, publicationMappings
  }] });
  const wireSource = message.contentType !== undefined ? "message" : mediaType !== undefined ? "root-default" : null;
  const outcome = schema.outcome === "generation-failure" || wire.outcome === "supported"
    ? schema.outcome : wire.outcome;
  const selectedMediaType = wire.emittedMediaType ?? wire.effectiveTarget;
  const projected = {
    outcome, wireSource, wireTarget: wire.effectiveTarget ?? null,
    schemaTarget: schema.effectiveTarget ?? null, schemaResolution: schema.resolution ?? null,
    emittedMediaType: outcome === "supported" ? selectedMediaType : null
  };
  const changed = Object.keys(projected).filter(key => projected[key] !== entry.projected[key]);
  const schemaOutcomeMismatch = changed.includes("outcome") && outcome === schema.outcome && outcome !== wire.outcome;
  const emittedDespiteSchema = schemaOutcomeMismatch && wire.outcome === "supported"
    && entry.projected.outcome === "supported" && entry.projected.emittedMediaType === selectedMediaType;
  const schemaMismatch = changed.every(key => ["schemaTarget", "schemaResolution"].includes(key)
    || (key === "outcome" && schemaOutcomeMismatch) || (key === "emittedMediaType" && emittedDespiteSchema));
  return { projected, mismatchRule: schemaMismatch ? "DM-ADAPTER-001" : "DM-ADAPTER-002" };
}

function validatePayloadAdapterProjection(projected) {
  objectKeys(projected, ["outcome", "wireSource", "wireTarget", "schemaTarget", "schemaResolution", "emittedMediaType"], [],
    "projected payload adapter facts");
  requireValue(["supported", "emit-unknown", "emit-unsupported", "generation-failure"].includes(projected.outcome)
    && ["message", "root-default", null].includes(projected.wireSource), "invalid projected payload adapter outcome");
  requireValue((projected.schemaTarget === null || typeof projected.schemaTarget === "string")
    && [projected.wireTarget, projected.schemaResolution, projected.emittedMediaType]
    .every(value => value === null || singleLineText(value)), "invalid projected payload adapter facts");
}

const sourceEvaluators = new Map([
  ["token-evidence", { evaluate: evaluateTokenEvidenceCase, factKey: "tokenEvidenceExpectations",
    rule: "DM-TOKEN-001", validateProjected: validateTokenEvidenceProjection }],
  ["asyncapi-payload-adapters", { evaluate: evaluatePayloadAdapterCase, factKey: "payloadAdapterExpectations",
    validateProjected: validatePayloadAdapterProjection }],
  ["opaque-wire-contract", { evaluate: evaluateOpaqueWireCase, factKey: "opaqueWireExpectations",
    rule: "DM-MSG-004", validateProjected: validateOpaqueWireProjection }],
  ["asyncapi-source-catalog", { evaluate: evaluateSourceCatalogCase, factKey: "sourceCatalogExpectations",
    rule: "DM-SRC-003", validateProjected: validateSourceCatalogProjection }],
  ["asyncapi-reply-selection", { evaluate: evaluateReplySelectionCase, factKey: "replySelectionExpectations",
    rule: "DM-REPLY-003", validateProjected: validateReplySelectionProjection }],
  ["stable-names", { evaluate: evaluateStableNameCase, factKey: "stableNameExpectations", rule: "DM-NAME-001",
    validateProjected: validateStableNameProjection }],
  ["schema-defaults", { evaluate: evaluateSchemaDefaultCase, factKey: "schemaDefaultExpectations", rule: "DM-MSG-005",
    validateProjected: validateSchemaDefaultProjection }],
  ["schema-representation", { evaluate: evaluateSchemaRepresentationCase, factKey: "schemaRepresentationExpectations",
    rule: "DM-MSG-005", validateProjected: validateSchemaRepresentationProjection }],
  ["publication-example", { evaluate: evaluatePublicationExampleCase, factKey: "publicationExampleExpectations",
    validateProjected: validateSchemaRepresentationProjection }],
  ["publication-metadata", { evaluate: evaluatePublicationMetadataCase, factKey: "publicationMetadataExpectations",
    rule: "DM-TRUST-003", validateProjected: validatePublicationMetadataProjection }],
  ["message-correlation", { evaluate: evaluateMessageCorrelationCase, factKey: "messageCorrelationExpectations",
    validateProjected: validateMessageCorrelationProjection }],
  ["binding-scope", { evaluate: evaluateBindingScopeCase, factKey: "bindingScopeExpectations",
    rule: "DM-ADAPTER-004", validateProjected: validateBindingScopeProjection }],
  ["profile-fallback", { evaluate: evaluateProfileFallbackCase, factKey: "profileFallbackExpectations",
    rule: "DM-PROFILE-001", validateProjected: validateProfileFallbackProjection }],
  ["context-placement", { evaluate: evaluateContextPlacementCase, factKey: "contextPlacementExpectations",
    validateProjected: validateContextPlacementProjection }],
  ["convention-dependency", { evaluate: evaluateConventionDependencyCase, factKey: "conventionDependencyExpectations",
    rule: "DM-CONV-005", validateProjected: validateConventionDependencyProjection }],
  ["native-discriminator", { evaluate: evaluateNativeDiscriminatorCase, factKey: "nativeDiscriminatorExpectations",
    rule: "DM-MSG-005", validateProjected: validateSchemaRepresentationProjection }],
  ["schema-field-mapping", { evaluate: evaluateSchemaFieldMappingCase, factKey: "schemaFieldMappingExpectations",
    rule: "DM-MSG-005", validateProjected: validateSchemaFieldMappingProjection }],
  ["parameter-defaults", { evaluate: evaluateParameterDefaultCase, factKey: "parameterDefaultExpectations", rule: "DM-DEFAULT-001",
    validateProjected: validateParameterDefaultProjection }],
  ["input-precedence", { evaluate: evaluateInputPrecedenceCase, factKey: "inputPrecedenceExpectations", rule: "DM-INC-001",
    validateProjected: validateInputPrecedenceProjection }],
  ["polymorphic-fallback", { evaluate: evaluatePolymorphicFallbackCase, factKey: "polymorphicFallbackExpectations",
    rule: "DM-INC-005", validateProjected: validatePolymorphicFallbackProjection }],
  ["workflow-introduction", { evaluate: evaluateWorkflowIntroductionCase, factKey: "workflowIntroductionExpectations", rule: "DM-WF-004",
    validateProjected: validateWorkflowIntroductionProjection }]
]);

function validateAdapterScenario(scenario, evaluator, file) {
  for (const [group, key] of Object.entries(evaluator.groups)) {
    for (const item of scenario[group]) {
      requireValue(["schema", "payload-wire", "header-encoding", "protocol-binding"].includes(item.adapterClass),
        "unknown source adapter class");
      requireValue(Object.hasOwn(item, key) && item[key] !== null
        && typeof item[key] === "object" && !Array.isArray(item[key]), `source expectation ${key} must be an explicit object`);
    }
  }
  return evaluator.evaluate(scenario, { file });
}

function validateSourceScenario(cases, evaluator, file, context) {
  const diagnostics = [];
  const results = cases.map(item => {
    evaluator.validateProjected(item.projected);
    const { projected, facts, mismatchRule = evaluator.rule } = evaluator.evaluate(item, context);
    if (!isDeepStrictEqual(projected, item.projected)) {
      diagnostics.push(diagnostic(mismatchRule, file, 1, `Source projection disagrees with the computed result for ${item.caseId}.`));
    }
    return { caseId: item.caseId, ...projected, ...facts };
  });
  return { diagnostics, facts: { [evaluator.factKey]: results } };
}

export function validateCompleteSourceFixture(root, entry, { tokenEvidenceCache = new Map(), docaiMessagingVersion = "0.17.1" } = {}) {
  const recipe = readCorpusJson(containedPath(root, entry.path));
  objectKeys(recipe, ["mode", "evaluator", "scenario", "assertions"], [], "source recipe");
  requireValue(recipe.mode === "source-scenario", "invalid source mode");
  const adapterEvaluator = adapterEvaluators.get(recipe.evaluator);
  const sourceEvaluator = sourceEvaluators.get(recipe.evaluator);
  requireValue(adapterEvaluator || sourceEvaluator, "unknown source evaluator");
  const { scenario } = recipe;
  const groups = adapterEvaluator ? Object.keys(adapterEvaluator.groups) : ["cases"];
  objectKeys(scenario, ["docaiMessagingVersion", ...groups], [], "source scenario");
  requireValue(scenario.docaiMessagingVersion === docaiMessagingVersion, "source scenario version differs");
  requireValue(groups.every(key => Array.isArray(scenario[key])), "source cases must be arrays");
  const cases = groups.flatMap(key => scenario[key]);
  requireValue(cases.length > 0, "source cases must be nonempty");
  uniqueStrings(cases.map(item => item?.caseId), "source case IDs", { nonempty: true });
  requireValue(Array.isArray(recipe.assertions) && recipe.assertions.length > 0, "source recipe needs literal assertions");
  const result = adapterEvaluator ? validateAdapterScenario(scenario, adapterEvaluator, entry.path)
    : validateSourceScenario(cases, sourceEvaluator, entry.path, { docaiMessagingVersion: scenario.docaiMessagingVersion, root, tokenEvidenceCache });
  assertCorpusFacts(result.facts, recipe.assertions);
  return { ...result, mode: "source-scenario" };
}
