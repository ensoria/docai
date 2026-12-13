import { objectKeys, requireValue } from "./complete-corpus-contract.mjs";
import { evaluateAdapterSourceExpectations } from "./validators/core.mjs";

const slots = new Map([
  ["server-convention", { scope: "server", unit: "CONVENTIONS Protocols and Bindings" }],
  ["operation", { scope: "operation", unit: "Operation Bindings" }],
  ["channel", { scope: "channel", unit: "channel Bindings" }],
  ["message", { scope: "message", unit: "message Bindings", ownerPattern: /^[A-Za-z0-9._-]+$/u }],
  ["reply-channel", { scope: "channel", unit: "reply channel Bindings" }],
  ["reply-message", { scope: "message", unit: "reply message Bindings", ownerPattern: /^[A-Za-z0-9._-]+$/u }],
  ["common-failure", { scope: "message", unit: "failure shape", ownerPattern: /^[a-z][a-z0-9_-]*$/u }],
  ["inline-failure", { scope: "message", unit: "failure shape", ownerPattern: /^[a-z][a-z0-9_-]*$/u }]
]);

function singleLine(value) {
  return typeof value === "string" && value.length > 0 && value.trim() === value && !/[\p{Cc}\u2028\u2029]/u.test(value)
    && Buffer.from(value, "utf8").toString("utf8") === value;
}

export function validateBindingScopeProjection(projected) {
  objectKeys(projected, ["slot", "owner", "state", "coverage", "knowledge", "contract", "marker", "adapter", "reason"],
    [], "binding scope projection");
  requireValue(slots.has(projected.slot)
    && ["none", "unknown", "expanded", "unsupported", "generation-failure"].includes(projected.state)
    && [null, "complete", "requires-source"].includes(projected.coverage)
    && [null, "complete", "requires-input"].includes(projected.knowledge)
    && [projected.owner, projected.marker, projected.reason].every(value => value === null || singleLine(value)),
  "invalid binding scope projection");
  for (const [value, keys] of [[projected.contract, ["protocol", "property", "valueRule"]],
    [projected.adapter, ["sourceId", "ruleId", "ruleVersion"]]]) {
    if (value === null) continue;
    objectKeys(value, keys, [], "binding scope projection detail");
    requireValue(Object.values(value).every(singleLine), "invalid binding scope projection detail");
  }
}

export function evaluateBindingScopeCase(entry, { docaiMessagingVersion }) {
  objectKeys(entry, ["caseId", "slot", "binding", "sourceLocation", "publicationMappings", "projected"], ["owner"],
    "binding scope case");
  const { caseId, slot, owner, binding, sourceLocation, publicationMappings } = entry;
  const placement = slots.get(slot);
  requireValue(placement !== undefined && singleLine(sourceLocation) && Array.isArray(publicationMappings),
    "invalid binding scope source");
  requireValue(placement.ownerPattern === undefined ? owner === undefined
    : typeof owner === "string" && placement.ownerPattern.test(owner), "invalid binding scope owner");
  const base = { slot, owner: owner ?? null, coverage: "complete", knowledge: "complete",
    contract: null, marker: null, adapter: null, reason: null };
  if (binding === null) return { projected: { ...base, state: "none" } };

  objectKeys(binding, ["protocol", "bindingVersion", "property", "valueRule"], [], "source binding");
  const { protocol, bindingVersion, property, valueRule } = binding;
  requireValue([protocol, property, valueRule].every(singleLine) && (bindingVersion === null || singleLine(bindingVersion)),
    "invalid source binding");
  const target = bindingVersion === null ? null : { protocol, scope: placement.scope, bindingVersion };
  const [selected] = evaluateAdapterSourceExpectations({ docaiMessagingVersion, cases: [
    { caseId, adapterClass: "protocol-binding", target, publicationMappings }
  ] });
  if (selected.outcome === "emit-unknown") {
    return { projected: { ...base, state: "unknown", knowledge: "requires-input",
      marker: `**unknown**: ${slot} binding version requires ${sourceLocation}` } };
  }
  if (selected.outcome === "generation-failure") {
    return { projected: { ...base, state: "generation-failure", coverage: null, knowledge: null,
      reason: selected.reason } };
  }
  if (selected.outcome === "emit-unsupported") {
    const unit = owner === undefined ? placement.unit : `${placement.unit} ${owner}`;
    return { projected: { ...base, state: "unsupported", coverage: "requires-source",
      marker: `**unsupported**: replaces ${unit}: ${protocol} binding v${bindingVersion} at ${sourceLocation}` } };
  }
  const { ruleId, ruleVersion, mappingSourceIds: [sourceId] } = selected;
  return { projected: { ...base, state: "expanded", contract: { protocol, property, valueRule },
    adapter: { sourceId, ruleId, ruleVersion } } };
}
