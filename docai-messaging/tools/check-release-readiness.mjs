#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { COMPLETE_REQUIREMENTS, CONDITIONAL_REQUIREMENTS, containedPath, requireValue } from "./lib/complete-corpus-contract.mjs";
import { loadDocumentSet } from "./lib/document-set.mjs";
import { computeSetDigest, deriveShortId } from "./lib/identity.mjs";

const tools = path.dirname(fileURLToPath(import.meta.url));
const messaging = path.dirname(tools);
const rc = containedPath(messaging, "fixtures/release-candidates/v1.0.0-rc.1");
const stable = containedPath(messaging, "fixtures/conformance/v1.0.0");
const reviewedInventory = "bd31f2a16aa0b32320eb6cb5cd0f9d9bbbf79f465cd31fe3062264c37bfbf19d";
const checkerSnapshot = "9b76524d2520ae697a8752c568c825f657824fffb93d31d20ee31f2de5270288";
const specification = {
  draft: {
    status: "Draft", label: "v1.0.0-rc.1 | complete surface under review",
    digest: "201dd4751a2d4b0053d90ba495158e961e51e7b9e96ed36106a5f12cf30466ff"
  },
  stable: {
    status: "Stable", label: "v1.0.0 | complete surface",
    digest: "c542b3584d1f18bda3d67db97f38b122be9761b0dd3200d131b440c5060586e5"
  }
};

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function files(root, prefix = "") {
  return fs.readdirSync(path.join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return files(root, name);
    requireValue(entry.isFile(), `unexpected entry: ${name}`);
    return [name];
  });
}

function verifySpecification(preFreeze) {
  const expected = preFreeze ? specification.draft : specification.stable;
  const readme = fs.readFileSync(containedPath(messaging, "README.md"), "utf8");
  const lines = readme.split("\n");
  requireValue(lines.includes(`> Specification version: 1.0.0 | status: ${expected.status}`),
    `expected specification 1.0.0 with status ${expected.status}`);
  requireValue(lines.includes(`> Publication label: ${expected.label}`), "publication label differs");
  requireValue(digest(readme) === expected.digest, "specification differs from the reviewed release text");
  for (const name of ["CHANGELOG.md", "RELEASE.md"]) {
    const text = fs.readFileSync(containedPath(messaging, name), "utf8");
    requireValue(text.includes("v1.0.0") && text.includes("fixtures/conformance/v1.0.0/"),
      `missing release version or corpus reference: ${name}`);
  }
}

function verifyChecker() {
  const names = [...fs.readdirSync(tools), ...files(tools, "lib")]
    .filter(name => /\.(?:mjs|py|txt)$/.test(name) && name !== "check-release-readiness.mjs")
    .sort();
  const snapshot = names.map(name => `${digest(fs.readFileSync(containedPath(tools, name)))}  ${name}\n`).join("");
  requireValue(digest(snapshot) === checkerSnapshot, "checker snapshot differs");
}

function verifyCopies() {
  const names = files(rc).sort();
  requireValue(isDeepStrictEqual(names, files(stable).sort()), "RC and stable file membership differs");
  for (const name of names) {
    requireValue(fs.readFileSync(containedPath(rc, name)).equals(fs.readFileSync(containedPath(stable, name))),
      `RC and stable bytes differ: ${name}`);
  }
  const inventory = fs.readFileSync(containedPath(stable, "CONFORMANCE.json"));
  requireValue(digest(inventory) === reviewedInventory, "reviewed inventory differs");
  return names.length;
}

function profileIdentity(root, profile) {
  const set = loadDocumentSet(containedPath(root, profile));
  const index = set.files.find(file => file.path === "INDEX.md");
  requireValue(set.diagnostics.length === 0 && index?.metadata?.["docai-messaging"] === "1.0.0"
    && index.metadata.profile === profile && index.identity, `invalid ${profile} root`);
  const identity = index.identity;
  const projection = fs.readFileSync(containedPath(root, "source/projection-input-manifest.json"));
  requireValue(identity.projection_digest === `sha256:${digest(projection)}`
    && identity.projection_id === deriveShortId(identity.projection_digest)
    && identity.set_digest === computeSetDigest(set.files)
    && identity.set_id === deriveShortId(identity.set_digest), `invalid ${profile} identity`);
  return { paths: set.paths, identity };
}

function verifyEvidence() {
  const coverage = fs.readFileSync(containedPath(stable, "COVERAGE.md"), "utf8");
  for (const id of [...COMPLETE_REQUIREMENTS, ...CONDITIONAL_REQUIREMENTS]) {
    requireValue(coverage.includes(`| ${id} |`), `missing coverage row: ${id}`);
  }
  const review = fs.readFileSync(containedPath(stable, "REVIEW.md"), "utf8");
  for (const category of ["Blocker", "Wording issue", "Open question"]) {
    requireValue(review.includes(`| ${category} | 0 |`), `unresolved review category: ${category}`);
  }
  for (const name of ["SOURCE-TRACEABILITY.md", "core/SOURCE-TRACEABILITY.md", "TOKEN-EVIDENCE.md"]) {
    requireValue(fs.statSync(containedPath(stable, name)).size > 0, `missing evidence: ${name}`);
  }
}

function checkRelease(preFreeze) {
  verifySpecification(preFreeze);
  verifyChecker();
  const count = verifyCopies();
  for (const profile of ["full", "compact"]) {
    requireValue(isDeepStrictEqual(profileIdentity(rc, profile), profileIdentity(stable, profile)),
      `RC and stable ${profile} identity differs`);
  }
  verifyEvidence();
  const result = spawnSync(process.execPath, [path.join(tools, "check-conformance-fixtures.mjs"), stable],
    { encoding: "utf8" });
  requireValue(result.status === 0, result.error?.message ?? result.stderr);
  process.stdout.write(result.stdout);
  process.stdout.write(`RC and stable parity: ${count} files, full and compact identities verified.\n`);
  const check = preFreeze ? "pre-freeze verification" : "release readiness";
  process.stdout.write(`DocAI Messaging v1.0.0 ${check}: PASS\n`);
}

try {
  const args = process.argv.slice(2);
  requireValue(args.length === 0 || (args.length === 1 && args[0] === "--pre-freeze"),
    "Usage: check-release-readiness.mjs [--pre-freeze]");
  checkRelease(args.length === 1);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
