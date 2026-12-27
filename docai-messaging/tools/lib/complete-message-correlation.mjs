import { isDeepStrictEqual } from "node:util";
import { objectKeys, requireValue, uniqueStrings } from "./complete-corpus-contract.mjs";

const parts = ["header", "payload"];
const scopes = ["operation", "api-wide"];
const roles = ["tracing", "deduplication", "non-reply-matching"];

function utf8Text(value) {
  return typeof value === "string" && Buffer.from(value, "utf8").toString("utf8") === value;
}

function singleLine(value) {
  return utf8Text(value) && value.length > 0 && value.trim() === value && !/[\p{Cc}\u2028\u2029]/u.test(value);
}

function validateTarget(target) {
  objectKeys(target, ["part", "path", "scope"], [], "message correlation target");
  requireValue(parts.includes(target.part) && scopes.includes(target.scope)
    && Array.isArray(target.path) && (target.part === "payload" || target.path.length > 0)
    && target.path.every(token => utf8Text(token) && token.length > 0 && !/[\r\n]/u.test(token)),
  "invalid message correlation target");
}

function validateReply(reply) {
  if (reply === null) return;
  objectKeys(reply, ["matchingRule"], [], "independent Reply contract");
  requireValue(reply.matchingRule === null || singleLine(reply.matchingRule), "invalid Reply correlation rule");
}

function resolveLocation(location) {
  // AsyncAPI uses case-insensitive ABNF literals for the prefix. Pointer tokens are exact.
  const match = /^\$message\.(header|payload)(?:#(.*))?$/i.exec(location);
  if (match === null) return null;
  const [, source, fragment = ""] = match;
  const part = source.toLowerCase();
  let pointer;
  try {
    pointer = decodeURIComponent(fragment);
  } catch {
    return null;
  }
  if (pointer === "") return { part, path: [] };
  if (!pointer.startsWith("/") || /~(?![01])/u.test(pointer)) return null;
  const path = pointer.slice(1).split("/").map(token => token.replaceAll("~1", "/").replaceAll("~0", "~"));
  return { part, path };
}

export function validateMessageCorrelationProjection(projected) {
  objectKeys(projected, ["target", "role", "reply", "coverage", "marker"], [], "message correlation projection");
  if (projected.target !== null) validateTarget(projected.target);
  validateReply(projected.reply);
  requireValue((projected.role === null || roles.includes(projected.role))
    && ["complete", "requires-source"].includes(projected.coverage)
    && (projected.marker === null || singleLine(projected.marker)), "invalid message correlation projection");
}

export function evaluateMessageCorrelationCase(entry) {
  objectKeys(entry, ["caseId", "source", "role", "scope", "representedRows", "sourceLocation", "reply", "projected"],
    [], "message correlation case");
  const { source, role, scope, representedRows, sourceLocation, reply } = entry;
  objectKeys(source, ["asyncapi", "correlationId"], [], "message correlation source");
  const { correlationId } = source;
  const extensions = Object.keys(correlationId ?? {}).filter(name => /^x-[\w.-]+$/u.test(name));
  objectKeys(correlationId, ["location"], ["description", ...extensions], "source correlationId");
  requireValue((!Object.hasOwn(correlationId, "description") || utf8Text(correlationId.description))
    && ["3.0.0", "3.1.0"].includes(source.asyncapi) && singleLine(correlationId.location)
    && roles.includes(role) && scopes.includes(scope) && singleLine(sourceLocation), "invalid message correlation source");
  validateReply(reply);
  requireValue(Array.isArray(representedRows), "message correlation rows must be an array");
  representedRows.forEach(validateTarget);
  uniqueStrings(representedRows.map(({ part, path, scope }) => JSON.stringify([part, path, scope])),
    "represented correlation locations");

  const location = resolveLocation(correlationId.location);
  const target = location === null ? null
    : representedRows.find(row => isDeepStrictEqual(row, { ...location, scope })) ?? null;
  const placement = scope === "api-wide" ? "Message Envelope" : "Message";
  const projected = target === null
    ? { target, role: null, reply, coverage: "requires-source",
      marker: `**unsupported**: localized: message correlation location in ${placement} at ${sourceLocation}` }
    : { target, role, reply, coverage: "complete", marker: null };
  const mismatchRule = isDeepStrictEqual(reply, entry.projected.reply) ? "DM-MSG-001" : "DM-REPLY-002";
  return { projected, mismatchRule };
}
