import { parseExactJson, stringifyExactJson } from "./json-value.mjs";
import { requireValue } from "./complete-corpus-contract.mjs";
import { resolveReference } from "./complete-schema-source.mjs";

const componentName = /^[A-Za-z0-9._-]+$/u;

function componentCatalog(document, kind) {
  const components = document.get("components");
  return components instanceof Map ? components.get(kind) : undefined;
}

function resolveComponent(document, kind, value) {
  const catalog = componentCatalog(document, kind);
  const active = new Set();
  while (value instanceof Map && value.has("$ref")) {
    if (active.has(value) || value.size !== 1 || !(catalog instanceof Map)) return undefined;
    active.add(value);
    const reference = value.get("$ref");
    if (typeof reference !== "string" || !reference.startsWith("#")) return undefined;
    let fragment;
    try { fragment = decodeURIComponent(reference.slice(1)); } catch { return undefined; }
    const prefix = `/components/${kind}/`;
    if (!fragment.startsWith(prefix)) return undefined;
    const name = fragment.slice(prefix.length);
    if (!componentName.test(name)) return undefined;
    value = catalog.get(name);
  }
  return value instanceof Map ? value : undefined;
}

// Resolve schema positions only: a $ref-shaped default or const is decoded data.
function expandHeaderSchema(value, document, active = new Set()) {
  if (!(value instanceof Map)) return value;
  if (active.has(value) || value.has("$id")) return undefined;
  active.add(value);
  try {
    if (value.has("$ref")) {
      if (value.has("$schema") && value.get("$schema") !== "http://json-schema.org/draft-07/schema#") return undefined;
      const resolved = resolveReference(value.get("$ref"), document, true);
      return resolved === null ? undefined : expandHeaderSchema(resolved.value, document, active);
    }
    const result = new Map(value);
    const properties = value.get("properties");
    if (properties instanceof Map) {
      const expanded = new Map();
      for (const [name, schema] of properties) {
        const child = expandHeaderSchema(schema, document, active);
        if (child === undefined) return undefined;
        expanded.set(name, child);
      }
      result.set("properties", expanded);
    }
    for (const key of ["items", "additionalProperties"]) {
      if (!value.has(key)) continue;
      const child = expandHeaderSchema(value.get(key), document, active);
      if (child === undefined) return undefined;
      result.set(key, child);
    }
    for (const key of ["allOf", "oneOf", "anyOf"]) {
      if (!Array.isArray(value.get(key))) continue;
      const children = value.get(key).map(child => expandHeaderSchema(child, document, active));
      if (children.includes(undefined)) return undefined;
      result.set(key, children);
    }
    return result;
  } finally {
    active.delete(value);
  }
}

function mergeHeaders(base, patch, deleteNull) {
  if (!(patch instanceof Map)) return patch;
  const merged = base instanceof Map ? new Map(base) : new Map();
  for (const [key, value] of patch) {
    if (deleteNull && value === null) merged.delete(key);
    else merged.set(key, mergeHeaders(merged.get(key), value, deleteNull));
  }
  return merged;
}

export function resolveMessageTraitHeaderSource(schemaSource, sourceSpecification, messageComponent) {
  requireValue(["AsyncAPI 3.0.0", "AsyncAPI 3.1.0"].includes(sourceSpecification)
    && typeof messageComponent === "string" && componentName.test(messageComponent), "invalid message trait source selection");
  const document = parseExactJson(schemaSource);
  requireValue(document instanceof Map && `AsyncAPI ${document.get("asyncapi")}` === sourceSpecification,
    "message trait source version mismatch");
  const messages = componentCatalog(document, "messages");
  if (!(messages instanceof Map)) return undefined;
  const message = resolveComponent(document, "messages", messages.get(messageComponent));
  if (message === undefined) return undefined;
  const traits = message.has("traits") ? message.get("traits") : [];
  if (!Array.isArray(traits)) return undefined;

  let headers;
  for (const source of traits) {
    const trait = resolveComponent(document, "messageTraits", source);
    if (trait === undefined || trait.has("payload") || trait.has("traits")) return undefined;
    if (!trait.has("headers")) continue;
    const patch = expandHeaderSchema(trait.get("headers"), document);
    if (patch === undefined) return undefined;
    headers = patch === null ? undefined : mergeHeaders(headers, patch, true);
  }
  if (message.has("headers")) {
    const target = expandHeaderSchema(message.get("headers"), document);
    if (target === undefined) return undefined;
    // The target's properties have precedence, including explicit null values.
    headers = mergeHeaders(headers, target, false);
  }
  return headers instanceof Map ? stringifyExactJson(headers) : undefined;
}
