import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  compact,
  getAgentDir,
  type ExtensionAPI,
  type SessionEntry,
} from "@earendil-works/pi-coding-agent";

const DETAILS_VERSION = 1;
type CompactionPreparation = Parameters<typeof compact>[0];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Read only global settings: projects must not redirect conversation data.
async function configuredModel(): Promise<string | undefined> {
  const settings: unknown = JSON.parse(await readFile(join(getAgentDir(), "settings.json"), "utf8"));
  if (!isRecord(settings)) throw new Error("Invalid settings");
  const config = settings.compactionModel;
  if (config === undefined || config === false) return;
  if (!isRecord(config) || Object.keys(config).some((key) => key !== "model")) {
    throw new Error("Invalid compactionModel configuration");
  }
  if (typeof config.model !== "string" || !/^[^\s/]+\/\S+$/.test(config.model)) {
    throw new Error("Expected provider/model");
  }
  return config.model;
}

function withPreviousFiles(preparation: CompactionPreparation, entries: SessionEntry[]): CompactionPreparation {
  const read = new Set(preparation.fileOps.read);
  const edited = new Set(preparation.fileOps.edited);
  // Stop at the latest checkpoint; never revive metadata from older branches.
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.type !== "compaction") continue;
    const details: unknown = entry.details;
    if (isRecord(details) && details.localCompactionModel === DETAILS_VERSION) {
      for (const [key, target] of [["readFiles", read], ["modifiedFiles", edited]] as const) {
        const paths = details[key];
        if (Array.isArray(paths)) {
          for (const path of paths) if (typeof path === "string") target.add(path);
        }
      }
    }
    break;
  }
  return { ...preparation, fileOps: { ...preparation.fileOps, read, edited } };
}

export default function compactionModel(pi: ExtensionAPI): void {
  pi.on("session_before_compact", async (event, ctx) => {
    if (event.signal.aborted) return { cancel: true };
    try {
      const reference = await configuredModel();
      if (!reference) return;
      const separator = reference.indexOf("/");
      const model = ctx.modelRegistry.find(reference.slice(0, separator), reference.slice(separator + 1));
      if (!model) throw new Error("Compaction model unavailable");
      event.signal.throwIfAborted();
      const result = await compact(
        withPreviousFiles(event.preparation, event.branchEntries),
        model,
        undefined,
        undefined,
        event.customInstructions,
        event.signal,
        "off",
        async (selected, context, options) => {
          // SimpleStreamOptions represents off by omitting reasoning.
          const stream = ctx.modelRegistry.streamSimple(selected, context, { ...options, reasoning: undefined });
          const response = await stream.result();
          // Validate each summary before native compact() adds file metadata.
          if (response.stopReason === "aborted" ||
              !response.content.some((block) => block.type === "text" && block.text.trim())) {
            throw new Error("Missing summary");
          }
          return stream;
        },
      );
      if (event.signal.aborted) return { cancel: true };
      if (!result.summary.trim()) throw new Error("Empty summary");
      return {
        compaction: {
          ...result,
          details: { ...(isRecord(result.details) ? result.details : {}), localCompactionModel: DETAILS_VERSION },
        },
      };
    } catch {
      // Provider errors may contain credentials or conversation text. Do not log them.
      if (!event.signal.aborted) {
        const message = "Compaction cancelled. Check global compactionModel settings and model availability; the conversation model was not used.";
        try {
          if (ctx.hasUI) ctx.ui.notify(message, "warning");
          else console.warn(`[compaction-model] ${message}`);
        } catch {
          // Reporting must not throw: Pi ignores thrown hook errors and falls back.
        }
      }
      return { cancel: true };
    }
  });
}
