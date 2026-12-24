import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runReleaseCompatibility } from "../lib/release-compatibility.mjs";
import { auditCompleteManifestShape } from "../lib/complete-manifest-contract.mjs";
import { resolveTrustedCompleteExampleAdapters } from "../lib/complete-example-adapters.mjs";
import { parseOpeningMetadata } from "../lib/metadata.mjs";
import * as tables from "../lib/tables.mjs";
import { loadDocumentSet } from "../lib/document-set.mjs";
import { validateCompleteDocumentSet } from "../lib/validators/complete.mjs";
import { loadTrustedCompleteExampleAdapterOptions } from "../lib/complete-example-adapters.mjs";
import { candidate } from "./helpers/complete-contributor-fixture.mjs";

const stamp = "> docai-messaging: 1.1.0 | profile: full | perspective: app | coverage: complete | knowledge: complete | source_refs: all";
const readerVersion = "1.0.0";
const rc = fileURLToPath(new URL("../../fixtures/release-candidates/v1.0.0-rc.1/", import.meta.url));

test("a 1.0 reader skips only self-bounded future metadata and preserves extensions", () => {
  const input = stamp + " | future.key: a\\|b | x-note: kept";
  const { value, diagnostics } = parseOpeningMetadata(input, { readerVersion });
  assert.deepEqual(diagnostics, []);
  assert.equal(value["x-note"], "kept");
  assert.equal(Object.hasOwn(value, "future.key"), false);
  assert.equal(parseOpeningMetadata(input).value, null);
  assert.equal(parseOpeningMetadata(input.replace("1.1.0", "1.0.1"), { readerVersion }).value, null);
  assert.equal(parseOpeningMetadata(stamp.replace("1.1.0", "2.0.0"), { readerVersion }).value, null);
  assert.equal(parseOpeningMetadata(input + " | later: value", { readerVersion }).value, null);
});

test("a 1.0 reader keeps the known column prefix and ignores unknown suffix order", () => {
  const lines = ["| Name | Type | z | a | x-note |", "|---|---|---|---|---|", "| trace | string | b | c | d |"];
  const result = tables.readExactColumnTable(lines, ["Name", "Type"], { readerVersion, documentVersion: "1.1.0" });
  assert.deepEqual(result.value.rows, [["trace", "string"]]);
  assert.deepEqual(result.value.header, ["Name", "Type"]);
  assert.equal(tables.readExactColumnTable(lines, ["Name", "Type"], { readerVersion, documentVersion: "1.0.0" }).value, null);
});

test("only 1.x rejects a repeated logical Headers Name in an ordinary document", () => {
  for (const version of ["0.17.1", "1.0.0"]) {
    const set = loadDocumentSet(candidate + "full");
    const options = loadTrustedCompleteExampleAdapterOptions(candidate, [set]);
    for (const file of set.files) {
      file.metadata["docai-messaging"] = version;
      file.content = file.content.replace("docai-messaging: 0.17.1", "docai-messaging: " + version);
    }
    const orders = set.files.find(file => file.path === "channels/orders.md");
    orders.content = orders.content.replace(/^\| message-id \| string \| always .*$/m, row => row + "\n" + row);
    const { diagnostics } = validateCompleteDocumentSet(set, { ...options, wholeSet: false });
    assert.deepEqual(diagnostics.map(item => item.ruleId), version === "0.17.1" ? [] : ["DM-MSG-001"]);
  }
});

test("RC publication identity and built-in mapping versions must move together", () => {
  const manifest = JSON.parse(fs.readFileSync(candidate + "source/projection-input-manifest.json"));
  manifest.docaiMessaging = "1.0.0";
  assert.notDeepEqual(auditCompleteManifestShape(manifest), []);
  assert.deepEqual(resolveTrustedCompleteExampleAdapters(manifest), []);
  manifest.publicationPolicy.id = "docai-messaging-conformance";
  for (const adapter of manifest.adapters) {
    if (adapter.ruleVersion === "docai-messaging-0.17.1") adapter.ruleVersion = "docai-messaging-1.0.0";
  }
  assert.deepEqual(auditCompleteManifestShape(manifest), []);
  assert.equal(resolveTrustedCompleteExampleAdapters(manifest).length, 1);
  manifest.adapters.find(entry => entry.class === "schema").ruleVersion = "docai-messaging-0.17.1";
  assert.notDeepEqual(auditCompleteManifestShape(manifest), []);
});

test("RC compatibility witnesses run against the stamped 1.0.0 profiles", () => {
  const result = runReleaseCompatibility(rc);
  assert.equal(result.exitCode, 0, result.report);
  assert.deepEqual(result.covered, ["R8-1X-001", "R8-1X-002", "RELEASE-HDR-001"]);
});

test("a single remaining positive and negative pair cannot replace required reader witnesses", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-compatibility-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(rc, root, { recursive: true });
  const manifestPath = path.join(root, "compatibility/cases.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath));
  manifest.cases = manifest.cases.filter(entry => entry.id !== "metadata-duplicate-invalid");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  assert.throws(() => runReleaseCompatibility(root), /missing compatibility witness/);
});

test("a pre-1.0 reader cannot skip newer minor structures", () => {
  const input = stamp.replace("1.1.0", "0.18.0");
  assert.equal(parseOpeningMetadata(input, { readerVersion: "0.17.1" }).value, null);
  assert.equal(parseOpeningMetadata(input + " | new: value", { readerVersion: "0.18.0" }).value, null);
  assert.equal(parseOpeningMetadata(input.replace("0.18.0", "0.17.2"), { readerVersion: "0.17.1" }).diagnostics.length, 0);
});
