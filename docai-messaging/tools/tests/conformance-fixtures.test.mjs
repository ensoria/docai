import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const checker = fileURLToPath(new URL("../check-conformance-fixtures.mjs", import.meta.url));
const rc = fileURLToPath(new URL("../../fixtures/release-candidates/v1.0.0-rc.1/", import.meta.url));

function check(root) {
  return spawnSync(process.execPath, [checker, root], { encoding: "utf8" });
}

test("the conformance gate rejects an unversioned or incomplete corpus", () => {
  const result = check(path.dirname(rc));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CONFORMANCE.json/);
});

test("the conformance gate detects a removed recipe, changed evidence and unlisted files", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-conformance-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(rc, root, { recursive: true });
  const file = path.join(root, "evaluations/evidence-summary.json");
  const bytes = fs.readFileSync(file);
  fs.appendFileSync(file, " ");
  assert.match(check(root).stderr, /hash differs: evaluations\/evidence-summary.json/);
  fs.writeFileSync(file, bytes);
  fs.writeFileSync(path.join(root, "extra.md"), "unlisted");
  assert.match(check(root).stderr, /membership differs/);
  fs.unlinkSync(path.join(root, "extra.md"));
  fs.unlinkSync(path.join(root, "compatibility/focused/invalid/metadata-duplicate-invalid.json"));
  assert.match(check(root).stderr, /membership differs/);
});

test("the Core full projection must bind its reviewed manifest even after repinning", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-conformance-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(rc, root, { recursive: true });
  const manifestPath = path.join(root, "CONFORMANCE.json");
  const inventory = JSON.parse(fs.readFileSync(manifestPath));
  const relative = "core/source/projection-input-manifest.json";
  const file = path.join(root, relative);
  const bytes = Buffer.concat([fs.readFileSync(file), Buffer.from(" ")]);
  fs.writeFileSync(file, bytes);
  inventory.files[relative] = createHash("sha256").update(bytes).digest("hex");
  const publicationPath = path.join(root, "core/PUBLICATION.json");
  const publication = JSON.parse(fs.readFileSync(publicationPath));
  publication.projectionManifest.sha256 = `sha256:${inventory.files[relative]}`;
  fs.writeFileSync(publicationPath, JSON.stringify(publication));
  inventory.files["core/PUBLICATION.json"] = createHash("sha256").update(fs.readFileSync(publicationPath)).digest("hex");
  fs.writeFileSync(manifestPath, JSON.stringify(inventory));
  const result = check(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Core full projection differs from manifest/);
});

test("the 1.0.0 Core coverage gate requires the final adapter row", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-core-coverage-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(rc, "core"), root, { recursive: true });
  fs.copyFileSync(path.join(rc, "rules.json"), path.join(root, "rules.json"));
  const file = path.join(root, "COVERAGE.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^\| `R8-CORE-049` .*\n/m, ""));
  const result = spawnSync(process.execPath, [path.join(path.dirname(checker), "check-core-fixtures.mjs"), root],
    { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing-coverage-row:R8-CORE-049/);
});
