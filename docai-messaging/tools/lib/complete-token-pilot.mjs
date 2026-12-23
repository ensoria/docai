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
import { decodeUtf8Bytes, scanUtf8Lines } from "./identity.mjs";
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
  const direct = task.selectionInput.workflow !== undefined;
  if (direct) {
    const trace = complete.workflowRetrieval.exact[task.selectionInput.workflow];
    requireFact(trace?.loadedWorkflowPaths.length === 1, "workflow selector must identify exactly one workflow");
    workflow(trace.loadedWorkflowPaths[0], true);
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
  const loadedSourcePaths = sortedUnique(resolutions.flatMap(item => item.loadedPaths));
  const loadedSourceShards = core.sources.shards.filter(shard => loadedSourcePaths.includes(shard.path));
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
    consideredRootRows: { Sources: core.sources.shards.map(item => item.path), Operations: core.operations.shards.map(item => item.path),
      Workflows: workflowLookups.length ? complete.workflows.shards.map(item => item.path) : [], "Unprojected Operations": [] },
    loadedIndexShards: { Sources: loadedSourcePaths, Operations: operationPaths, Workflows: workflowPaths, "Unprojected Operations": [] },
    falsePositiveIndexShards: { Sources: [], Operations: falseOperationPaths, Workflows: falseWorkflowPaths, "Unprojected Operations": [] },
    operationLookups: operationLookups.map(({ selector, loadedIndexPaths, falsePositiveIndexPaths }) => ({ selector, loadedIndexPaths, falsePositiveIndexPaths })),
    workflowLookups: workflowLookups.map(({ selector, loadedIndexPaths, falsePositiveIndexPaths }) => ({ selector, loadedIndexPaths, falsePositiveIndexPaths })),
    selectedOperations: operations, loadedChannelPaths: channels, loadedWorkflowPaths: workflows,
    requiredContextPaths: required, consideredSupplementalContextPaths: supplemental,
    loadedSupplementalContextPaths: selectedSupplemental,
    sourceProvenance: { requestedIds, resolvedIds: sortedUnique(resolutions.flatMap(item => item.resolvedIds)), loadedPaths: loadedSourcePaths },
    loadAllFallback: false, fullProfileFallback: false,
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

function buildPilot(candidate, tasks, scope) {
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
