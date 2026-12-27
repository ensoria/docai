import { objectKeys, requireValue, uniqueStrings, safeRelative } from "./complete-corpus-contract.mjs";
import { CONVENTION_HEADINGS } from "./validators/core-conventions.mjs";

import { resolveConventionDependencyClosure } from "./complete-convention-source-audit.mjs";

function headings(value) {
  uniqueStrings(value, "convention dependencies");
  requireValue(value.every(name => CONVENTION_HEADINGS.includes(name)), "unknown convention heading");
}

function workflowPaths(value) {
  uniqueStrings(value, "workflow paths");
  for (const path of value) {
    safeRelative(path);
    requireValue(path.startsWith("workflows/") && path.endsWith(".md"), "invalid workflow path");
  }
}

function dependencyRecord(record, kind) {
  requireValue(record !== null && typeof record === "object" && !Array.isArray(record), "invalid convention dependency registry");
  for (const [name, entry] of Object.entries(record)) {
    if (kind === "workflow") workflowPaths([name]);
    else uniqueStrings([name], "operation name");
    const edges = kind === "operation" ? "requiredWorkflows" : "steps";
    objectKeys(entry, ["dependencies", edges, ...(kind === "operation" ? ["supplementalWorkflows"] : [])],
      [], "convention dependency source");
    if (entry.dependencies !== null) headings(entry.dependencies);
    if (entry[edges] !== null) {
      if (kind === "operation") workflowPaths(entry[edges]);
      else uniqueStrings(entry[edges], "workflow step operation names");
    }
    if (kind === "operation") {
      workflowPaths(entry.supplementalWorkflows);
      requireValue(entry.supplementalWorkflows.every(path => !entry.requiredWorkflows?.includes(path)),
        "workflow cannot be both required and supplemental");
    }
  }
}

function selection(sections) {
  return { wholeFile: sections.length === CONVENTION_HEADINGS.length, sections };
}

function validateSelection(value) {
  objectKeys(value, ["wholeFile", "sections"], [], "convention retrieval selection");
  requireValue(typeof value.wholeFile === "boolean", "invalid convention retrieval selection");
  headings(value.sections);
}

export function validateConventionDependencyProjection(projected) {
  objectKeys(projected, ["closureKnown", "neededSections", "selectorClosed", "initial", "final", "supplementalFallbacks"],
    [], "convention dependency projection");
  requireValue([projected.closureKnown, projected.selectorClosed].every(value => value === null || typeof value === "boolean"),
    "invalid convention closure result");
  if (projected.neededSections !== null) headings(projected.neededSections);
  validateSelection(projected.initial);
  validateSelection(projected.final);
  workflowPaths(projected.supplementalFallbacks);
}

export function evaluateConventionDependencyCase(entry) {
  objectKeys(entry, ["caseId", "model", "task", "projected"], [], "convention dependency case");
  const { model, task } = entry;
  objectKeys(model, ["operations", "workflows", "sections"], [], "convention dependency model");
  dependencyRecord(model.operations, "operation");
  dependencyRecord(model.workflows, "workflow");
  objectKeys(model.sections, [], CONVENTION_HEADINGS, "convention section dependencies");
  for (const dependencies of Object.values(model.sections)) if (dependencies !== null) headings(dependencies);
  objectKeys(task, ["kind", "name", "selector", "selectedSupplemental", "independentWorkflowProofs",
    "trustedSelector", "publicationScopeVerified", "measuredSavings", "reader"], [], "convention retrieval task");
  requireValue(["operation", "workflow"].includes(task.kind) && typeof task.name === "string"
    && ["core", "complete"].includes(task.reader)
    && [task.trustedSelector, task.publicationScopeVerified, task.measuredSavings].every(value => typeof value === "boolean"),
  "invalid convention retrieval task");
  workflowPaths(task.selectedSupplemental);
  workflowPaths(task.independentWorkflowProofs);
  if (![null, "all", "none"].includes(task.selector)) headings(task.selector);

  const whole = selection([...CONVENTION_HEADINGS]);
  if (task.kind === "workflow") {
    requireValue(Object.hasOwn(model.workflows, task.name) && task.selector === null
      && task.selectedSupplemental.length === 0, "invalid direct workflow selection");
    return { projected: { closureKnown: null, neededSections: null, selectorClosed: null,
      initial: whole, final: whole, supplementalFallbacks: [] } };
  }
  requireValue(Object.hasOwn(model.operations, task.name), "unknown selected operation");
  requireValue(task.selectedSupplemental.every(path => Object.hasOwn(model.workflows, path)
    && model.operations[task.name].supplementalWorkflows.includes(path)), "invalid supplemental workflow selection");
  const resolve = (kind, name) => {
    const registry = kind === "operation" ? model.operations : kind === "workflow" ? model.workflows : model.sections;
    if (!Object.hasOwn(registry, name)) return null;
    const node = registry[name];
    if (kind === "section") return node === null ? null : node.map(section => ["section", section]);
    const targets = kind === "operation" ? node.requiredWorkflows : node.steps;
    if (node.dependencies === null || targets === null) return null;
    return [...node.dependencies.map(section => ["section", section]),
      ...targets.map(target => [kind === "operation" ? "workflow" : "operation", target])];
  };
  const selected = Array.isArray(task.selector) ? task.selector : [];
  const proof = resolveConventionDependencyClosure([["operation", task.name], ...selected.map(name => ["section", name])], resolve);
  const containsClosure = (closure, sections) => closure.known && [...closure.needed].every(name => sections.includes(name));
  const selectorClosed = task.selector === null || task.selector === "all" || containsClosure(proof, selected);
  const selective = task.reader === "complete" && task.trustedSelector && task.publicationScopeVerified
    && task.measuredSavings && task.selector !== null && task.selector !== "all" && selectorClosed;
  const initial = selective ? selection(selected) : whole;
  let final = initial;
  const supplementalFallbacks = [];
  for (const path of task.selectedSupplemental) {
    if (final.wholeFile) break;
    const independent = task.independentWorkflowProofs.includes(path)
      && containsClosure(resolveConventionDependencyClosure([["workflow", path]], resolve), initial.sections);
    if (!independent) {
      supplementalFallbacks.push(path);
      final = whole;
    }
  }
  return { projected: { closureKnown: proof.known,
    neededSections: proof.known ? CONVENTION_HEADINGS.filter(name => proof.needed.has(name)) : null,
    selectorClosed, initial, final, supplementalFallbacks } };
}
