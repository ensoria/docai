import { posix } from "node:path";
import { objectKeys, requireValue, safeRelative, uniqueStrings } from "./complete-corpus-contract.mjs";
import { parseDocument } from "./document-set.mjs";
import { deriveShortId } from "./identity.mjs";
import { scanMarkdown } from "./markdown.mjs";
import { validateProfileLink } from "./validators/core.mjs";

function inspectIndex(index) {
  const { file } = parseDocument("INDEX.md", null, Buffer.from(index, "utf8"), { allowUnknownProfile: true });
  const markdown = scanMarkdown(index).value;
  const firstHeading = markdown?.headings[0];
  const validTitle = firstHeading?.level === 1 && firstHeading.text === "Messaging Index";
  if (!validTitle || file.metadata === null || file.identity === null
    || file.identity.set_id !== deriveShortId(file.identity.set_digest)) return { file, link: null };
  const hasPrelude = markdown.lines.some(line => line.line > file.metadataLine
    && line.line < firstHeading.line && line.text !== "");
  return { file, link: validateProfileLink(file, markdown), hasPrelude };
}

function resolveLinkedDirectory(directory, link) {
  const parents = /^(?:\.\.\/)*/u.exec(link)[0].length / 3;
  // The map contains only trusted fixture roots. A link cannot leave that namespace and re-enter it.
  return parents > directory.split("/").length ? null : posix.resolve("/", directory, link).slice(1);
}

export function validateProfileFallbackProjection(projected) {
  objectKeys(projected, ["selectedRoot", "reportedProfile", "reason"], [], "profile fallback projection");
  requireValue(Object.values(projected).every(value => value === null || (typeof value === "string" && value.length > 0)),
    "invalid profile fallback projection");
}

export function evaluateProfileFallbackCase(entry) {
  objectKeys(entry, ["caseId", "entryRoot", "indexes", "supportedVersions", "projected"], [], "profile fallback case");
  const { entryRoot, indexes, supportedVersions } = entry;
  safeRelative(entryRoot);
  requireValue(Array.isArray(indexes), "profile fallback indexes must be an array");
  uniqueStrings(supportedVersions, "supported DocAI versions", { nonempty: true });
  requireValue(supportedVersions.every(version => /^(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}$/u.test(version)),
    "invalid supported DocAI version");
  for (const input of indexes) {
    objectKeys(input, ["directory", "index"], [], "profile fallback index");
    safeRelative(input.directory);
    requireValue(typeof input.index === "string" && Buffer.from(input.index, "utf8").toString("utf8") === input.index,
      "profile fallback INDEX must be UTF-8 text");
  }
  uniqueStrings(indexes.map(input => input.directory), "profile fallback root directories", { nonempty: true });
  const catalog = new Map(indexes.map(input => [input.directory, input.index]));
  requireValue(catalog.has(entryRoot), "profile fallback entry root must exist");
  const source = inspectIndex(catalog.get(entryRoot));
  const reportedProfile = source.file.metadata?.profile;
  requireValue(reportedProfile !== undefined && reportedProfile !== "full", "profile fallback requires a non-full entry profile");
  const refused = reason => ({ projected: { selectedRoot: null, reportedProfile, reason } });
  if (source.link === null) return refused("invalid-entry");
  if (!supportedVersions.includes(source.file.metadata["docai-messaging"])) return refused("unsupported-entry");
  if (source.link.profileLink === null) {
    return refused(source.hasPrelude ? "invalid-link" : "missing-link");
  }
  const targetRoot = resolveLinkedDirectory(entryRoot, source.link.profileLink);
  if (!catalog.has(targetRoot)) return refused("missing-target");
  const target = inspectIndex(catalog.get(targetRoot));
  if (target.link === null) return refused("invalid-target");
  if (target.file.metadata.profile !== "full" || !supportedVersions.includes(target.file.metadata["docai-messaging"])) {
    return refused("unsupported-target");
  }
  if (target.link.diagnostics.length > 0) return refused("invalid-target");
  const from = source.file.identity;
  const to = target.file.identity;
  if (from.projection_id !== to.projection_id) return refused("projection-id-mismatch");
  if (from.projection_digest !== to.projection_digest) return refused("projection-digest-mismatch");
  if (to.projection_id !== deriveShortId(to.projection_digest)) return refused("invalid-target");
  return { projected: { selectedRoot: targetRoot, reportedProfile: null, reason: null } };
}
