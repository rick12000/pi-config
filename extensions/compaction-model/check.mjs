// Run from the agent directory: node --test extensions/compaction-model/check.mjs
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const piRoot = process.env.PI_PACKAGE_DIR ?? join(process.env.APPDATA, "npm/node_modules/@earendil-works/pi-coding-agent");
const { loadExtensions } = await import(pathToFileURL(join(piRoot, "dist/core/extensions/loader.js")));
const loaded = await loadExtensions([resolve("extensions/compaction-model.ts")], process.cwd());
assert.deepEqual(loaded.errors, []);
const [handler] = loaded.extensions[0].handlers.get("session_before_compact");
const model = { id: "videl-average", provider: "local-qwen", api: "openai-completions", reasoning: true };
const usage = { input: 10, output: 4, cacheRead: 0, cacheWrite: 0, totalTokens: 14,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };

test("native compaction routing and failure boundaries", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "pi-compaction-check-"));
  const oldDir = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = dir;
  t.after(async () => {
    if (oldDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = oldDir;
    await rm(dir, { recursive: true, force: true });
  });
  let calls, warnings, response, onRequest, available;
  const ctx = {
    hasUI: true,
    ui: { notify: (message) => warnings.push(message) },
    modelRegistry: {
      find(provider, id) {
        assert.equal(provider, "local-qwen");
        assert.equal(id, "videl-average");
        return available ? model : undefined;
      },
      streamSimple(selected, context, options) {
        assert.equal(selected, model);
        assert.equal(options.reasoning, undefined);
        assert.equal(options.cacheRetention, "none");
        calls.push({ context, options });
        onRequest?.();
        return { result: async () => ({ role: "assistant", content: [{ type: "text", text: "Checkpoint" }],
          api: model.api, provider: model.provider, model: model.id, timestamp: 0, usage, stopReason: "stop", ...response }) };
      },
    },
  };
  const config = (value) => writeFile(join(dir, "settings.json"), JSON.stringify({ compactionModel: value }));
  const event = () => ({ type: "session_before_compact", reason: "manual", willRetry: false,
    customInstructions: "Preserve the decision", signal: new AbortController().signal, branchEntries: [],
    preparation: { firstKeptEntryId: "keep", tokensBefore: 200, isSplitTurn: false,
      messagesToSummarize: [{ role: "user", content: "Work to summarize", timestamp: 0 }],
      turnPrefixMessages: [], settings: { enabled: true, reserveTokens: 100, keepRecentTokens: 100 },
      fileOps: { read: new Set(["current.ts"]), edited: new Set(), written: new Set(), deleted: new Set() } } });
  const reset = async () => {
    calls = []; warnings = []; response = {}; available = true; onRequest = undefined;
    await config({ model: "local-qwen/videl-average" });
  };

  for (const reason of ["manual", "threshold", "overflow"]) await t.test(reason, async () => {
    await reset();
    const input = event(); input.reason = reason;
    input.preparation.previousSummary = "Previous checkpoint";
    input.branchEntries = [{ type: "compaction", details: { localCompactionModel: 1,
      readFiles: ["earlier.ts", 42], modifiedFiles: ["changed.ts"] } }];
    const result = await handler(input, ctx);
    assert.equal(calls.length, 1);
    assert.equal(result.compaction.firstKeptEntryId, "keep");
    assert.equal(result.compaction.tokensBefore, 200);
    assert.deepEqual(result.compaction.usage, usage);
    assert.deepEqual(result.compaction.details.readFiles, ["current.ts", "earlier.ts"]);
    assert.deepEqual(result.compaction.details.modifiedFiles, ["changed.ts"]);
    assert.deepEqual([...input.preparation.fileOps.read], ["current.ts"]);
    assert.match(JSON.stringify(calls[0].context), /Previous checkpoint/);
    assert.match(JSON.stringify(calls[0].context), /Preserve the decision/);
  });
  await t.test("split turn uses both native summaries", async () => {
    await reset(); const input = event();
    input.preparation.isSplitTurn = true;
    input.preparation.turnPrefixMessages = input.preparation.messagesToSummarize;
    const result = await handler(input, ctx);
    assert.equal(calls.length, 2);
    assert.match(result.compaction.summary, /Turn Context/);
  });
  await t.test("disabled or absent delegates to Pi", async () => {
    await reset();
    for (const value of [false, undefined]) {
      await config(value); assert.equal(await handler(event(), ctx), undefined);
    }
    assert.equal(calls.length, 0);
  });
  await t.test("invalid config, missing model and provider failures cancel without leaking errors", async () => {
    for (const value of [null, {}, { model: "invalid" }, { model: "local-qwen/videl-average", thinkingLevel: "high" }]) {
      await reset(); await config(value);
      assert.deepEqual(await handler(event(), ctx), { cancel: true }); assert.equal(calls.length, 0);
    }
    await reset(); available = false;
    assert.deepEqual(await handler(event(), ctx), { cancel: true }); assert.equal(calls.length, 0);
    await reset(); onRequest = () => { throw new Error("SECRET simulated authentication error"); };
    assert.deepEqual(await handler(event(), ctx), { cancel: true });
    assert.equal(warnings.length, 1); assert.doesNotMatch(warnings[0], /SECRET/);
    await reset(); await writeFile(join(dir, "settings.json"), "{");
    assert.deepEqual(await handler(event(), ctx), { cancel: true }); assert.equal(calls.length, 0);
  });
  await t.test("aborts and incomplete summaries never produce checkpoints", async () => {
    for (const stopReason of ["length", "error", "aborted"]) {
      await reset(); response = { stopReason };
      assert.deepEqual(await handler(event(), ctx), { cancel: true });
    }
    await reset(); response = { content: [] };
    assert.deepEqual(await handler(event(), ctx), { cancel: true });
    await reset(); response = { content: [{ type: "text", text: "Checkpoint" },
      { type: "toolCall", id: "call", name: "bash", arguments: {} }] };
    assert.deepEqual(await handler(event(), ctx), { cancel: true });
    await reset(); const input = event(); const controller = new AbortController(); input.signal = controller.signal;
    controller.abort(); assert.deepEqual(await handler(input, ctx), { cancel: true }); assert.equal(calls.length, 0);
    await reset();
    const during = new AbortController(); input.signal = during.signal; onRequest = () => during.abort();
    assert.deepEqual(await handler(input, ctx), { cancel: true }); assert.equal(warnings.length, 0);
  });
  await t.test("only our latest checkpoint metadata is restored", async () => {
    await reset(); const input = event();
    input.branchEntries = [{ type: "compaction", details: { localCompactionModel: 1, readFiles: ["stale.ts"] } },
      { type: "compaction", details: { readFiles: ["foreign.ts"] } }];
    const result = await handler(input, ctx);
    assert.deepEqual(result.compaction.details.readFiles, ["current.ts"]);
  });
  await t.test("reporting failure still cancels", async () => {
    await reset(); available = false;
    const brokenUI = { ...ctx, ui: { notify() { throw new Error("UI unavailable"); } } };
    assert.deepEqual(await handler(event(), brokenUI), { cancel: true });
  });
});
