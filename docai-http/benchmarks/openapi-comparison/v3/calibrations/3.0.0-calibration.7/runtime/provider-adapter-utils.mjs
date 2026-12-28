import { promptMessages } from "./prompt.mjs";
import { types } from "node:util";
import tls from "node:tls";
import { assertPlainJson, rejectDuplicateMembers } from "./strict-json.mjs";
import { normalizeProviderUsage } from "./provider-usage.mjs";
import {
  ProviderResponseError,
  ProviderTransportError,
} from "./provider-errors.mjs";

export const PROVIDER_ENDPOINTS = Object.freeze({
  openai: "https://api.openai.com/v1/responses",
  anthropic: "https://api.anthropic.com/v1/messages",
  google: "https://generativelanguage.googleapis.com/v1beta/interactions",
});

const TRANSPORT_CODES = new Set([
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH",
  "ENETUNREACH", "ETIMEDOUT", "EPIPE", "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET",
  "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID",
  "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
]);

// Never persist arbitrary socket messages, addresses, headers or causes.
function transportCode(error) {
  try {
    const cause = error?.cause;
    const nestedCode = cause?.code;
    if (TRANSPORT_CODES.has(nestedCode)) return nestedCode;
    if (cause !== error) {
      const code = error?.code;
      if (TRANSPORT_CODES.has(code)) return code;
    }
  } catch {
    // A throwing accessor must not turn a transport failure into a raw error.
  }
  return "UNKNOWN";
}

const PROVIDER_LABELS = new Map([["openai", "OpenAI"], ["anthropic", "Anthropic"], ["google", "Google"]]);
const TRANSPORT_MESSAGES = new Map([...PROVIDER_LABELS].map(([provider, label]) => [
  provider, new Set(["fetch", "response-body"].flatMap(phase =>
    [...TRANSPORT_CODES, "UNKNOWN"].map(code => `${label} transport failed: ${phase} (${code})`))),
]));

export function isTransportDiagnostic(provider, message) {
  return TRANSPORT_MESSAGES.get(provider)?.has(message) === true;
}

export function retainedTransportDiagnostic(provider, error) {
  try {
    const message = error.message;
    if (isTransportDiagnostic(provider, message)) return message;
  } catch {
    // Never propagate the original exception or an accessor's error.
  }
  return `${PROVIDER_LABELS.get(provider)} transport failed: fetch (UNKNOWN)`;
}

function probeTls(endpoint) {
  const host = new URL(endpoint).hostname;
  return new Promise((resolve) => {
    const socket = tls.connect({ host, servername: host, port: 443, rejectUnauthorized: true });
    const finish = (result) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => finish("ETIMEDOUT"), 8000);
    socket.once("error", (error) => finish(transportCode(error)));
    socket.once("secureConnect", () => finish(socket.authorized ? "TLS OK" : "UNKNOWN"));
    socket.once("close", () => finish("UNKNOWN"));
  });
}

export async function checkProviderConnectivity() {
  const results = await Promise.all(Object.entries(PROVIDER_ENDPOINTS).map(async ([provider, endpoint]) => {
    try {
      return [provider, await probeTls(endpoint)];
    } catch (error) {
      return [provider, transportCode(error)];
    }
  }));
  const failures = results.filter(([, status]) => status !== "TLS OK");
  if (failures.length) {
    throw new Error(`TLS preflight failed before provider calls: ${failures.map(([p, code]) => `${p}=${code}`).join(", ")}`);
  }
  return Object.fromEntries(results);
}

export function readAdapterOptions(value, label) {
  if (types.isProxy(value)) throw new TypeError(`${label} must not be a Proxy`);
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError(`${label} must be a plain object`);
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || !["apiKey", "fetchImpl"].includes(key)) throw new Error(`${label} has an unknown option`);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !("value" in descriptor)) throw new TypeError(`${label}.${key} must be own enumerable data`);
  }
  const apiKey = Object.getOwnPropertyDescriptor(value, "apiKey")?.value;
  const fetchImpl = Object.getOwnPropertyDescriptor(value, "fetchImpl")?.value ?? fetch;
  if (apiKey !== undefined && typeof apiKey !== "string") throw new TypeError("apiKey must be a string");
  if (typeof fetchImpl !== "function" || types.isProxy(fetchImpl)) throw new TypeError("fetchImpl must be a non-Proxy function");
  return { apiKey, fetchImpl };
}

export function renderedProviderPrompt(prompt) {
  const messages = promptMessages(prompt);
  return {
    system: messages.find((message) => message.role === "system")?.content ?? "",
    user: messages.find((message) => message.role === "user")?.content ?? "",
  };
}

export function apiKeyStatus(apiKey) {
  return typeof apiKey === "string" && apiKey.length > 0 ? "present" : "absent";
}

export async function fetchProviderJson({
  fetchImpl,
  url,
  options,
  provider,
  apiKey,
}) {
  let response;
  let text;
  try {
    response = await fetchImpl(url, options);
    text = await response.text();
  } catch (error) {
    const phase = response === undefined ? "fetch" : "response-body";
    throw new ProviderTransportError(`${provider} transport failed: ${phase} (${transportCode(error)})`);
  }

  const body = redactValue(parseJsonOrText(text, apiKey), apiKey);
  const requestId = providerRequestId(body, response.headers, apiKey);
  if (!response.ok) {
    const classification = classifyProviderError(response.status, body);
    const responseBody = redactValue(body, apiKey);
    throw new ProviderResponseError(
      `${provider} API HTTP ${response.status}: ${summarize(responseBody).slice(0, 1000)}`,
      {
        httpStatus: response.status,
        category: classification.category,
        stopReason: classification.stopReason,
        providerRequestId: requestId,
        responseBody,
        usage: normalizeProviderUsage({ provider: provider.toLowerCase(), nativeUsage: nativeProviderUsage(provider.toLowerCase(), responseBody) }),
        completion: { ...providerCompletion(provider.toLowerCase(), responseBody), complete: false, category: "incomplete" },
      },
    );
  }
  let contentText;
  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("non-object response");
    contentText = nativeProviderText(provider.toLowerCase(), body);
    const completion = providerCompletion(provider.toLowerCase(), body);
    if ([completion.provider_status, completion.stop_reason, body.model, body.modelVersion].some(v => v != null && typeof v !== "string")) throw new Error("invalid response metadata");
  } catch {
    throw new ProviderResponseError(`${provider} API returned malformed native response`, {
      httpStatus: response.status,
      category: "provider_response_format",
      providerRequestId: requestId,
      responseBody: body,
      usage: normalizeProviderUsage({ provider: provider.toLowerCase(), nativeUsage: nativeProviderUsage(provider.toLowerCase(), body) }),
      completion: { ...providerCompletion(provider.toLowerCase(), body), complete: false, category: "incomplete" },
    });
  }
  return {
    body,
    content_text: contentText,
    provider_request_id: requestId,
    raw_response: body,
  };
}

export function nativeProviderUsage(provider, response) {
  if (provider !== "google") return response?.usage ?? null;
  const keys = ["usage", "usage_metadata", "usageMetadata"].filter(key => response?.[key] != null);
  if (keys.length > 1) return { ambiguous_usage_envelopes: keys };
  return keys.length === 1 ? response[keys[0]] : null;
}

export function providerCompletion(provider, response) {
  const providerStatus = response?.status ?? null;
  const stopReasons = [response?.incomplete_details?.reason, response?.stop_reason, response?.stopReason,
    ...(Array.isArray(response?.candidates) ? response.candidates.map(candidate => candidate?.finishReason) : [])]
    .filter(reason => reason !== null && reason !== undefined);
  const result = completion({ providerStatus, stopReason: stopReasons[0] ?? null, stopReasons,
    successStatuses: provider === "anthropic" ? [] : ["completed"],
    successStopReasons: provider === "anthropic" ? ["end_turn", "stop_sequence"] : provider === "google" ? ["STOP"] : [],
  });
  // A native error contradicts success even on HTTP 200. Keep the original
  // status and stop reason for evidence; accounting is evaluated separately.
  const hasError = response?.error != null;
  const incompleteOutput = provider === "openai" && Array.isArray(response?.output)
    && response.output.some(item => isNativeObject(item) && Object.hasOwn(item, "status") && item.status !== "completed");
  if (hasError || incompleteOutput) {
    return { ...result, complete: false, category: "incomplete" };
  }
  return result;
}

export function providerRequestId(body, headers = undefined, apiKey = undefined) {
  const candidates = [
    body?.id,
    body?.request_id,
    body?.requestId,
    ...["x-request-id", "request-id", "x-goog-request-id"]
      .map((name) => headerValue(headers, name)),
  ];
  for (const candidate of candidates) {
    const value = normalizeProviderRequestId(candidate, apiKey);
    if (value !== null) return value;
  }
  return null;
}

export function completion({
  providerStatus = null,
  stopReason = null,
  stopReasons = stopReason === null ? [] : [stopReason],
  successStatuses = [],
  successStopReasons = [],
  failureStatuses = [],
  failureStopReasons = [],
}) {
  const incomplete = failureStatuses.includes(providerStatus)
    || stopReasons.some(reason => failureStopReasons.includes(reason) || !successStopReasons.includes(reason))
    || new Set(stopReasons).size > 1
    || (providerStatus !== null && !successStatuses.includes(providerStatus))
    || (stopReason !== null && !successStopReasons.includes(stopReason))
    || (!successStatuses.includes(providerStatus) && !successStopReasons.includes(stopReason));
  return {
    complete: !incomplete,
    category: incomplete ? "incomplete" : "completed",
    provider_status: providerStatus,
    stop_reason: stopReason,
  };
}

function parseJsonOrText(text, apiKey) {
  try {
    rejectDuplicateMembers(text);
    const value = JSON.parse(text);
    assertPlainJson(value, "native response");
    // The parsed number alone cannot reveal rounding (including overwritten members).
    for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/gs)) {
      if (token.startsWith('"')) continue;
      const number = Number(token);
      if (!Number.isFinite(number) || (Number.isInteger(number) && !Number.isSafeInteger(number))
          || decimalIdentity(token) !== decimalIdentity(String(number))) throw new Error("nonrepresentable native number");
    }
    return value;
  } catch {
    return redactWireText(text, apiKey);
  }
}

function decimalIdentity(token) {
  const [mantissa, exponent = "0"] = token.toLowerCase().split("e");
  const negative = mantissa.startsWith("-");
  const [whole, fraction = ""] = mantissa.replace(/^-/, "").split(".");
  const digits = (whole + fraction).replace(/^0+/, "");
  if (!digits) return negative ? "-0" : "0";
  const significant = digits.replace(/0+$/, "");
  const power = BigInt(exponent) - BigInt(fraction.length) + BigInt(digits.length - significant.length);
  return `${negative ? "-" : ""}${significant}e${power}`;
}

function redactWireText(text, apiKey) {
  if (!apiKey) return text;
  // Preserve numeric lexemes and all safe fragments. An undecodable escaped
  // fragment cannot be proved credential-free, so mask it conservatively.
  const redacted = text.replace(/"(?:[^"\\]|\\[\s\S])*(?:"|\\?$)|[^"]+/g, fragment => {
    if (!fragment.startsWith('"')) return fragment.includes("\\") ? "<redacted>" : fragment;
    try {
      const decoded = JSON.parse(fragment);
      const safe = redactText(decoded, apiKey);
      return safe === decoded ? fragment : JSON.stringify(safe);
    } catch {
      return fragment.includes("\\") ? '"<redacted>"' : fragment;
    }
  });
  return redactText(redacted, apiKey);
}

export function nativeProviderText(provider, response) {
  if (!isNativeObject(response)) throw new Error("invalid native response");
  if (provider === "anthropic") {
    if (!Object.hasOwn(response, "content")) return "";
    return joinNativeText(nativeBlocks(response.content).map(block => {
      nativeText(block.type);
      if (block.type === "text") {
        checkNativeFields(block, ["type", "text"]);
        return nativeText(block.text);
      }
      if (block.type === "thinking") {
        checkNativeFields(block, ["type", "thinking", "signature"]);
        nativeText(block.thinking);
        if (Object.hasOwn(block, "signature")) nativeText(block.signature);
      } else if (block.type === "redacted_thinking") {
        checkNativeFields(block, ["type", "data"]);
        if (Object.hasOwn(block, "data")) nativeText(block.data);
      } else throw new Error("unsupported Anthropic content block");
      return "";
    }));
  }
  const representations = [];
  if (Object.hasOwn(response, "output_text")) representations.push(nativeText(response.output_text));
  if (provider === "openai" && Object.hasOwn(response, "output")) {
    let hasMessage = false;
    representations.push(joinNativeText(nativeBlocks(response.output).map(item => {
      if (item.type === "message") {
        checkNativeFields(item, ["id", "type", "role", "status", "content", "phase"]);
        if (item.role !== "assistant") throw new Error("unsupported OpenAI message role");
        // Do not concatenate separate messages or fill an empty final answer
        // with text from an earlier, unphased message.
        if (hasMessage) throw new Error("ambiguous OpenAI message sequence");
        hasMessage = true;
        if (Object.hasOwn(item, "phase") && item.phase !== "final_answer") {
          throw new Error("unsupported OpenAI message phase");
        }
        const text = joinNativeText(nativeBlocks(item.content).map(checkedNativeTextBlock));
        if (item.phase === "final_answer" && !text.trim()) throw new Error("empty OpenAI final answer");
        return text;
      }
      if (item.type !== "reasoning") throw new Error("unsupported OpenAI output item");
      checkNativeFields(item, ["id", "type", "status", "summary", "encrypted_content", "content"]);
      if (Object.hasOwn(item, "content") && nativeBlocks(item.content).length !== 0) {
        throw new Error("unsupported OpenAI reasoning content");
      }
      if (Object.hasOwn(item, "summary")) nativeBlocks(item.summary).forEach(block => {
        checkNativeFields(block, ["type", "text"]);
        if (block.type !== "summary_text") throw new Error("invalid OpenAI reasoning summary block");
        nativeText(block.text);
      });
      return "";
    })));
  } else if (provider === "google") {
    if (Object.hasOwn(response, "steps")) {
      const steps = nativeBlocks(response.steps);
      const answer = joinNativeText(steps.map(step => {
        nativeText(step.type);
        if (step.type === "model_output") checkNativeFields(step, ["type", "content"]);
        if (step.type === "thought") {
          checkNativeFields(step, ["type", "signature", "summary"]);
          nativeText(step.signature);
        }
        if (Object.hasOwn(step, "summary")) nativeBlocks(step.summary).forEach(googleNativeNode);
        const content = step.type === "model_output" || Object.hasOwn(step, "content")
          ? joinNativeText(nativeBlocks(step.content).map(googleNativeNode)) : "";
        return step.type === "model_output" ? content : "";
      }));
      if (steps.some(step => step.type === "model_output")) representations.push(answer);
    }
    for (const key of ["outputs", "output"]) {
      if (Object.hasOwn(response, key)) representations.push(googleNativeContainer(response[key]));
    }
    if (Object.hasOwn(response, "candidates")) {
      for (const candidate of nativeBlocks(response.candidates)) {
        checkNativeFields(candidate, [...GOOGLE_ANSWER_FIELDS, "finishReason", "index", "safetyRatings", "citationMetadata"]);
        if (Object.hasOwn(candidate, "finishReason")) nativeText(candidate.finishReason);
        if (GOOGLE_ANSWER_FIELDS.some(key => Object.hasOwn(candidate, key))) representations.push(googleAnswerText(candidate));
        else if (!Object.hasOwn(candidate, "finishReason")) throw new Error("invalid metadata-only candidate");
      }
    }
  }
  return agreeingNativeText(representations);
}

function isNativeObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nativeBlocks(value) {
  if (!Array.isArray(value) || value.some(block => !isNativeObject(block) || Object.keys(block).length === 0)) throw new Error("invalid native content blocks");
  return value;
}

function checkNativeFields(value, allowed) {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("unsupported field for native answer node");
}

function nativeText(value) {
  if (typeof value !== "string") throw new Error("invalid native answer text");
  return value;
}

function joinNativeText(values) {
  return values.filter(Boolean).join("\n");
}

function agreeingNativeText(values) {
  if (values.some(value => value !== values[0])) throw new Error("conflicting native answer representations");
  return values[0] ?? "";
}

function checkedNativeTextBlock(block) {
  if (Object.hasOwn(block, "type")) nativeText(block.type);
  if (Object.hasOwn(block, "text")) nativeText(block.text);
  if (block.type === "output_text") {
    // record.mjs already enforces this leaf's closed shape for complete
    // accounting; preserve response-bearing billing-defect evidence.
    for (const key of ["content", "parts", "output", "outputs", "output_text", "steps", "candidates", "summary"]) {
      if (Object.hasOwn(block, key)) throw new Error("unsupported nested native answer container");
    }
    return nativeText(block.text);
  }
  if (!Object.hasOwn(block, "type") && Object.hasOwn(block, "text")) {
    checkNativeFields(block, ["text", "annotations", "logprobs"]);
    return nativeText(block.text);
  }
  if (block.type === "refusal") {
    checkNativeFields(block, ["type", "refusal"]);
    nativeText(block.refusal);
    return "";
  }
  throw new Error("invalid native text block");
}

function googleNativeContainer(value) {
  return Array.isArray(value) ? joinNativeText(nativeBlocks(value).map(googleNativeNode)) : googleNativeNode(value);
}

const GOOGLE_ANSWER_FIELDS = ["text", "parts", "content", "output", "outputs"];

function googleNativeNode(node) {
  if (!isNativeObject(node) || Object.keys(node).length === 0) throw new Error("invalid Google content object");
  checkNativeFields(node, [...GOOGLE_ANSWER_FIELDS, "type", "role", "thought"]);
  if (Object.hasOwn(node, "type")) nativeText(node.type);
  if (Object.hasOwn(node, "thought") && typeof node.thought !== "boolean") throw new Error("invalid Google thought flag");
  const answer = googleAnswerText(node);
  return node.type === "thought" || node.thought === true ? "" : answer;
}

function googleAnswerText(node) {
  const values = [];
  if (Object.hasOwn(node, "text")) values.push(nativeText(node.text));
  if (Object.hasOwn(node, "parts")) values.push(joinNativeText(nativeBlocks(node.parts).map(googleNativeNode)));
  for (const key of ["content", "output", "outputs"]) {
    if (Object.hasOwn(node, key)) values.push(googleNativeContainer(node[key]));
  }
  if (values.length === 0) throw new Error("missing Google content representation");
  return agreeingNativeText(values);
}

function classifyProviderError(status, body) {
  const message = summarize(body).toLowerCase();
  if (status === 401 || status === 403) {
    return { category: "authentication_error", stopReason: "authentication_error" };
  }
  if (
    status === 402
    || /\b(credit balance|billing|payment required|insufficient quota)\b/.test(message)
  ) {
    return { category: "billing_error", stopReason: "billing_error" };
  }
  if (status === 429) return { category: "rate_limit", stopReason: "rate_limit" };
  if (
    status === 404
    || /\b(model).*(unavailable|not found|does not exist|not supported)\b/.test(message)
  ) {
    return { category: "model_unavailable", stopReason: "model_unavailable" };
  }
  return { category: "provider_error", stopReason: null };
}

function summarize(value) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function redactValue(value, apiKey) {
  if (typeof value === "string") return redactText(value, apiKey);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, apiKey));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [
    redactText(key, apiKey),
    redactValue(child, apiKey),
  ]));
}

function redactText(value, apiKey) {
  const text = String(value);
  return apiKey ? text.split(apiKey).join("<redacted>") : text;
}

function normalizeProviderRequestId(value, apiKey) {
  if (typeof value === "string") return value === "" ? null : redactText(value, apiKey);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function headerValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === "function") return headers.get(name);
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name);
  return entry?.[1] ?? null;
}
