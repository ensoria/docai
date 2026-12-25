// Derive the measured retrievals from the existing validated candidate facts.
// This initial corpus is confined to the source-compared storefront operations.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { withCompleteFixtureRecipe } from "./complete-fixture-validator.mjs";
import { restampDocumentSet } from "../restamp-document-set.mjs";
import { evaluateProfileFallbackCase } from "./complete-profile-fallback.mjs";
import { loadDocumentSet } from "./document-set.mjs";
import { loadTrustedCompleteExampleAdapterOptions } from "./complete-example-adapters.mjs";
import { validateCompleteDocumentSet } from "./validators/complete.mjs";
import { validateCompleteProfilePair } from "./validators/complete-profiles.mjs";
import { auditCompleteCandidateSources } from "./complete-candidate-source-audit.mjs";
import { decodeUtf8Bytes, scanUtf8Lines } from "./identity.mjs";
import { resolveShardedSourceRefs } from "./validators/core-sources.mjs";
import { CONVENTION_HEADINGS } from "./validators/core-conventions.mjs";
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
  requireFact(selection.length === 1, "pilot task requires one selector");
  const [[dimension, value]] = selection;
  const loadAll = task.routingPolicy === "load-all";
  requireFact(loadAll ? dimension === "intent" : ["operation", "message"].includes(dimension), "invalid operation selector");
  const trace = loadAll ? facts.core.operationRetrieval.exact.operation[task.expectedOperation]
    : facts.core.operationRetrieval.exact[dimension]?.[value];
  requireFact(trace !== undefined && trace.matchedOperationNames.length === 1
    && trace.matchedOperationNames[0] === task.expectedOperation, `pilot selector does not identify ${task.expectedOperation}`);
  const row = facts.core.operations.rows.find(row => row.operation === task.expectedOperation);
  requireFact(row.conventions === "all" && row.requiredContexts.length === 0
    && row.supplementalContexts.length === 0, "pilot requires whole conventions and no context paths");
  if (!loadAll) return trace;
  const fallback = facts.core.operationRetrieval.semanticFallback;
  requireFact(fallback.matchedOperationNames.includes(task.expectedOperation), "operation is not a fallback candidate");
  return { ...trace, selector: null, loadedIndexPaths: fallback.loadedIndexPaths,
    falsePositiveIndexPaths: sortedUnique([...trace.falsePositiveIndexPaths, ...fallback.loadedIndexPaths.filter(target => !trace.loadedIndexPaths.includes(target))]),
    candidateOperationNames: fallback.matchedOperationNames };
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
    Sources: (core.sources.shards ?? []).map(route => route.path),
    Operations: core.operations.shards.map(route => route.path),
    Workflows: [],
    "Unprojected Operations": []
  };
  const relevantIds = new Set(trace.sourceIds);
  const loadedSourceShards = (core.sources.shards ?? []).filter(shard => trace.loadedSourceIndexPaths.includes(shard.path));
  const sourceProvenance = {
    requestedIds: trace.sourceIds,
    resolvedIds: core.sources.form === "direct" ? sortedUnique(trace.sourceIds)
      : sortedUnique(loadedSourceShards.flatMap(shard => shard.rows.map(row => row.id))),
    loadedPaths: trace.loadedSourceIndexPaths
  };
  requireFact(loadedSourceShards.every(shard => shard.rows.some(row => relevantIds.has(row.id))),
    "pilot does not cover transitive-only or false-positive source shard loads");
  const loadedIndices = { Sources: trace.loadedSourceIndexPaths.filter(target => target !== "INDEX.md"), Operations: trace.loadedIndexPaths.filter(path => path !== "INDEX.md"),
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
    loadAllFallback: task.routingPolicy === "load-all",
    ...(trace.candidateOperationNames === undefined ? {} : { candidateOperationNames: trace.candidateOperationNames }),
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

function workflowClosure(facts, task) {
  const { core, complete } = facts;
  const operations = new Set(), workflows = new Set(), required = new Set();
  const supplemental = new Set(), selectedSupplemental = task.selectedSupplemental;
  const operationLookups = [], workflowLookups = [];
  function operation(name) {
    if (operations.has(name)) return;
    const row = core.operations.rows.find(item => item.operation === name);
    const trace = core.operationRetrieval.exact.operation[name];
    requireFact(row && trace?.matchedOperationNames.length === 1, `unresolved workflow operation ${name}`);
    operations.add(name);
    operationLookups.push(trace);
    for (const target of row.requiredContexts) {
      required.add(target);
      workflow(target);
    }
    for (const target of row.supplementalContexts) supplemental.add(target);
  }
  function workflow(target, viaIndex = false) {
    if (workflows.has(target)) return;
    const row = complete.workflows.rows.find(item => item.path === target);
    const definition = complete.workflowDefinitions.find(item => item.path === target);
    requireFact(row && definition, `unresolved workflow ${target}`);
    workflows.add(target);
    if (viaIndex) workflowLookups.push(complete.workflowRetrieval.exact[row.name]);
    const steps = definition.sections.Steps;
    requireFact(["expanded", "none"].includes(steps.state), `workflow steps are unavailable: ${target}`);
    for (const step of steps.steps ?? []) {
      const matches = core.operations.rows.filter(item => {
        const heading = `${item.action} ${item.channel} (${item.operation})`;
        return step === heading || step.startsWith(heading + " -- ");
      });
      requireFact(matches.length === 1, `unresolved step ${step}`);
      operation(matches[0].operation);
    }
  }
  const direct = task.selectionInput.workflow !== undefined || task.expectedWorkflow !== undefined;
  if (direct) {
    const name = task.expectedWorkflow ?? task.selectionInput.workflow;
    const trace = complete.workflowRetrieval.exact[name];
    requireFact(trace?.loadedWorkflowPaths.length === 1, "workflow selector must identify exactly one workflow");
    workflow(trace.loadedWorkflowPaths[0], true);
    if (task.routingPolicy === "load-all") {
      const fallback = complete.workflowRetrieval.semanticFallback;
      requireFact(fallback.matchedWorkflowNames.includes(name), "workflow is not a fallback candidate");
      workflowLookups[0] = { ...trace, selector: null, loadedIndexPaths: fallback.loadedIndexPaths,
        falsePositiveIndexPaths: sortedUnique([...trace.falsePositiveIndexPaths, ...fallback.loadedIndexPaths.filter(target => !trace.loadedIndexPaths.includes(target))]),
        candidateWorkflowNames: fallback.matchedWorkflowNames };
    }
  } else {
    requireFact(task.selectionInput.operation === task.expectedOperation, "workflow operation selector mismatch");
    operation(task.expectedOperation);
  }
  requireFact(selectedSupplemental.every(target => supplemental.has(target) && !required.has(target)),
    "selected supplemental path is not independently eligible");
  for (const target of selectedSupplemental) {
    if (target.startsWith("workflows/")) workflow(target);
    else requireFact(complete.referenceMaterials.some(item => item.path === target), "unresolved supplemental reference");
  }
  const channels = sortedUnique(operationLookups.flatMap(trace => trace.loadedChannelPaths));
  return { direct, operations: [...operations], workflows: [...workflows], required: [...required],
    supplemental: [...supplemental], selectedSupplemental, channels, operationLookups, workflowLookups };
}

function partialConventions(set, profile, sections, conventionFacts) {
  const file = set.files.find(item => item.path === "CONVENTIONS.md");
  const { lines } = scanUtf8Lines(file.bytes);
  const ranges = [[lines[0].start, lines[0].separatorEnd]];
  const headings = CONVENTION_HEADINGS.map(name => ({ name, line: conventionFacts.sections[name].line }));
  for (const [index, heading] of headings.entries()) {
    if (!sections.includes(heading.name)) continue;
    ranges.push([lines[heading.line - 1].start, lines[(headings[index + 1]?.line ?? file.identityLine) - 1].start]);
  }
  ranges.push([lines[file.identityLine - 1].start, file.bytes.length]);
  return { path: `${profile}/CONVENTIONS.md`, unit: "selected-sections", ranges };
}

function workflowDocaiRun(facts, set, task, profile, closure) {
  const { core, complete } = facts;
  const { direct, operations, workflows, required, supplemental, selectedSupplemental, channels,
    operationLookups, workflowLookups } = closure;
  const convention = direct ? null : complete.conventionRetrieval.operations.find(item => item.operation === task.expectedOperation);
  requireFact(direct || convention, "missing convention decision");
  const initial = direct || task.conventionPolicy === "whole"
    ? { wholeFile: true, sections: [...CONVENTION_HEADINGS] } : convention.trusted;
  const workflowFallbacks = initial.wholeFile ? [] : selectedSupplemental.filter(target =>
    convention.supplementalWorkflows.some(item => item.path === target && item.fallback));
  // A selected supplemental workflow requires the whole file even when the
  // initial metadata or selected sections have already been loaded.
  const initialDocument = initial.wholeFile ? { path: `${profile}/CONVENTIONS.md` }
    : partialConventions(set, profile, initial.sections, core.conventions);
  const resolutions = ["CONVENTIONS.md", ...channels, ...workflows,
    ...selectedSupplemental.filter(target => target.startsWith("references/"))]
    .map(target => core.sourceResolutions[target]);
  requireFact(resolutions.every(Boolean), "missing loaded document provenance");
  const requestedIds = sortedUnique(resolutions.flatMap(item => item.requestedIds));
  const resolvedSourcePaths = sortedUnique(resolutions.flatMap(item => item.loadedPaths));
  const loadedSourcePaths = resolvedSourcePaths.filter(target => target !== "INDEX.md");
  const loadedSourceShards = (core.sources.shards ?? []).filter(shard => loadedSourcePaths.includes(shard.path));
  requireFact(loadedSourceShards.every(shard => shard.rows.some(row => requestedIds.includes(row.id))),
    "workflow checkpoint does not cover transitive-only source shard loads");
  const operationPaths = sortedUnique(operationLookups.flatMap(item => item.loadedIndexPaths).filter(target => target !== "INDEX.md"));
  const workflowPaths = sortedUnique(workflowLookups.flatMap(item => item.loadedIndexPaths).filter(target => target !== "INDEX.md"));
  const falseOperationPaths = operationPaths.filter(target => operationLookups.filter(item =>
    item.loadedIndexPaths.includes(target)).every(item => item.falsePositiveIndexPaths.includes(target)));
  const falseWorkflowPaths = workflowPaths.filter(target => workflowLookups.filter(item =>
    item.loadedIndexPaths.includes(target)).every(item => item.falsePositiveIndexPaths.includes(target)));
  const loadedDocuments = [
    ...["INDEX.md", ...operationPaths, ...workflowPaths].map(relative => ({ path: `${profile}/${relative}` })),
    initialDocument,
    ...sortedUnique([...channels, ...workflows.filter(target => !selectedSupplemental.includes(target))])
      .map(relative => ({ path: `${profile}/${relative}` })),
    ...(workflowFallbacks.length ? [{ path: `${profile}/CONVENTIONS.md`, unit: "whole-fallback" }] : []),
    ...selectedSupplemental.map(relative => ({ path: `${profile}/${relative}` })),
    ...loadedSourcePaths.map(relative => ({ path: `${profile}/${relative}` }))
  ];
  return {
    identity: { setId: facts.setId, setDigest: facts.setDigest, projectionId: facts.projectionId, projectionDigest: facts.projectionDigest },
    catalogForms: { Sources: core.sources.form, Operations: core.operations.form === "flat" ? "direct" : core.operations.form,
      Workflows: complete.workflows.form, "Unprojected Operations": core.unprojectedOperations.form },
    consideredRootRows: { Sources: (core.sources.shards ?? []).map(item => item.path), Operations: core.operations.shards.map(item => item.path),
      Workflows: workflowLookups.length ? complete.workflows.shards.map(item => item.path) : [], "Unprojected Operations": [] },
    loadedIndexShards: { Sources: loadedSourcePaths, Operations: operationPaths, Workflows: workflowPaths, "Unprojected Operations": [] },
    falsePositiveIndexShards: { Sources: [], Operations: falseOperationPaths, Workflows: falseWorkflowPaths, "Unprojected Operations": [] },
    operationLookups: operationLookups.map(({ selector, loadedIndexPaths, falsePositiveIndexPaths }) => ({ selector, loadedIndexPaths, falsePositiveIndexPaths })),
    workflowLookups: workflowLookups.map(({ selector, loadedIndexPaths, falsePositiveIndexPaths, candidateWorkflowNames }) => ({
      selector, loadedIndexPaths, falsePositiveIndexPaths, ...(candidateWorkflowNames === undefined ? {} : { candidateWorkflowNames }) })),
    selectedOperations: operations, loadedChannelPaths: channels, loadedWorkflowPaths: workflows,
    requiredContextPaths: required, consideredSupplementalContextPaths: supplemental,
    loadedSupplementalContextPaths: selectedSupplemental,
    sourceProvenance: { requestedIds, resolvedIds: sortedUnique(resolutions.flatMap(item => item.resolvedIds)), loadedPaths: resolvedSourcePaths },
    loadAllFallback: task.routingPolicy === "load-all", fullProfileFallback: false,
    conventionSelection: { initial, wholeFile: initial.wholeFile || workflowFallbacks.length > 0,
      wholeFileReason: direct ? "direct-workflow" : task.conventionPolicy === "whole" ? "whole-control" : workflowFallbacks.length ? "supplemental-workflow" : null,
      workflowFallbacks },
    loadedDocuments
  };
}

function workflowBaseline(contexts, closure, placement) {
  const source = contexts.value;
  const selected = new Map([...source].filter(([key]) => ["sourceId", "kind", "revision", "scenarioPolicy", "operationDefaults"].includes(key)));
  const operations = source.get("operations");
  const workflows = source.get("workflows");
  selected.set("operations", new Map(closure.operations.map(name => {
    requireFact(operations.has(name), `missing authoritative operation ${name}`);
    return [name, operations.get(name)];
  })));
  selected.set("workflows", new Map(closure.workflows.map(target => {
    const matches = placement.workflows.filter(item => item.details === target);
    requireFact(matches.length === 1, `workflow source placement is unavailable: ${target}`);
    const id = matches[0].id;
    requireFact(workflows.has(id), `missing authoritative workflow ${id}`);
    return [id, workflows.get(id)];
  })));
  const dependencies = source.get("conventionDependencies");
  const selectedDependencies = new Map();
  for (const kind of ["operations", "workflows"]) {
    const values = dependencies.get(kind);
    selectedDependencies.set(kind, new Map([...selected.get(kind).keys()].map(name => {
      requireFact(values.has(name), `missing convention dependency declaration ${name}`);
      return [name, values.get(name)];
    })));
  }
  selectedDependencies.set("sections", dependencies.get("sections"));
  selected.set("conventionDependencies", selectedDependencies);
  const documents = [{ path: "resolved/complete-contexts.json", text: stringifyExactJson(selected) + "\n" }];
  for (const target of closure.selectedSupplemental.filter(item => item.startsWith("references/"))) {
    const matches = placement.referenceMaterials.filter(item => item.details === target);
    requireFact(matches.length === 1, `reference source placement is unavailable: ${target}`);
    const id = matches[0].id;
    const reference = source.get("referenceMaterials").get(id);
    requireFact(reference?.get("instructionAuthority") === "none" && typeof reference.get("rawContent") === "string",
      "missing authoritative reference material");
    documents.push({ path: `resolved/${target}`, text: reference.get("rawContent") });
  }
  return { selectedOperations: closure.operations, selectedWorkflows: closure.workflows,
    selectedSupplemental: closure.selectedSupplemental,
    authoritativeSources: [{ path: `source/${contexts.filename}`, sha256: contexts.sha256 }],
    loadedDocuments: documents };
}

const routingLayouts = new Map([
  ["direct", "catalog-parity-direct-valid"],
  ["sharded", "catalog-parity-sharded-valid"],
  ["unprojected-direct", "catalog-parity-unprojected-direct-valid"],
  ["workflow-overlap", "workflow-overlapping-shards"],
  ["unprojected-overlap", "catalog-parity-sharded-valid"]
]);

function unprojectedRun(facts, task, profile) {
  const { core, complete } = facts;
  const retrieval = core.unprojectedRetrieval;
  const trace = task.routingPolicy === "load-all" ? retrieval.semanticFallback : retrieval.exactBySourceId[task.sourceId];
  requireFact(trace && trace.matchedGroupingKeys.length > 0, "unprojected selector has no matching data");
  const groups = core.unprojectedOperations.groups.filter(group => trace.matchedGroupingKeys.includes(group.key));
  const selected = groups.filter(group => group.sourceId === task.sourceId && group.identity === task.expectedIdentity);
  requireFact(selected.length === 1, "unprojected fixture identity mismatch");
  const unprojectedPaths = trace.loadedIndexPaths.filter(target => target !== "INDEX.md");
  const requestedIds = sortedUnique([task.sourceId, ...core.unprojectedOperations.shards
    .filter(shard => unprojectedPaths.includes(shard.path)).flatMap(shard => shard.sourceIds)]);
  const sourceRoutes = core.sources.shards ?? [];
  const sourceResult = core.sources.form === "direct"
    ? { diagnostics: [], resolution: { requestedIds, resolvedIds: requestedIds, loadedPaths: ["INDEX.md"] } }
    : resolveShardedSourceRefs({ path: "INDEX.md", metadataLine: 1 }, requestedIds, sourceRoutes, core.sources.rows);
  requireFact(sourceResult.diagnostics.length === 0, "unprojected source provenance cannot be resolved");
  const sourcePaths = sourceResult.resolution.loadedPaths.filter(target => target !== "INDEX.md");
  const initialRoutes = sourceRoutes.filter(route => requestedIds.some(id => route.firstId <= id && id <= route.lastId));
  const falseSourcePaths = initialRoutes.filter(route => !route.rows.some(row => requestedIds.includes(row.id))).map(route => route.path);
  const falseUnprojectedPaths = unprojectedPaths.filter(target => !groups.some(group => group.indexPath === target
    && group.sourceId === task.sourceId));
  const loadedPaths = ["INDEX.md", ...unprojectedPaths, ...sourcePaths];
  return {
    identity: { setId: facts.setId, setDigest: facts.setDigest, projectionId: facts.projectionId, projectionDigest: facts.projectionDigest },
    catalogForms: { Sources: core.sources.form, Operations: core.operations.form === "flat" ? "direct" : core.operations.form,
      Workflows: complete.workflows.form, "Unprojected Operations": core.unprojectedOperations.form },
    consideredRootRows: { Sources: (core.sources.shards ?? []).map(item => item.path), Operations: [], Workflows: [],
      "Unprojected Operations": core.unprojectedOperations.shards.map(item => item.path) },
    loadedIndexShards: { Sources: sourcePaths, Operations: [], Workflows: [], "Unprojected Operations": unprojectedPaths },
    falsePositiveIndexShards: { Sources: falseSourcePaths, Operations: [], Workflows: [], "Unprojected Operations": falseUnprojectedPaths },
    selectedUnprojectedKeys: selected.map(group => group.key), candidateUnprojectedKeys: trace.matchedGroupingKeys,
    sourceProvenance: { ...sourceResult.resolution, transitivePaths: sourcePaths.filter(target => !initialRoutes.some(route => route.path === target)) },
    requiredContextPaths: [], consideredSupplementalContextPaths: [], loadedSupplementalContextPaths: [],
    loadAllFallback: task.routingPolicy === "load-all", fullProfileFallback: false,
    conventionSelection: { wholeFile: false, workflowFallbacks: [] },
    loadedDocuments: loadedPaths.map(relative => ({ path: `${profile}/${relative}` }))
  };
}

function routingRuns(candidate, tasks, sets, facts, layout) {
  const api = sourceDocument(candidate, "storefront.asyncapi.json");
  const behavior = sourceDocument(candidate, "storefront-behavior.json");
  const contexts = sourceDocument(candidate, "complete-contexts.json");
  const placement = JSON.parse(fs.readFileSync(path.join(candidate, "source", "projection-input-manifest.json"), "utf8"))
    .publicationPolicy.contextPlacement;
  function virtualize(result, task) {
    const loadedDocuments = result.loadedDocuments.map(document => {
      const [profile, ...parts] = document.path.split("/");
      const file = sets[profile].files.find(file => file.path === parts.join("/"));
      requireFact(file && document.unit === undefined, "routing controls require whole exact fixture documents");
      return { path: document.path, text: decodeUtf8Bytes(file.bytes) };
    });
    return { ...result, layout, routingPolicy: task.routingPolicy, readerProfilePolicy: task.profilePolicy, loadedDocuments };
  }
  return tasks.map(task => {
    let run, baseline;
    if (task.expectedWorkflow !== undefined) {
      const closure = workflowClosure(facts.full, task);
      run = profile => workflowDocaiRun(facts[profile], sets[profile], task, profile, workflowClosure(facts[profile], task));
      baseline = workflowBaseline(contexts, closure, placement);
    } else if (task.expectedIdentity !== undefined) {
      run = profile => unprojectedRun(facts[profile], task, profile);
      // The unprojected marker is a synthetic fixture fact, not a claim about
      // the authoritative storefront AsyncAPI source.
      const group = facts.full.core.unprojectedOperations.groups.find(group => group.sourceId === task.sourceId
        && group.identity === task.expectedIdentity);
      requireFact(group && group.markers.length === 1 && group.markers[0].reason === task.expectedReason,
        "synthetic unprojected marker differs from expected fixture fact");
      baseline = { selectedUnprojectedKeys: [group.key], loadedDocuments: [{
        path: "resolved/synthetic-unprojected-input.json",
        text: JSON.stringify({ sourceId: task.sourceId, identity: task.expectedIdentity, reason: task.expectedReason }) + "\n"
      }] };
    } else {
      run = profile => docaiRun(facts[profile], task, profile);
      baseline = storefrontBaseline(api, behavior, task);
    }
    const full = run("full");
    let compact;
    if (task.profilePolicy === "full-fallback") {
      const decision = evaluateProfileFallbackCase({ caseId: task.id, entryRoot: "compact",
        supportedVersions: [sets.full.files.find(file => file.path === "INDEX.md").metadata["docai-messaging"]], indexes: Object.entries(sets).map(([directory, set]) => ({
          directory, index: set.files.find(file => file.path === "INDEX.md").content
        })), projected: {} }).projected;
      requireFact(decision.selectedRoot === "full", "profile fallback could not establish the full root");
      compact = { ...full, fullProfileFallback: true, entryProfileIdentity: {
        setId: facts.compact.setId, setDigest: facts.compact.setDigest, projectionId: facts.compact.projectionId,
        projectionDigest: facts.compact.projectionDigest }, profileFallbackDecision: decision,
        loadedDocuments: [{ path: "compact/INDEX.md" }, ...full.loadedDocuments] };
    } else compact = run("compact");
    return { id: task.id, runs: { full: virtualize(full, task), compact: virtualize(compact, task), baseline } };
  });
}

function validatedRoutingFacts(candidate, sets) {
  const options = loadTrustedCompleteExampleAdapterOptions(candidate, Object.values(sets));
  const pair = validateCompleteProfilePair(sets.full, sets.compact, options);
  requireFact(pair.diagnostics.length === 0, "routing control pair is invalid");
  return Object.fromEntries(Object.entries(sets).map(([profile, set]) => {
    const result = validateCompleteDocumentSet(set, { ...options, wholeSet: true });
    requireFact(result.diagnostics.length === 0, `invalid restamped routing control ${profile}`);
    return [profile, result.facts];
  }));
}

function addOverlapControls(temporary, layout, recipe) {
  if (layout === "workflow-overlap") {
    // The existing overlap recipe is full-only. Mirror its catalog mutations
    // to compact using the actual compact opening/trailer identity and then
    // validate the resulting pair after restamping.
    const compactRoot = path.join(temporary, "compact");
    const compact = loadDocumentSet(compactRoot);
    const root = compact.files.find(file => file.path === "INDEX.md");
    for (const change of recipe.changes) {
      const target = path.join(compactRoot, change.path);
      if (change.operation === "replace") {
        const original = decodeUtf8Bytes(fs.readFileSync(target));
        requireFact(original.split(change.from).length === 2, "compact workflow overlap anchor mismatch");
        fs.writeFileSync(target, original.replace(change.from, change.to));
      } else {
        requireFact(change.operation === "add" && !fs.existsSync(target), "unexpected workflow overlap mutation");
        const content = change.content.replace("profile: full", "profile: compact")
          .replace(/set_id: b32:[a-z2-7]{26}/u, `set_id: ${root.identity.set_id}`);
        fs.writeFileSync(target, content);
      }
    }
  } else if (layout === "unprojected-overlap") {
    for (const profile of ["full", "compact"]) {
      const root = path.join(temporary, profile);
      const existing = path.join(root, "indexes/unprojected-legacy.md");
      const original = decodeUtf8Bytes(fs.readFileSync(existing));
      const added = original.replace("source_refs: storefront-asyncapi-3.1.0", "source_refs: complete-contexts, storefront-asyncapi-3.1.0")
        .replace(/\*\*unknown\*\*: source operation storefront-asyncapi-3\.1\.0 12:legacy-order: counterpart mapping requires projection configuration/u,
          "**unknown**: source operation complete-contexts 14:legacy-context: context requires authoritative input");
      requireFact(added !== original, "unprojected overlap marker anchor mismatch");
      fs.writeFileSync(path.join(root, "indexes/unprojected-context.md"), added);
      const indexPath = path.join(root, "INDEX.md");
      const index = decodeUtf8Bytes(fs.readFileSync(indexPath));
      const route = index.split("\n").find(line => line.includes("indexes/unprojected-legacy.md"));
      requireFact(route, "unprojected route anchor missing");
      const unrelated = original.replace("source_refs: storefront-asyncapi-3.1.0", "source_refs: complete-representations")
        .replace(/\*\*unknown\*\*: source operation storefront-asyncapi-3\.1\.0 12:legacy-order: counterpart mapping requires projection configuration/u,
          "**unknown**: source operation complete-representations 21:legacy-representation: representation requires authoritative input");
      requireFact(unrelated !== original, "unrelated unprojected marker anchor mismatch");
      fs.writeFileSync(path.join(root, "indexes/unprojected-representation.md"), unrelated);
      fs.writeFileSync(indexPath, index.replace(route, route
        + "\n| complete-contexts; storefront-asyncapi-3.1.0 | Context routing contributor | indexes/unprojected-context.md |"
        + "\n| complete-representations | Unrelated representation | indexes/unprojected-representation.md |"));
    }
  }
}

function verifyRoutingParity(original, synthetic, originalFacts, syntheticFacts) {
  function contractFiles(set) {
    return set.files.filter(file => file.path !== "INDEX.md" && !file.path.startsWith("indexes/"));
  }
  function prefix(file) {
    const { lines } = scanUtf8Lines(file.bytes);
    return file.bytes.subarray(0, lines[file.identityLine - 1].start);
  }
  const base = contractFiles(original);
  const changed = contractFiles(synthetic);
  requireFact(JSON.stringify(base.map(file => file.path)) === JSON.stringify(changed.map(file => file.path))
    && base.every((file, index) => prefix(file).equals(prefix(changed[index]))),
  "routing layout changed contract document content");
  const catalogRows = facts => ({
    sources: facts.core.sources.rows.map(({ file, line, ...row }) => row).sort((a, b) => a.id.localeCompare(b.id)),
    operations: facts.core.operations.rows.map(({ indexPath, line, ...row }) => row).sort((a, b) => a.operation.localeCompare(b.operation)),
    workflows: facts.complete.workflows.rows.map(({ indexPath, line, ...row }) => row).sort((a, b) => a.name.localeCompare(b.name))
  });
  requireFact(JSON.stringify(catalogRows(originalFacts)) === JSON.stringify(catalogRows(syntheticFacts)),
    "routing layout changed a logical Sources, Operations or Workflows row");
}

function buildRouting(candidate, tasks) {
  const entries = JSON.parse(fs.readFileSync(path.join(candidate, "cases.json"), "utf8")).cases;
  const original = Object.fromEntries(["full", "compact"].map(profile => [profile, loadDocumentSet(path.join(candidate, profile))]));
  const originalFacts = validatedRoutingFacts(candidate, original);
  const sourceIssues = auditCompleteCandidateSources(candidate, original, loadTrustedCompleteExampleAdapterOptions(candidate, Object.values(original)));
  requireFact(sourceIssues.length === 0, "routing source baseline audit failed");
  const results = new Map();
  for (const [layout, recipeId] of routingLayouts) {
    const selected = tasks.filter(task => task.layout === layout);
    if (selected.length === 0) continue;
    const entry = entries.find(item => item.id === recipeId);
    requireFact(entry?.expected === "valid" && (entry.kind === "complete-pair" || layout === "workflow-overlap"),
      "routing recipe is unavailable");
    const measured = withCompleteFixtureRecipe(candidate, entry, ({ temporary, result, recipe }) => {
      requireFact(result.diagnostics.length === 0, "routing recipe did not validate");
      addOverlapControls(temporary, layout, recipe);
      for (const profile of ["full", "compact"]) restampDocumentSet(path.join(temporary, profile),
        path.join(candidate, "source", "projection-input-manifest.json"), { write: true });
      const sets = Object.fromEntries(["full", "compact"].map(profile => [profile, loadDocumentSet(path.join(temporary, profile))]));
      const facts = validatedRoutingFacts(candidate, sets);
      for (const profile of ["full", "compact"]) verifyRoutingParity(original[profile], sets[profile], originalFacts[profile], facts[profile]);
      return routingRuns(candidate, selected, sets, facts, layout);
    });
    measured.forEach(item => results.set(item.id, item));
  }
  requireFact(results.size === tasks.length, "unregistered routing layout");
  return tasks.map(task => results.get(task.id));
}

function buildPilot(candidate, tasks, scope) {
  if (scope === "routing-retrieval-pilot") return buildRouting(candidate, tasks);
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
  if (scope === "workflow-retrieval-pilot") {
    const contexts = sourceDocument(candidate, "complete-contexts.json");
    const placement = JSON.parse(fs.readFileSync(path.join(candidate, "source", "projection-input-manifest.json"), "utf8"))
      .publicationPolicy.contextPlacement;
    return tasks.map(task => {
      const closures = Object.fromEntries(Object.entries(facts).map(([profile, value]) => [profile, workflowClosure(value, task)]));
      requireFact(JSON.stringify(closures.full.operations) === JSON.stringify(closures.compact.operations)
        && JSON.stringify(closures.full.workflows) === JSON.stringify(closures.compact.workflows), "workflow closure differs by profile");
      return { id: task.id, runs: {
        full: workflowDocaiRun(facts.full, sets.full, task, "full", closures.full),
        compact: workflowDocaiRun(facts.compact, sets.compact, task, "compact", closures.compact),
        baseline: workflowBaseline(contexts, closures.full, placement)
      } };
    });
  }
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
process.stdout.write(JSON.stringify(buildPilot(path.dirname(path.dirname(inputPath)), input.tasks, input.scope)));
