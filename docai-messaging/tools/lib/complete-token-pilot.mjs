// Derive the measured retrievals from the existing validated candidate facts.
// This initial corpus is confined to the source-compared storefront operations.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { loadDocumentSet } from "./document-set.mjs";
import { loadTrustedCompleteExampleAdapterOptions } from "./complete-example-adapters.mjs";
import { validateCompleteDocumentSet } from "./validators/complete.mjs";
import { validateCompleteProfilePair } from "./validators/complete-profiles.mjs";
import { auditCompleteCandidateSources } from "./complete-candidate-source-audit.mjs";
import { decodeUtf8Bytes } from "./identity.mjs";
import { parseExactJson, stringifyExactJson } from "./json-value.mjs";

function requireFact(condition, message) {
  if (!condition) throw new Error(message);
}

const sortedUnique = values => [...new Set(values)].sort();
const digest = bytes => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

function sourceDocument(candidate, filename) {
  const bytes = fs.readFileSync(path.join(candidate, "source", filename));
  return { filename, sha256: digest(bytes), value: parseExactJson(decodeUtf8Bytes(bytes)) };
}

function selectOperation(facts, task) {
  const selection = Object.entries(task.selectionInput);
  requireFact(selection.length === 1, "pilot task requires one exact selector");
  const [[dimension, value]] = selection;
  requireFact(["operation", "message"].includes(dimension), "pilot selector must be operation or message");
  const trace = facts.core.operationRetrieval.exact[dimension]?.[value];
  requireFact(trace !== undefined && trace.matchedOperationNames.length === 1
    && trace.matchedOperationNames[0] === task.expectedOperation, `pilot selector does not identify ${task.expectedOperation}`);
  const row = facts.core.operations.rows.find(row => row.operation === task.expectedOperation);
  requireFact(row.conventions === "all" && row.requiredContexts.length === 0
    && row.supplementalContexts.length === 0, "pilot requires whole conventions and no context paths");
  return trace;
}

function docaiRun(facts, task, profile) {
  const trace = selectOperation(facts, task);
  const { core, complete } = facts;
  const catalogForms = {
    Sources: core.sources.form,
    Operations: core.operations.form === "flat" ? "direct" : core.operations.form,
    Workflows: complete.workflows.form,
    "Unprojected Operations": core.unprojectedOperations.form
  };
  const consideredRootRows = {
    Sources: core.sources.shards.map(route => route.path),
    Operations: core.operations.shards.map(route => route.path),
    Workflows: [],
    "Unprojected Operations": []
  };
  const relevantIds = new Set(trace.sourceIds);
  const loadedSourceShards = core.sources.shards.filter(shard => trace.loadedSourceIndexPaths.includes(shard.path));
  const sourceProvenance = {
    requestedIds: trace.sourceIds,
    resolvedIds: sortedUnique(loadedSourceShards.flatMap(shard => shard.rows.map(row => row.id))),
    loadedPaths: trace.loadedSourceIndexPaths
  };
  requireFact(loadedSourceShards.every(shard => shard.rows.some(row => relevantIds.has(row.id))),
    "pilot does not cover transitive-only or false-positive source shard loads");
  const loadedIndices = { Sources: trace.loadedSourceIndexPaths, Operations: trace.loadedIndexPaths.filter(path => path !== "INDEX.md"),
    Workflows: [], "Unprojected Operations": [] };
  const loadedPaths = [...new Set(["INDEX.md", ...loadedIndices.Operations, "CONVENTIONS.md",
    ...trace.loadedChannelPaths, ...trace.requiredContextPaths, ...loadedIndices.Sources])];
  return {
    identity: { setId: facts.setId, setDigest: facts.setDigest, projectionId: facts.projectionId, projectionDigest: facts.projectionDigest },
    catalogForms,
    consideredRootRows,
    loadedIndexShards: loadedIndices,
    falsePositiveIndexShards: { Sources: [], Operations: trace.falsePositiveIndexPaths, Workflows: [], "Unprojected Operations": [] },
    selectedOperation: task.expectedOperation,
    loadedChannelPaths: trace.loadedChannelPaths,
    requiredContextPaths: trace.requiredContextPaths,
    consideredSupplementalContextPaths: trace.supplementalContextPaths,
    loadedSupplementalContextPaths: [],
    sourceProvenance,
    loadAllFallback: false,
    fullProfileFallback: false,
    conventionSelection: { wholeFile: true, workflowFallbacks: [] },
    loadedDocuments: loadedPaths.map(relative => ({ path: `${profile}/${relative}` }))
  };
}

function localReference(document, reference, refs) {
  const active = new Set();
  let value = reference;
  while (value instanceof Map && value.has("$ref")) {
    const pointer = value.get("$ref");
    requireFact(value.size === 1 && typeof pointer === "string" && pointer.startsWith("#/") && !active.has(pointer),
      "pilot requires acyclic local references");
    active.add(pointer);
    refs.push(pointer);
    const decoded = decodeURIComponent(pointer.slice(2));
    requireFact(!/~(?![01])/u.test(decoded), "invalid local JSON pointer");
    value = document;
    for (const token of decoded.split("/").map(part => part.replaceAll("~1", "/").replaceAll("~0", "~"))) {
      requireFact(value instanceof Map && value.has(token), `unresolved reference ${pointer}`);
      value = value.get(token);
    }
  }
  requireFact(value instanceof Map, "reference must resolve to an object");
  return value;
}

function channelAndMessages(container, document, refs) {
  const channel = new Map(localReference(document, container.get("channel"), refs));
  // Messages are retrieved from the explicit selection, so unrelated channel
  // messages are not duplicated in the baseline's context.
  channel.delete("messages");
  const messages = container.get("messages");
  requireFact(Array.isArray(messages) && messages.length > 0, "pilot requires explicit message selection");
  const result = new Map(container);
  result.set("channel", channel);
  result.set("messages", messages.map(message => localReference(document, message, refs)));
  return result;
}

function containsReference(value) {
  if (value instanceof Map) return value.has("$ref") || [...value.values()].some(containsReference);
  return Array.isArray(value) && value.some(containsReference);
}

function storefrontBaseline(api, behavior, task) {
  const operation = api.value.get("operations")?.get(task.expectedOperation);
  requireFact(operation instanceof Map, "pilot baseline operation is absent");
  const refs = [];
  const selected = channelAndMessages(operation, api.value, refs);
  if (operation.has("reply")) {
    selected.set("reply", channelAndMessages(localReference(api.value, operation.get("reply"), refs), api.value, refs));
  }
  const resolvedApi = new Map([...api.value].filter(([key]) => !["channels", "operations", "components"].includes(key)));
  resolvedApi.set("operations", new Map([[task.expectedOperation, selected]]));
  requireFact(!containsReference(resolvedApi), "pilot baseline contains a reference outside its supported selection paths");
  const commonBehavior = new Map(behavior.value);
  for (const key of ["operationBehavior", "operationFailures", "authorization"]) {
    const value = behavior.value.get(key);
    requireFact(value instanceof Map && value.has(task.expectedOperation), `missing baseline behavior ${key}`);
    const subset = new Map([[task.expectedOperation, value.get(task.expectedOperation)]]);
    if (key === "authorization") subset.set("scheme", value.get("scheme"));
    commonBehavior.set(key, subset);
  }
  return {
    selectedOperation: task.expectedOperation,
    resolvedReferences: refs,
    authoritativeSources: [api, behavior].map(({ filename, sha256 }) => ({ path: `source/${filename}`, sha256 })),
    loadedDocuments: [
      { path: "resolved/storefront.asyncapi.json", text: stringifyExactJson(resolvedApi) + "\n" },
      { path: "resolved/storefront-behavior.json", text: stringifyExactJson(commonBehavior) + "\n" }
    ]
  };
}

function buildPilot(candidate, tasks) {
  const sets = Object.fromEntries(["full", "compact"].map(profile => [profile, loadDocumentSet(path.join(candidate, profile))]));
  const options = loadTrustedCompleteExampleAdapterOptions(candidate, Object.values(sets));
  const pair = validateCompleteProfilePair(sets.full, sets.compact, options);
  requireFact(pair.diagnostics.length === 0, "pilot candidate profiles are not equivalent");
  const sourceIssues = auditCompleteCandidateSources(candidate, sets, options);
  requireFact(sourceIssues.length === 0, `pilot source audit failed: ${sourceIssues.join("; ")}`);
  const facts = Object.fromEntries(Object.entries(sets).map(([profile, set]) => {
    const result = validateCompleteDocumentSet(set, { ...options, wholeSet: true });
    requireFact(result.diagnostics.length === 0, `invalid ${profile} document set`);
    return [profile, result.facts];
  }));
  const api = sourceDocument(candidate, "storefront.asyncapi.json");
  const behavior = sourceDocument(candidate, "storefront-behavior.json");
  return tasks.map(task => ({
    id: task.id,
    runs: {
      full: docaiRun(facts.full, task, "full"),
      compact: docaiRun(facts.compact, task, "compact"),
      baseline: storefrontBaseline(api, behavior, task)
    }
  }));
}

const inputPath = path.resolve(process.argv[2]);
const input = JSON.parse(fs.readFileSync(inputPath, "utf8"));
process.stdout.write(JSON.stringify(buildPilot(path.dirname(path.dirname(inputPath)), input.tasks)));
