import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseOpeningMetadata } from "./metadata.mjs";
import { readExactColumnTable } from "./tables.mjs";
import { validateCompleteFixtureRecipe } from "./complete-fixture-validator.mjs";
import { verifyBase } from "./complete-corpus.mjs";
import { auditFixtureOneInvalidity, runFixtureCorpus } from "./fixture-runner.mjs";
import { CONDITIONAL_REQUIREMENTS, containedPath, objectKeys, readCorpusJson, requireValue,
  uniqueStrings } from "./complete-corpus-contract.mjs";

// Each required witness fixes a distinct boundary. A passing pair alone cannot
// demonstrate the full first-1.x compatibility contract.
const requiredWitnesses = {
  "R8-1X-001": [
    "metadata-future-before-extension-valid", "metadata-future-multiple-valid",
    "metadata-same-minor-extension-valid", "metadata-invalid-name-invalid",
    "metadata-invalid-leading-digit-invalid", "metadata-wrong-escape-invalid",
    "metadata-before-known-invalid", "metadata-after-extension-invalid", "metadata-duplicate-invalid",
    "metadata-same-minor-invalid", "metadata-new-patch-invalid", "metadata-unsupported-major-invalid",
    "metadata-draft-major-invalid"
  ],
  "R8-1X-002": [
    "columns-headers-future-valid", "columns-headers-reversed-valid", "columns-failure-future-valid",
    "columns-failure-extension-valid", "columns-headers-before-prefix-invalid",
    "columns-headers-split-prefix-invalid", "columns-failure-split-prefix-invalid",
    "columns-headers-extension-first-invalid", "columns-failure-extension-first-invalid",
    "columns-headers-same-minor-invalid", "columns-failure-unsupported-major-invalid",
    "columns-headers-known-duplicate-invalid"
  ],
  "RELEASE-HDR-001": [
    ...["receive", "send", "reply"].flatMap(scope => [
      `headers-${scope}-duplicate-invalid`, `headers-${scope}-conflict-invalid`, `headers-${scope}-distinct-valid`
    ]),
    "headers-ascii-trim-invalid", "headers-pipe-decoded-invalid", "headers-unicode-distinct-valid",
    "headers-different-messages-valid", "headers-compact-defaults-valid", "headers-compact-defaults-duplicate-invalid",
    "headers-inline-failure-valid", "headers-inline-failure-duplicate-invalid",
    "headers-common-failure-valid", "headers-common-failure-duplicate-invalid"
  ]
};

const columns = {
  headers: ["Name", "Type", "Presence", "Nullable", "Meaning"],
  failure: ["Failure", "Signal", "Condition", "Action"]
};
const requirements = {
  "reader-metadata": "R8-1X-001",
  "reader-table": "R8-1X-002",
  "complete-full": "RELEASE-HDR-001",
  "complete-compact": "RELEASE-HDR-001"
};

function validateReader(file, entry) {
  const input = readCorpusJson(file);
  const metadata = entry.kind === "reader-metadata";
  const fields = metadata ? ["stamp"] : ["table", "documentVersion", "lines"];
  objectKeys(input, [...fields, "readerVersion", "equals"], [], "reader input");
  requireValue(input.readerVersion === "1.0.0", "reader support differs from first 1.x");
  let result, actual;
  if (metadata) {
    requireValue(typeof input.stamp === "string", "metadata input must be text");
    result = parseOpeningMetadata(input.stamp, { readerVersion: input.readerVersion });
    actual = result.value;
  } else {
    requireValue(Object.hasOwn(columns, input.table) && Array.isArray(input.lines)
      && input.lines.every(line => typeof line === "string"), "invalid reader table input");
    result = readExactColumnTable(input.lines, columns[input.table], input);
    actual = result.value && { header: result.value.header, rows: result.value.rows };
  }
  requireValue(isDeepStrictEqual(actual, input.equals), `reader facts differ: ${entry.id}`);
  return result;
}

export function runReleaseCompatibility(corpusDir) {
  const root = path.resolve(corpusDir instanceof URL ? fileURLToPath(corpusDir) : corpusDir);
  const directory = containedPath(root, "compatibility");
  const manifest = readCorpusJson(containedPath(directory, "cases.json"));
  objectKeys(manifest, ["schema_version", "docai_messaging", "base_files", "cases"], [], "compatibility manifest");
  requireValue(manifest.schema_version === 1 && manifest.docai_messaging === "1.0.0", "unsupported compatibility version");
  verifyBase(root, manifest);
  const catalog = new Set(JSON.parse(fs.readFileSync(new URL("../../fixtures/rules.json", import.meta.url)))
    .rules.map(rule => rule.rule_id));
  uniqueStrings(manifest.cases.map(entry => entry.id), "compatibility IDs", { nonempty: true });
  uniqueStrings(manifest.cases.map(entry => entry.path), "compatibility paths");
  for (const entry of manifest.cases) {
    objectKeys(entry, ["id", "kind", "path", "requirement", "expected", "expected_rule_ids"], [], "compatibility case");
    requireValue(Object.hasOwn(requirements, entry.kind) && requirements[entry.kind] === entry.requirement,
      "compatibility requirement differs from case kind");
    requireValue(["valid", "invalid"].includes(entry.expected) && entry.path === `focused/${entry.expected}/${entry.id}.json`,
      "invalid compatibility path or expectation");
    requireValue(Array.isArray(entry.expected_rule_ids) && entry.expected_rule_ids.length === (entry.expected === "valid" ? 0 : 1),
      "compatibility cases require one primary rule for invalid inputs");
    containedPath(directory, entry.path);
  }
  const entries = new Map(manifest.cases.map(entry => [entry.id, entry]));
  for (const requirement of CONDITIONAL_REQUIREMENTS) {
    for (const id of requiredWitnesses[requirement]) {
      const entry = entries.get(id);
      requireValue(entry?.requirement === requirement && id.endsWith(`-${entry.expected}`),
        `missing compatibility witness: ${id}`);
    }
  }
  const result = runFixtureCorpus(directory, (file, entry) => entry.kind.startsWith("reader-")
    ? validateReader(file, entry)
    : validateCompleteFixtureRecipe(root, { ...entry, path: `compatibility/${entry.path}` }), { catalog });
  const audit = auditFixtureOneInvalidity({ manifestCases: manifest.cases, corpusCases: result.cases });
  const passed = new Set(result.cases.filter(entry => entry.passed).map(entry => entry.id));
  const covered = CONDITIONAL_REQUIREMENTS.filter(id => requiredWitnesses[id].every(witness => passed.has(witness)));
  requireValue(audit.passed && covered.length === CONDITIONAL_REQUIREMENTS.length, "incomplete compatibility coverage or primary diagnostics");
  return { ...result, covered };
}
