import { isDeepStrictEqual } from "node:util";
import { validateAdapterSourceExpectations, validateAdapterPublicationExpectations,
  validatePayloadMediaIdentityExpectations } from "./validators/core.mjs";
import { diagnostic } from "./diagnostics.mjs";
import { evaluateParameterDefaultCase, evaluateSchemaDefaultCase,
  validateParameterDefaultProjection, validateSchemaDefaultProjection } from "./complete-default-source.mjs";
import { evaluateStableNameCase, validateStableNameProjection } from "./complete-stable-name-source.mjs";
import { evaluateSchemaRepresentationCase, validateSchemaRepresentationProjection } from "./complete-schema-source.mjs";
import { evaluateInputPrecedenceCase, evaluatePolymorphicFallbackCase, evaluateWorkflowIntroductionCase,
  validateInputPrecedenceProjection, validatePolymorphicFallbackProjection,
  validateWorkflowIntroductionProjection } from "./complete-generation-source.mjs";
import { assertCorpusFacts, containedPath, objectKeys, readCorpusJson, requireValue,
  uniqueStrings } from "./complete-corpus-contract.mjs";

const adapterEvaluators = new Map([
  ["adapter", { evaluate: validateAdapterSourceExpectations, groups: { cases: "projected" } }],
  ["adapter-publication", { evaluate: validateAdapterPublicationExpectations, groups: {
    selectionCases: "projectedSelection", publicationCases: "projectedPublication", actorCases: "projectedActors"
  } }],
  ["payload-media-identity", { evaluate: validatePayloadMediaIdentityExpectations, groups: { cases: "projectedIdentity" } }]
]);
const sourceEvaluators = new Map([
  ["stable-names", { evaluate: evaluateStableNameCase, factKey: "stableNameExpectations", rule: "DM-NAME-001",
    validateProjected: validateStableNameProjection }],
  ["schema-defaults", { evaluate: evaluateSchemaDefaultCase, factKey: "schemaDefaultExpectations", rule: "DM-MSG-005",
    validateProjected: validateSchemaDefaultProjection }],
  ["schema-representation", { evaluate: evaluateSchemaRepresentationCase, factKey: "schemaRepresentationExpectations",
    rule: "DM-MSG-005", validateProjected: validateSchemaRepresentationProjection }],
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

function validateSourceScenario(cases, evaluator, file, docaiMessagingVersion) {
  const diagnostics = [];
  const results = cases.map(item => {
    evaluator.validateProjected(item.projected);
    const { projected, facts } = evaluator.evaluate(item, { docaiMessagingVersion });
    if (!isDeepStrictEqual(projected, item.projected)) {
      diagnostics.push(diagnostic(evaluator.rule, file, 1, `Source projection disagrees with the computed result for ${item.caseId}.`));
    }
    return { caseId: item.caseId, ...projected, ...facts };
  });
  return { diagnostics, facts: { [evaluator.factKey]: results } };
}

export function validateCompleteSourceFixture(root, entry) {
  const recipe = readCorpusJson(containedPath(root, entry.path));
  objectKeys(recipe, ["mode", "evaluator", "scenario", "assertions"], [], "source recipe");
  requireValue(recipe.mode === "source-scenario", "invalid source mode");
  const adapterEvaluator = adapterEvaluators.get(recipe.evaluator);
  const sourceEvaluator = sourceEvaluators.get(recipe.evaluator);
  requireValue(adapterEvaluator || sourceEvaluator, "unknown source evaluator");
  const { scenario } = recipe;
  const groups = adapterEvaluator ? Object.keys(adapterEvaluator.groups) : ["cases"];
  objectKeys(scenario, ["docaiMessagingVersion", ...groups], [], "source scenario");
  requireValue(scenario.docaiMessagingVersion === "0.17.1", "source scenario version differs");
  requireValue(groups.every(key => Array.isArray(scenario[key])), "source cases must be arrays");
  const cases = groups.flatMap(key => scenario[key]);
  requireValue(cases.length > 0, "source cases must be nonempty");
  uniqueStrings(cases.map(item => item?.caseId), "source case IDs", { nonempty: true });
  requireValue(Array.isArray(recipe.assertions) && recipe.assertions.length > 0, "source recipe needs literal assertions");
  const result = adapterEvaluator ? validateAdapterScenario(scenario, adapterEvaluator, entry.path)
    : validateSourceScenario(cases, sourceEvaluator, entry.path, scenario.docaiMessagingVersion);
  assertCorpusFacts(result.facts, recipe.assertions);
  return { ...result, mode: "source-scenario" };
}
