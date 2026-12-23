import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadDocumentSet } from "./document-set.mjs";
import { loadTrustedCompleteExampleAdapterOptions } from "./complete-example-adapters.mjs";
import { validateCompleteDocumentSet } from "./validators/complete.mjs";
import { validateCompleteProfilePair } from "./validators/complete-profiles.mjs";
import { decodeUtf8Bytes } from "./identity.mjs";
import { assertCorpusFacts, containedPath, objectKeys, readCorpusJson, requireValue, safeRelative,
  uniqueStrings } from "./complete-corpus-contract.mjs";

function exactMutationText(text) {
  requireValue(decodeUtf8Bytes(Buffer.from(text, "utf8")) === text,
    "unpaired surrogate in mutation contents cannot be represented as exact UTF-8");
  return text;
}

function decodeReplacementBytes(source) {
  requireValue(typeof source === "string", "binary replacement requires canonical Base64");
  const bytes = Buffer.from(source, "base64");
  requireValue(bytes.toString("base64") === source, "binary replacement requires canonical Base64");
  return bytes;
}

export function validateCompleteFixtureRecipe(root, entry) {
  return withCompleteFixtureRecipe(root, entry, ({ result, recipe }) => ({ ...result, mode: recipe.mode }));
}

export function withCompleteFixtureRecipe(root, entry, consume) {
  const recipe = readCorpusJson(containedPath(root, entry.path));
  objectKeys(recipe, ["mode", "changes", "assertions"], ["workflowSemanticPaths"], "recipe");
  requireValue(Array.isArray(recipe.changes) && Array.isArray(recipe.assertions), "recipe changes/assertions must be arrays");
  requireValue(recipe.mode === (recipe.changes.length === 0 ? "whole-set" : "task-scoped"), "recipe mode differs from mutation layer");
  requireValue(entry.expected !== "valid" || recipe.assertions.length > 0, "valid recipe needs a literal fact assertion");
  if (Object.hasOwn(recipe, "workflowSemanticPaths")) {
    requireValue(entry.kind !== "complete-pair", "workflow semantic selection requires one profile");
    if (recipe.workflowSemanticPaths !== null) {
      uniqueStrings(recipe.workflowSemanticPaths, "workflow semantic selection");
      recipe.workflowSemanticPaths.forEach(safeRelative);
    }
  }
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "docai-complete-corpus-"));
  try {
    for (const profile of ["full", "compact"]) fs.cpSync(path.join(root, profile), path.join(temporary, profile), { recursive: true });
    for (const change of recipe.changes) {
      objectKeys(change, ["profile", "path", "operation"], ["from", "to", "toBase64", "content"], "recipe change");
      requireValue(["full", "compact"].includes(change.profile) && ["replace", "add", "remove"].includes(change.operation), "invalid change operation/profile");
      safeRelative(change.path);
      requireValue(change.path.endsWith(".md"), "recipe changes require document paths");
      if (entry.kind !== "complete-pair") requireValue(change.profile === entry.kind.slice("complete-".length), "change escapes selected profile");
      const target = containedPath(path.join(temporary, change.profile), change.path, { exists: change.operation !== "add" });
      if (change.operation === "replace") {
        objectKeys(change, ["profile", "path", "operation", "from"], ["to", "toBase64"], "replace change");
        const binary = Object.hasOwn(change, "toBase64");
        requireValue(binary !== Object.hasOwn(change, "to"), "replace requires exactly one replacement");
        requireValue(typeof change.from === "string" && change.from.length > 0, "invalid replacement anchor");
        const anchor = exactMutationText(change.from);
        const original = decodeUtf8Bytes(fs.readFileSync(target));
        const offset = original.indexOf(anchor);
        requireValue(offset >= 0 && original.indexOf(anchor, offset + 1) === -1,
          `exact anchor mismatch: ${change.profile}/${change.path}`);
        const before = original.slice(0, offset);
        const after = original.slice(offset + anchor.length);
        if (binary) {
          fs.writeFileSync(target, Buffer.concat([Buffer.from(before), decodeReplacementBytes(change.toBase64), Buffer.from(after)]));
        } else {
          requireValue(typeof change.to === "string", "invalid replacement text");
          fs.writeFileSync(target, before + exactMutationText(change.to) + after);
        }
      } else if (change.operation === "add") {
        objectKeys(change, ["profile", "path", "operation", "content"], [], "add change");
        requireValue(!fs.existsSync(target) && typeof change.content === "string", "add requires absent path and text content");
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, exactMutationText(change.content));
      } else {
        objectKeys(change, ["profile", "path", "operation"], [], "remove change");
        requireValue(fs.statSync(target).isFile(), "remove requires a file");
        fs.unlinkSync(target);
      }
    }
    const full = loadDocumentSet(path.join(temporary, "full"));
    const compact = loadDocumentSet(path.join(temporary, "compact"));
    const differentProjections = full.files.find(file => file.path === "INDEX.md")?.identity?.projection_digest
      !== compact.files.find(file => file.path === "INDEX.md")?.identity?.projection_digest;
    // Identity-drift recipes can compare ordinary documents without granting
    // either projection access to publication-scoped example adapters.
    const adapterOptions = recipe.mode === "task-scoped" && entry.kind === "complete-pair" && differentProjections
      ? {} : loadTrustedCompleteExampleAdapterOptions(root, [full, compact]);
    const options = { ...adapterOptions,
      wholeSet: recipe.mode === "whole-set", workflowSemanticPaths: recipe.workflowSemanticPaths };
    const result = entry.kind === "complete-pair" ? validateCompleteProfilePair(full, compact, options)
      : validateCompleteDocumentSet(entry.kind === "complete-full" ? full : compact, options);
    assertCorpusFacts(result.facts, recipe.assertions);
    return consume({ temporary, result, recipe });
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}
