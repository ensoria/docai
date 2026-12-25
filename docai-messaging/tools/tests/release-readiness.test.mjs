import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const messaging = fileURLToPath(new URL("../../", import.meta.url));
const stable = "fixtures/conformance/v1.0.0";
const rc = "fixtures/release-candidates/v1.0.0-rc.1";

function copyRelease(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-release-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const name of ["tools", "README.md", "CHANGELOG.md", "RELEASE.md", "fixtures/rules.json", rc, stable]) {
    const target = path.join(root, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(path.join(messaging, name), target, { recursive: true });
  }
  return root;
}

function check(root, ...args) {
  return spawnSync(process.execPath, [path.join(root, "tools/check-release-readiness.mjs"), ...args], {
    encoding: "utf8"
  });
}

test("a release cannot pass with an unrecognized publication label", t => {
  const root = copyRelease(t);
  const file = path.join(root, "README.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^> Publication label: .*$/m, "> Publication label: other"));
  const result = check(root, "--pre-freeze");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /publication label/);
});

test("the release command requires an approved stable specification", t => {
  const root = copyRelease(t);
  const file = path.join(root, "README.md");
  const draft = fs.readFileSync(file, "utf8").replace("status: Stable", "status: Draft")
    .replace("v1.0.0 | complete surface", "v1.0.0-rc.1 | complete surface under review");
  fs.writeFileSync(file, draft);
  const result = check(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /status Stable/);
});

test("the freeze check rejects a change to either copy and a shared inventory edit", t => {
  const root = copyRelease(t);
  const file = path.join(root, stable, "REVIEW.md");
  fs.appendFileSync(file, " ");
  assert.match(check(root, "--pre-freeze").stderr, /REVIEW.md/);
  fs.copyFileSync(path.join(root, rc, "REVIEW.md"), file);
  for (const directory of [rc, stable]) {
    fs.appendFileSync(path.join(root, directory, "CONFORMANCE.json"), " ");
  }
  assert.match(check(root, "--pre-freeze").stderr, /reviewed inventory/);
});

test("the freeze check detects a change to the conformance checker", t => {
  const root = copyRelease(t);
  fs.appendFileSync(path.join(root, "tools/check-conformance-fixtures.mjs"), " ");
  assert.match(check(root, "--pre-freeze").stderr, /checker snapshot/);
});

test("the documented stable wording and complete frozen corpus pass the release gate", t => {
  const root = copyRelease(t);
  const file = path.join(root, "README.md");
  const release = fs.readFileSync(path.join(root, "RELEASE.md"), "utf8");
  const [declarations, paragraph] = Array.from(release.matchAll(/```markdown\n([\s\S]*?)\n```/g), match => match[1]);
  const text = fs.readFileSync(file, "utf8")
    .replace(/^> Specification version: .*\n\n> Publication label: .*$/m, declarations)
    .replace(/^The \[(?:release candidate|v1\.0\.0 conformance corpus)\].*$/m, paragraph);
  fs.writeFileSync(file, text);
  const result = check(root);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1246 cases, 938 complete, 44 compatibility, 0 coverage gaps/);
  assert.match(result.stdout, /DocAI Messaging v1\.0\.0 release readiness: PASS/);
});
