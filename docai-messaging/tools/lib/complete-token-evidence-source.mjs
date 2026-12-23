import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { containedPath, objectKeys, readCorpusJson, requireValue } from "./complete-corpus-contract.mjs";

const builder = fileURLToPath(new URL("../build-token-evidence.py", import.meta.url));
const evidenceFacts = new Set([
  "conventionCosts", "workflowFallbacks", "catalogForms", "falsePositiveShards", "loadAllShards",
  "sourceTransitiveClosure", "profileFallback", "taskTotals", "regressions", "routingControls",
  "cacheOrBilledTokenSavings", "accounting", "projectionIdentities", "tasks", "sourceShardTasks",
  "artifactBindings", "scopeAggregates"
]);
function invoke(root, args, input) {
  const taskPath = containedPath(root, "evaluations/tasks.json");
  const result = spawnSync("python3", [builder, ...args, taskPath], { encoding: "utf8", input });
  requireValue(result.status === 0, `token evidence verification failed: ${result.error ?? result.stderr}`);
  return result.stdout;
}
function verifiedSummary(root, cache) {
  if (!cache.has(root)) {
    invoke(root, ["--integrate", "--validate"]);
    cache.set(root, readCorpusJson(containedPath(root, "evaluations/evidence-summary.json")));
  }
  return cache.get(root);
}
export function validateTokenEvidenceProjection(projected) {
  objectKeys(projected, ["value"], [], "token evidence projection");
}
export function evaluateTokenEvidenceCase(entry, { root, tokenEvidenceCache }) {
  const summary = verifiedSummary(root, tokenEvidenceCache);
  if (entry.fact === "readerAccounting") {
    objectKeys(entry, ["caseId", "fact", "readerAccounting", "formatSpecificInstructions", "projected"], [], "reader accounting case");
    const control = { readerAccounting: entry.readerAccounting, formatSpecificInstructions: entry.formatSpecificInstructions };
    const result = JSON.parse(invoke(root, ["--reader-control"], JSON.stringify(control)));
    requireValue(typeof result.accepted === "boolean", "invalid reader control response");
    return { projected: { value: result.accepted } };
  }
  objectKeys(entry, ["caseId", "fact", "projected"], [], "token evidence case");
  const facts = { ...summary.facts, artifactBindings: summary.artifactBindings, scopeAggregates: summary.scopeAggregates,
    tasks: summary.tasks, sourceShardTasks: summary.sourceShardTasks };
  requireValue(evidenceFacts.has(entry.fact), "unknown token evidence fact");
  requireValue(Object.hasOwn(facts, entry.fact), "missing verified token evidence fact");
  return { projected: { value: facts[entry.fact] } };
}
