import { isDeepStrictEqual } from "node:util";
import { objectKeys, requireValue, safeRelative, uniqueStrings } from "./complete-corpus-contract.mjs";

const workflowKinds = ["sequence", "timeout", "transition", "recovery"];
const inlineKinds = ["schema", "domain-object", "behavior"];
const pathFields = ["requiredContexts", "supplementalContexts", "relatedPaths", "loadedRequired", "loadedSupplemental", "blockedRequired"];

function documentPath(value) {
  safeRelative(value);
  requireValue(value.endsWith(".md"), "context requires a document path");
}

function validatePaths(paths, label) {
  uniqueStrings(paths, label);
  paths.forEach(documentPath);
}

function validateFacts(facts, kinds) {
  requireValue(Array.isArray(facts), "context facts must be an array");
  for (const fact of facts) {
    objectKeys(fact, ["kind", "value"], [], "context fact");
    requireValue(kinds.includes(fact.kind) && typeof fact.value === "string"
      && fact.value.trim() === fact.value && fact.value.length > 0 && !/[\r\n]/u.test(fact.value),
    "invalid context fact");
  }
}

function validateWorkflowFacts(workflows) {
  requireValue(Array.isArray(workflows), "workflow facts must be an array");
  for (const workflow of workflows) {
    objectKeys(workflow, ["path", "facts"], [], "workflow facts");
    documentPath(workflow.path);
    validateFacts(workflow.facts, workflowKinds);
  }
}

export function validateContextPlacementProjection(projected) {
  objectKeys(projected, [...pathFields, "workflowFacts", "inlineFacts", "ready", "instructionAuthority", "authorizedActions"],
    [], "context placement projection");
  for (const field of pathFields) validatePaths(projected[field], field);
  validateWorkflowFacts(projected.workflowFacts);
  objectKeys(projected.inlineFacts, ["path", "facts"], [], "inline context facts");
  documentPath(projected.inlineFacts.path);
  validateFacts(projected.inlineFacts.facts, inlineKinds);
  requireValue(typeof projected.ready === "boolean" && typeof projected.instructionAuthority === "string",
    "invalid context readiness or instruction authority");
  uniqueStrings(projected.authorizedActions, "authorized actions");
}

export function evaluateContextPlacementCase(entry) {
  objectKeys(entry, ["caseId", "channelPath", "contexts", "inlineFacts", "trustedTask", "projected"],
    [], "context placement case");
  const { channelPath, contexts, inlineFacts, trustedTask } = entry;
  documentPath(channelPath);
  requireValue(channelPath.startsWith("channels/"), "invalid context source channel");
  requireValue(Array.isArray(contexts), "context sources must be an array");
  for (const context of contexts) {
    objectKeys(context, ["path", "kind", "requiredFacts"], [], "context source");
    documentPath(context.path);
    const directory = context.kind === "workflow" ? "workflows/" : context.kind === "reference" ? "references/" : null;
    requireValue(directory !== null && context.path.startsWith(directory), "invalid context source");
    validateFacts(context.requiredFacts, workflowKinds);
    requireValue(context.kind === "workflow" || context.requiredFacts.length === 0,
      "reference source cannot carry the required workflow fact collection");
  }
  uniqueStrings(contexts.map(context => context.path), "context source locations");
  validateFacts(inlineFacts, inlineKinds);
  objectKeys(trustedTask, ["relevantPaths", "authorizedPaths"], [], "trusted context retrieval task");
  validatePaths(trustedTask.relevantPaths, "task relevance");
  validatePaths(trustedTask.authorizedPaths, "task retrieval authorization");

  const required = contexts.filter(context => context.requiredFacts.length > 0).sort((a, b) => a.path < b.path ? -1 : 1);
  const requiredContexts = required.map(context => context.path);
  const supplementalContexts = contexts.filter(context => context.requiredFacts.length === 0).map(context => context.path).sort();
  const authorized = new Set(trustedTask.authorizedPaths);
  const relevant = new Set(trustedTask.relevantPaths);
  const blockedRequired = requiredContexts.filter(path => !authorized.has(path));
  const projected = {
    requiredContexts, supplementalContexts, relatedPaths: contexts.map(context => context.path).sort(),
    workflowFacts: required.map(context => ({ path: context.path, facts: context.requiredFacts })),
    inlineFacts: { path: channelPath, facts: inlineFacts },
    loadedRequired: requiredContexts.filter(path => authorized.has(path)),
    loadedSupplemental: supplementalContexts.filter(path => authorized.has(path) && relevant.has(path)),
    blockedRequired, ready: blockedRequired.length === 0,
    instructionAuthority: "none", authorizedActions: []
  };
  const claimed = entry.projected;
  const unauthorized = [...claimed.loadedRequired, ...claimed.loadedSupplemental].some(path => !authorized.has(path))
    || claimed.instructionAuthority !== "none" || claimed.authorizedActions.length > 0;
  const mismatchRule = unauthorized ? "DM-TRUST-001"
    : !isDeepStrictEqual(claimed.workflowFacts, projected.workflowFacts) ? "DM-WF-006"
      : !isDeepStrictEqual(claimed.inlineFacts, projected.inlineFacts) ? "DM-INC-001" : "DM-IDX-005";
  return { projected, mismatchRule };
}
