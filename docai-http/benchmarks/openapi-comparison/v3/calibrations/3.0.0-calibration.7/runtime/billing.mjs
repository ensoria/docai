import { assertAccountingData, validateUsageLedger } from "./provider-usage.mjs";

// Parse decimal digits rather than multiplying a binary floating-point rate.
function decimalUnits(value, places) {
  if (!Number.isFinite(value) || value < 0) return null;
  const [mantissa, exponent = "0"] = String(value).split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const shift = places + Number(exponent) - fraction.length;
  if (shift < 0) return null;
  return BigInt(whole + fraction) * 10n ** BigInt(shift);
}

export function nanoUsd(value) {
  const units = decimalUnits(value, 9);
  return units !== null && units <= BigInt(Number.MAX_SAFE_INTEGER) ? units : null;
}

function unitsToUsd(units, places) {
  const usd = Number(`${units}e-${places}`);
  return decimalUnits(usd, places) === units ? usd : null;
}

export function sumUsd(values) {
  let total = 0n;
  for (const value of values) {
    const units = nanoUsd(value);
    if (units === null) throw new Error("USD amount is not an exact safe number of nanodollars");
    total += units;
  }
  const usd = unitsToUsd(total, 9);
  if (usd === null || nanoUsd(usd) !== total) throw new Error("USD total cannot be represented exactly");
  return usd;
}

export function priceUsage(input) {
  assertAccountingData(input);
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("pricing input must be an object");
  const { usage, pricing = null } = input;
  const validation = validateUsageLedger(usage ?? null);
  const result = (status, issues, estimated_usd = null) => ({ status, estimated_usd, issues });
  if (!validation.valid) return result("invalid", validation.issues);
  if (usage.accounting_status !== "complete") return result("unknown", [...usage.issues]);
  if (pricing === null) return result("unknown", ["missing pricing packet"]);
  if (typeof pricing !== "object" || Array.isArray(pricing)) return result("invalid", ["invalid pricing packet"]);
  if (pricing.provider !== usage.provider || pricing.policy_id !== usage.policy_id
    || typeof pricing.model_resolution_id !== "string" || pricing.model_resolution_id.trim() === "") {
    return result("invalid", ["pricing requires matching provider/policy and exact model_resolution_id"]);
  }
  const rates = pricing.usd_per_million_tokens;
  if (rates == null) return result("unknown", ["missing usd_per_million_tokens"]);
  if (typeof rates !== "object" || Array.isArray(rates)) return result("invalid", ["invalid rate table"]);
  const issues = [];
  let status = "complete";
  for (const [key, rate] of Object.entries(rates)) {
    if (rate === null) continue;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 0) {
      status = "invalid"; issues.push(`invalid rate ${key}`);
    }
  }
  const charges = [...usage.input_components.map(c => ({ key: c.pricing_key, tokens: c.tokens })), { key: "output", tokens: usage.output_tokens }];
  // Three places per million tokens give nanodollars per token. Standalone
  // synthetic prices can be finer; never round them to zero.
  const places = charges.some(({ key }) => rates[key] != null && decimalUnits(rates[key], 3) === null) ? 6 : 3;
  let total = 0n;
  for (const { key, tokens } of charges) {
    if (!Object.hasOwn(rates, key) || rates[key] === null) {
      if (status !== "invalid") status = "unknown";
      issues.push(`missing explicit rate ${key}`);
    } else {
      const units = decimalUnits(rates[key], places);
      if (units === null) {
        status = "invalid"; issues.push(`unsupported rate precision ${key}`);
      } else total += BigInt(tokens) * units;
    }
  }
  if (status !== "complete") return result(status, issues);
  const usd = unitsToUsd(total, places + 6);
  return usd === null ? result("invalid", ["unrepresentable accumulated charge"]) : result("complete", [], usd);
}
