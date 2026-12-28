import fs from "node:fs";
import path from "node:path";
import { spawnSync, spawn as spawnChild } from "node:child_process";
import { fixture } from "./calibration6-stop-helpers.mjs";
import { documentedNativeResponse } from "./calibration6-evidence-helpers.mjs";

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

export async function cliFixture() {
  const f = await fixture();
  try {
    const freeze = await f.load("freeze");
    const frozen = f.sealed;
    const candidateFile = path.join(f.root, "reviewed-freeze-candidate.json");
    fs.writeFileSync(candidateFile, json(frozen));
    fs.writeFileSync(path.join(f.packageDir, "plan.json"), json(frozen.plan));
    fs.writeFileSync(path.join(f.packageDir, "freeze-manifest.json"), json(frozen.manifest));
    assertFrozen();
    function assertFrozen() { return freeze.validateFrozenPackage({ packageDir: f.packageDir, repositoryRoot: f.root, privateRequired: true }); }
    const { renderedProviderPrompt } = await f.load("provider-adapter-utils");
    const mappings = f.prompts.map(prompt => {
      const output = JSON.stringify(f.tasks.find(task => task.id === prompt.task_id).private.expected_outcome);
      const response = f.response(prompt);
      const raw = prompt.target.provider === "anthropic" ? { ...response.raw_response, content: [{ type: "text", text: output }] }
        : documentedNativeResponse(prompt.target.provider, response.resolved_model, output);
      return { ...renderedProviderPrompt(prompt), run_id: prompt.run_id, raw };
    });
    const mappingsFile = path.join(f.root, "mock-responses.json");
    fs.writeFileSync(mappingsFile, json(mappings));
    const transportLog = path.join(f.root, "transport.jsonl");
    const preload = path.join(f.root, "mock-fetch.mjs");
    fs.writeFileSync(preload, `import fs from "node:fs";
import tls from "node:tls";
import { EventEmitter } from "node:events";
tls.connect = ({host, servername, port, rejectUnauthorized}) => {
  if (port !== 443 || servername !== host || rejectUnauthorized !== true) throw Error("unexpected TLS options");
  const socket = Object.assign(new EventEmitter(), { authorized: true, destroy() {} });
  queueMicrotask(() => {
    if (host === process.env.TASK6_TLS_FAILURE) socket.emit("error", Object.assign(new Error("fake-openai"), {code: "ENOTFOUND"}));
    else socket.emit("secureConnect");
  });
  return socket;
};
const HostDate = globalThis.Date;
const now = HostDate.parse(process.env.TASK6_TEST_NOW ?? "2026-12-25T12:00:00.000Z");
globalThis.Date = class extends HostDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
const mappings = JSON.parse(fs.readFileSync(${JSON.stringify(mappingsFile)}, "utf8"));
globalThis.fetch = async (url, options) => {
  const body = JSON.parse(options.body);
  const user = body.messages?.[0]?.content ?? body.input;
  const system = body.instructions ?? body.system ?? body.system_instruction;
  const match = mappings.find((row) => row.user === user && row.system === system && row.raw.model === body.model);
  if (!match) throw new Error("unexpected synthetic request");
  fs.appendFileSync(${JSON.stringify(transportLog)}, JSON.stringify({ url, body, run_id: match.run_id, at: new Date().toISOString() }) + "\\n");
  if (process.env.TASK6_HOLD_TRANSPORT === "yes") {
    while (!fs.existsSync(${JSON.stringify(path.join(f.root, "release-transport"))})) await new Promise(resolve => setTimeout(resolve, 20));
  }
  const payload = { ...match.raw, model: body.model };
  if (process.env.TASK6_FAKE_NATIVE === "openai-billing" && url.includes("openai")) payload.output[0].content[0].billing_addon = null;
  if (process.env.TASK6_FAKE_NATIVE === "google-tool" && url.includes("googleapis")) payload.steps.push({ type: "function_call", name: "unexpected", arguments: {}, id: "synthetic-tool" });
  if (process.env.TASK6_FAKE_TRANSPORT === "reject") throw new Error("ambiguous fake fetch failure", {cause: {code: "ENOTFOUND", message: "fake-openai"}});
  if (process.env.TASK6_FAKE_TRANSPORT === "read") return { ok: true, status: 200, text: async () => { throw new Error("fake response read failure"); } };
  if (process.env.TASK6_FAKE_TRANSPORT === "partial") {
    if (url.includes("anthropic")) { payload.stop_reason = "max_tokens"; payload.content[0].text = '{"partial":'; }
    else {
      payload.status = "incomplete"; payload.incomplete_details = { reason: "max_output_tokens" };
      if (url.includes("openai")) payload.output[0].content[0].text = '{"partial":';
      else payload.steps.find(step => step.type === "model_output").content[0].text = '{"partial":';
    }
  }
  return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } });
};
`);
    const env = { ...process.env, NODE_OPTIONS: "", TASK6_TEST_NOW: "2026-12-25T12:00:00.000Z", OPENAI_API_KEY: "fake-openai", ANTHROPIC_API_KEY: "fake-claude", GOOGLE_API_KEY: "fake-google", GEMINI_API_KEY: "fake-google", DOCAI_LIVE_LLM_APPROVED_CALIBRATION: f.plan.plan_version };
    function spawn(name = "run-calibration", args = ["--execute"], overrides = {}) {
      // realpath prevents /var versus /private/var from skipping guarded entrypoints.
      const file = fs.realpathSync(path.join(f.packageDir, "runtime", `${name}.mjs`));
      // The full CLI revalidates retained evidence after each of 24 mock
      // calls. Allow for contention with the other offline test workers.
      const result = spawnSync(process.execPath, ["--import", preload, file, ...args], {
        cwd: fs.realpathSync(f.root), env: { ...env, ...overrides }, encoding: "utf8", timeout: 300000,
      });
      if (result.error) throw result.error;
      return result;
    }
    function spawnAsync(overrides = {}) {
      const file = fs.realpathSync(path.join(f.packageDir, "runtime/run-calibration.mjs"));
      return spawnChild(process.execPath, ["--import", preload, file, "--execute"], { cwd: fs.realpathSync(f.root), env: { ...env, ...overrides }, stdio: ["ignore", "pipe", "pipe"] });
    }
    const requests = () => fs.existsSync(transportLog) ? fs.readFileSync(transportLog, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [];
    return { ...f, freeze, candidateFile, spawn, spawnAsync, assertFrozen, requests, calls: () => requests().length };
  } catch (error) { f.cleanup(); throw error; }
}
