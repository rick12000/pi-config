---
title: Compaction model
tags:
  - pi
  - extensions
---

# Compaction model

`extensions/compaction-model.ts` routes `/compact`, automatic threshold compaction, and context overflow recovery to **`local-qwen/gotenks-large`**, with thinking off. The conversation model stays selected. Pi discovers this file automatically; no npm install, build, or package entry is needed.

Restart Pi or run `/reload` after adding or editing the extension. The configuration is read on each compaction, so changing its model does not require a reload. Foreground scouts load only the extensions listed in `subagents.defaultSubagentOnlyExtensions`; this extension is currently for the main session. See [[subagents]].

## Configuration

The global `~/.pi/agent/settings.json` contains:

```json
"compactionModel": {
  "model": "local-qwen/gotenks-large"
}
```

The value must be an exact `provider/model` reference in Pi's registry. Thinking is fixed to `off` in code. This local model's `models.json` profile maps `off` to `none`; the installed OpenAI completions provider sends `reasoning_effort: "none"`. Keep that mapping and the provider's `supportsReasoningEffort` support when editing the profile. The extension does not change the profile or the conversation's thinking setting.

Only the `model` field is accepted. Set `"compactionModel": false` or remove the section to restore Pi's ordinary compaction with the conversation model. A missing or malformed settings file, an invalid section, an unknown model, or a provider failure cancels compaction. There is no automatic fallback to another model and no extension retry loop. Resolve the problem and retry `/compact`.

The extension reads settings from Pi's `getAgentDir()`, including `PI_CODING_AGENT_DIR` when set. Project `.pi/settings.json` cannot override this route. The chosen provider receives conversation text for summarization; verify the global model reference and provider endpoint before changing either.

## How it works

The `session_before_compact` handler calls Pi's exported `compact()` with the prepared conversation, focus instructions, and abort signal. Pi owns summary prompts, previous-summary updates, split-turn summaries, retained messages, usage accounting, and checkpoint persistence. A normal compaction makes one summary request; a split turn can make two, sequentially. The extension adds no tool, slash command, prompt injection, subprocess, dependency, background timer, or session-file writer.

Requests use `ctx.modelRegistry.streamSimple`, so Pi resolves provider authentication, headers, base URL, and environment at request time. Thinking is explicitly off on each request, and native compaction disables prompt caching. Requests retain Pi's native output limit from the selected model. A smaller model's context must fit the prepared summary input; this extension does not truncate history to force it to fit. Videl average currently declares 131072 context tokens and 65536 maximum output tokens. Compaction thresholds still follow the conversation model, so switching to a larger-context conversation model can exceed Videl's capacity.

Pi marks extension-returned checkpoints with `fromHook`. Native preparation skips their prior file metadata. This extension marks its own details with `localCompactionModel: 1` and restores read/modified paths from only the latest checkpoint bearing that marker, using copied sets. It leaves the event's preparation unchanged. The marker is a schema identifier, not a security boundary against other code running inside Pi.

Aborts, empty responses, and incomplete or tool-calling summaries cannot become checkpoints. Failures produce a fixed warning without printing provider errors, credentials, or conversation text. Cancelling automatic compaction can prevent overflow recovery until the model is available again. Other extensions can also handle this event; avoid installing another compaction handler, since hook order can affect the result.

## Checks and maintenance

Validated against locally installed Pi **1.4.0** on 3 December 2026. A live check with synthetic history completed against the loopback server, verified the outgoing `videl-average` / `reasoning_effort: "none"` payload, and saved no session. The inspiration was [pi-compaction-model](https://github.com/JMHSV/pi-compaction-model); this implementation uses the installed Pi API directly and does not depend on that package.

From `~/.pi/agent`, run:

```powershell
node --test extensions/compaction-model/check.mjs
```

The check loads the real extension with Pi's Jiti loader and runs the installed native compactor with a fake provider stream. It covers manual/threshold/overflow routing, split turns, focus instructions, previous summaries, file tracking, cancellation, malformed configuration, unavailable models, provider errors, empty/truncated output, and safe warnings. It makes no model requests and uses temporary settings rather than changing yours. The check locates this Windows npm installation under `%APPDATA%/npm/node_modules`; set `PI_PACKAGE_DIR` to the Pi package directory for a different installation.

After `pi update` or `pi update --all`, run that check, restart Pi, and try `/compact Preserve the current goal and next steps` in a disposable conversation with enough history. Confirm a checkpoint appears and the local server records `videl-average` with `reasoning_effort: "none"`. Keep the current working conversation intact while testing. `pi update --extensions` does not update this local file; see [[packages]].

If an update breaks the check or changes compaction behavior, inspect these files under the installed `@earendil-works/pi-coding-agent` package:

- `dist/core/compaction/compaction.d.ts` and `.js`: `compact()` parameters, summary validation, caching, and file tracking.
- `dist/core/agent-session.js`: hook dispatch, cancellation, and checkpoint persistence.
- `dist/core/model-registry.d.ts`: `streamSimple()` and request-time authentication.
- `node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js`: thinking-off payload mapping.

Adapt the small handler and its integration check to the new API. Keep using Pi's compactor rather than copying its prompts. If Pi starts carrying file metadata from hook checkpoints itself, remove the restoration helper and update its tests. If the marker's format changes, retain support for older checkpoints or document their migration. There is no scheduled rebuild or dependency update for this extension.

Related: [[packages]] · [[subagents]] · [[read-pdf]]
