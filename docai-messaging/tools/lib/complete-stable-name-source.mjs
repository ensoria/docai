import { createHash } from "node:crypto";
import { deriveShortId, encodeBase32, lengthPrefixed } from "./identity.mjs";
import { objectKeys, requireValue, uniqueStrings } from "./complete-corpus-contract.mjs";

const namePattern = /^[A-Za-z0-9._-]+$/u;
const compareId = (left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
const utf8Text = value => typeof value === "string" && Buffer.from(value, "utf8").toString("utf8") === value;

export function validateStableNameProjection(projected) {
  objectKeys(projected, ["outcome", "reason", "assignments"], ["missing"], "source expectation projected");
  requireValue(["resolved", "fallback", "generation-failure"].includes(projected.outcome)
    && (projected.reason === null || typeof projected.reason === "string")
    && Array.isArray(projected.assignments), "invalid projected stable-name result");
  for (const assignment of projected.assignments) {
    objectKeys(assignment, ["id", "name", "method"], [], "projected assignment");
    requireValue(utf8Text(assignment.id) && utf8Text(assignment.name)
      && ["source-id", "override", "derived", "expanded"].includes(assignment.method), "invalid projected assignment");
  }
  if (!Object.hasOwn(projected, "missing")) return;
  requireValue(Array.isArray(projected.missing), "invalid projected fallback list");
  for (const item of projected.missing) {
    objectKeys(item, ["id", "fallback"], [], "projected fallback");
    requireValue(utf8Text(item.id) && ["whole-reply-unknown", "unprojected-operation"].includes(item.fallback),
      "invalid projected fallback");
  }
}

function validateMember(member, scope) {
  objectKeys(member, scope === "messages" ? ["id", "role"] : ["id"],
    ["override", "sourceId", "sourceKind", "sourceDocument", "sourceLocation"], "stable-name member");
  if (scope === "messages") requireValue(["primary", "reply"].includes(member.role), "invalid message role");
  for (const key of ["id", "override", "sourceId", "sourceKind", "sourceDocument", "sourceLocation"]) {
    if (!Object.hasOwn(member, key)) continue;
    const value = member[key];
    requireValue(utf8Text(value), `stable-name ${key} must be UTF-8 text`);
  }
  if (member.sourceKind !== undefined) {
    requireValue(member.sourceKind.length > 0 && member.sourceKind === member.sourceKind.toLowerCase()
      && !/[\t\n\f\r ]/u.test(member.sourceKind), "invalid stable-name source kind");
  }
}

function stableDigest(member, scope, operationLocation) {
  const localKind = scope === "operations" ? "operation" : `message:${member.role}:${operationLocation}`;
  const components = [member.sourceKind, member.sourceDocument, member.sourceLocation, localKind];
  return createHash("sha256").update(Buffer.concat(components.map(value =>
    lengthPrefixed(Buffer.from(value, "utf8"))))).digest();
}

function countValues(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function injectedDigests(entries, members) {
  requireValue(Array.isArray(entries) && entries.length > 0, "collision vectors must be a nonempty array");
  for (const entry of entries) {
    objectKeys(entry, ["id", "hex"], [], "collision vector");
    requireValue(members.some(member => member.id === entry.id) && typeof entry.hex === "string"
      && /^[0-9a-f]{64}$/u.test(entry.hex), "invalid collision vector");
  }
  uniqueStrings(entries.map(entry => entry.id), "collision vector member IDs");
  return new Map(entries.map(entry => [entry.id, Buffer.from(entry.hex, "hex")]));
}

export function evaluateStableNameCase(entry) {
  objectKeys(entry, ["caseId", "scope", "members", "projected"], ["operationLocation", "collisionVectors"],
    "stable-name case");
  const { scope, operationLocation } = entry;
  requireValue(["operations", "messages"].includes(scope), "invalid stable-name scope");
  requireValue(scope === "operations" ? operationLocation === undefined : utf8Text(operationLocation),
    "invalid containing operation source location");
  requireValue(Array.isArray(entry.members), "stable-name members must be an array");
  uniqueStrings(entry.members.map(member => member?.id), "stable-name member IDs", { nonempty: true });
  for (const member of entry.members) validateMember(member, scope);
  const members = [...entry.members].sort(compareId);

  const overrides = members.filter(member => Object.hasOwn(member, "override"));
  // This deterministic synthetic manifest isolates the override configuration.
  const overrideManifest = JSON.stringify({ stableNameOverrides: overrides.map(({ id, override }) => [id, override]) });
  const overrideProjectionId = deriveShortId(`sha256:${createHash("sha256").update(overrideManifest).digest("hex")}`);
  const digestMode = entry.collisionVectors === undefined ? "sha256" : "fixture-vectors";
  const vectors = entry.collisionVectors === undefined ? null : injectedDigests(entry.collisionVectors, members);
  const sourceIdCounts = countValues(members.map(member => member.sourceId));
  const canDerive = member => member.sourceKind && member.sourceDocument && member.sourceLocation
    && (scope === "operations" || operationLocation);
  const usesSourceId = member => namePattern.test(member.sourceId ?? "") && sourceIdCounts.get(member.sourceId) === 1;
  const derivable = members.filter(member => member.override === undefined && !usesSourceId(member) && canDerive(member));
  if (vectors !== null) requireValue(derivable.length === vectors.size && derivable.every(member => vectors.has(member.id)),
    "collision vectors must bind every derived member and only derived members");
  const facts = { overrideProjectionId, digestMode };
  const failure = reason => ({ projected: { outcome: "generation-failure", reason, assignments: [] }, facts });

  if (overrides.some(member => !namePattern.test(member.override))) return failure("invalid-override");
  if (new Set(overrides.map(member => member.override)).size !== overrides.length) return failure("duplicate-override");

  const prefix = scope === "operations" ? "op-" : "msg-";
  const assignments = [], missing = [], digests = new Map();
  for (const member of members) {
    const { id } = member;
    if (member.override !== undefined) {
      assignments.push({ id, name: member.override, method: "override" });
    } else if (usesSourceId(member)) {
      assignments.push({ id, name: member.sourceId, method: "source-id" });
    } else if (canDerive(member)) {
      const digest = vectors?.get(id) ?? stableDigest(member, scope, operationLocation);
      digests.set(id, digest);
      assignments.push({ id, name: prefix + encodeBase32(digest.subarray(0, 16)), method: "derived" });
    } else {
      missing.push({ id, fallback: member.role === "reply" ? "whole-reply-unknown" : "unprojected-operation" });
    }
  }

  const initialCounts = countValues(assignments.map(item => item.name));
  for (const assignment of assignments) {
    if (assignment.method !== "derived" || initialCounts.get(assignment.name) < 2) continue;
    assignment.name = prefix + encodeBase32(digests.get(assignment.id));
    assignment.method = "expanded";
  }
  if (new Set(assignments.map(item => item.name)).size !== assignments.length) return failure("remaining-name-collision");
  return { projected: missing.length === 0 ? { outcome: "resolved", reason: null, assignments }
    : { outcome: "fallback", reason: "missing-stable-source-identity", assignments, missing }, facts };
}
