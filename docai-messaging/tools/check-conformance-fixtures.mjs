#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runCompleteFixtureCorpus } from "./lib/complete-corpus.mjs";
import { runReleaseCompatibility } from "./lib/release-compatibility.mjs";
import { loadDocumentSet } from "./lib/document-set.mjs";
import { matchesPublicationScope } from "./lib/complete-manifest-contract.mjs";
import { containedPath, objectKeys, readCorpusJson, requireValue } from "./lib/complete-corpus-contract.mjs";

function inventory(root, prefix = "") {
  return fs.readdirSync(path.join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return inventory(root, name);
    requireValue(entry.isFile(), `unexpected corpus entry: ${name}`);
    return [name];
  });
}

function verifyInventory(root) {
  const manifest = readCorpusJson(containedPath(root, "CONFORMANCE.json"));
  objectKeys(manifest, ["schemaVersion", "docaiMessaging", "publicationLabel", "files"], [], "conformance manifest");
  requireValue(manifest.schemaVersion === 1 && manifest.docaiMessaging === "1.0.0"
    && manifest.publicationLabel === "v1.0.0-rc.1", "unsupported conformance identity");
  const expected = Object.keys(manifest.files).sort();
  const actual = inventory(root).filter(name => name !== "CONFORMANCE.json").sort();
  requireValue(JSON.stringify(actual) === JSON.stringify(expected), "conformance membership differs");
  for (const name of expected) {
    const bytes = fs.readFileSync(containedPath(root, name));
    requireValue(createHash("sha256").update(bytes).digest("hex") === manifest.files[name], `hash differs: ${name}`);
  }
  for (const name of ["README.md", "COVERAGE.md", "REVIEW.md", "SEMANTIC-DRIFT-AUDIT.md",
    "SOURCE-TRACEABILITY.md", "core/SOURCE-TRACEABILITY.md", "TOKEN-EVIDENCE.md", "rules.json"]) {
    requireValue(Object.hasOwn(manifest.files, name), `missing conformance artifact: ${name}`);
  }
  const rules = fs.readFileSync(new URL("../fixtures/rules.json", import.meta.url));
  requireValue(rules.equals(fs.readFileSync(containedPath(root, "rules.json"))), "trusted rule catalog differs");
  return JSON.parse(rules).rules;
}

function runChecker(name, directory) {
  const tool = fileURLToPath(new URL(name, import.meta.url));
  const result = spawnSync(process.execPath, [tool, directory], { encoding: "utf8" });
  requireValue(result.status === 0, result.error?.message ?? result.stderr);
  process.stdout.write(result.stdout);
}

function checkConformance(root) {
  const rules = verifyInventory(root);
  const core = containedPath(root, "core");
  const coreCases = readCorpusJson(containedPath(core, "cases.json"));
  const completeCases = readCorpusJson(containedPath(root, "cases.json"));
  requireValue(coreCases.docai_messaging === "1.0.0" && coreCases.scope === "compatibility-core"
    && completeCases.docai_messaging === "1.0.0" && completeCases.scope === "conformance",
    "corpus version or scope differs");
  const projectionPath = "source/projection-input-manifest.json";
  const completeManifest = readCorpusJson(containedPath(root, projectionPath));
  requireValue(completeManifest.docaiMessaging === completeCases.docai_messaging
    && matchesPublicationScope(completeManifest), "Complete publication identity differs");
  const corePath = containedPath(core, projectionPath);
  const coreManifest = readCorpusJson(corePath);
  requireValue(coreManifest.docaiMessaging === coreCases.docai_messaging
    && matchesPublicationScope(coreManifest), "Core publication identity differs");
  const coreSet = loadDocumentSet(containedPath(core, "valid/full"));
  const index = coreSet.files.find(file => file.path === "INDEX.md");
  const digest = createHash("sha256").update(fs.readFileSync(corePath)).digest("hex");
  requireValue(index?.metadata?.["docai-messaging"] === coreManifest.docaiMessaging
    && index.identity?.projection_digest === `sha256:${digest}`, "Core full projection differs from manifest");
  for (const source of coreManifest.sources) {
    const bytes = fs.readFileSync(containedPath(core, `source/${source.location}`));
    requireValue(`sha256:${createHash("sha256").update(bytes).digest("hex")}` === source.sha256,
      `Core source digest differs: ${source.location}`);
  }
  runChecker("./check-core-fixtures.mjs", core);
  runChecker("./check-complete-fixtures.mjs", root);
  const compatibility = runReleaseCompatibility(root);
  requireValue(compatibility.exitCode === 0, compatibility.report);
  const complete = runCompleteFixtureCorpus(root, { requireComplete: true });
  requireValue(complete.exitCode === 0, complete.report);
  for (const rule of rules.filter(rule => rule.scope === "complete")) {
    const witness = complete.ruleCoverage[rule.rule_id];
    requireValue(witness.valid.length > 0 && witness.invalid.length > 0, `missing rule evidence: ${rule.rule_id}`);
  }
  requireValue(complete.coverage.conditional.every(row => compatibility.covered.includes(row.id)),
    "missing release compatibility coverage");
  const count = coreCases.cases.length + complete.passed + compatibility.passed;
  process.stdout.write(`DocAI Messaging 1.0.0 conformance: PASS (${count} cases, ${complete.passed} complete, `
    + `${compatibility.passed} compatibility, 0 coverage gaps)\n`);
}

try {
  requireValue(process.argv.length === 3, "Usage: check-conformance-fixtures.mjs <corpus-root>");
  checkConformance(path.resolve(process.argv[2]));
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
