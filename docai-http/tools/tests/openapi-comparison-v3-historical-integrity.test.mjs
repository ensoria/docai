import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { verifyHistoricalCalibration } from "../check-openapi-comparison-v3-historical-integrity.mjs";

function fixture(t, manifestPath) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docai-historical-integrity-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of [manifestPath, ...manifest.artifacts.map(a => a.path)]) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(file, target);
  }
  return { root, file: relative => path.join(root, relative) };
}

for (const [version, count] of [["3.0.0-calibration.2", 69], ["3.0.0-calibration.3", 77]]) {
  const packagePath = `docai-http/benchmarks/openapi-comparison/v3/calibrations/${version}`;
  const manifestPath = `${packagePath}/freeze-manifest.json`;

  test(`${version} reports full artifact agreement separately from runtime reproduction`, async t => {
    const { root } = fixture(t, manifestPath);
    const result = await verifyHistoricalCalibration(version, { repositoryRoot: root });
    assert.equal(result.artifact_integrity, "pass");
    assert.equal(result.verified_artifacts, count);
    assert.ok(["pass", "not-reproduced"].includes(result.runtime_reproduction));
    assert.equal(result.runtime_reproduction === "pass", result.runtime_identity_matches);
  });

  test(`${version} requires the original manifest, all declared bytes and discovered inventory`, async t => {
    for (const [name, change, expected] of [
      ["manifest", f => fs.appendFileSync(f.file(manifestPath), "\n"), /manifest.*digest/i],
      ["content", f => fs.appendFileSync(f.file(`${packagePath}/README.md`), "\n"), /SHA-256 mismatch/],
      ["missing private input", f => fs.unlinkSync(f.file(`${packagePath}/private/prompts/calibration.jsonl`)), /missing/i],
      ["extra artifact", f => fs.writeFileSync(f.file(`${packagePath}/extra.md`), "extra\n"), /inventory|artifact class/i],
      ["symlink", f => {
        const file = f.file(`${packagePath}/README.md`);
        fs.renameSync(file, f.file("original-readme.md"));
        fs.symlinkSync(f.file("original-readme.md"), file);
      }, /symlink/i],
    ]) {
      await t.test(name, async sub => {
        const f = fixture(sub, manifestPath);
        change(f);
        await assert.rejects(verifyHistoricalCalibration(version, { repositoryRoot: f.root }), expected);
      });
    }
  });
}
