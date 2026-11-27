import { isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { extractPdf, isPdfFile, readPdfBytes } from "./extract.ts";
import { formatPdfText } from "./format.ts";
import { resolveUserPath } from "./paths.ts";

const TOOL = "read_pdf";

function failureMessage(error: unknown): string {
	return error instanceof Error ? error.message : "unknown error";
}

export default function readPdfExtension(pi: ExtensionAPI) {
	pi.registerTool({
		name: TOOL,
		label: TOOL,
		description:
			'Read the text layer of a local PDF. Embedded images are skipped, and a page with no text layer is reported as empty. Output is truncated to 2000 lines or 50KB, whichever comes first. Use offset and limit to continue, and pages to select pages (for example "1-5" or "8-"). At most 50 pages per call. Files over 32MB are refused. Password-protected PDFs are refused.',
		promptSnippet: "Read text from a local PDF",
		promptGuidelines: [
			"Use read_pdf for PDF files. The read tool does not extract PDF text; if read is blocked as a PDF, call read_pdf with the same path.",
			"read_pdf returns the text layer only and skips embedded images. It does not OCR a scan. Continue a long PDF with offset, or pass pages to select a page range.",
		],
		annotations: {
			readOnlyHint: true,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false,
		},
		executionMode: "sequential",
		parameters: Type.Object({
			path: Type.String({ description: "Path to the PDF (relative or absolute)" }),
			offset: Type.Optional(Type.Number({ description: "Line number to start reading from (1-indexed)" })),
			limit: Type.Optional(Type.Number({ description: "Maximum number of lines to read" })),
			pages: Type.Optional(
				Type.String({ description: 'Pages to extract, such as "1-5", "3,7", or "8-". Default: the first 50 pages.' }),
			),
		}),
		outputSchema: Type.String(),
		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			const absolute = resolveUserPath(params.path, ctx.cwd);
			try {
				const bytes = await readPdfBytes(absolute);
				const extracted = await extractPdf(bytes, params.path, { pages: params.pages, signal });
				const formatted = formatPdfText(extracted, params.offset, params.limit);
				return {
					content: [{ type: "text" as const, text: formatted.text }],
					details: {
						pageCount: extracted.pageCount,
						pages: extracted.selected,
						truncation: formatted.truncation,
					},
					structuredContent: formatted.text,
				};
			} catch (error) {
				if (signal?.aborted || (error instanceof Error && error.message === "Operation aborted")) {
					throw new Error("Operation aborted");
				}
				throw new Error(`Cannot read ${params.path}: ${failureMessage(error)}`);
			}
		},
	});

	pi.on("tool_call", async (event, ctx) => {
		try {
			if (!isToolCallEventType("read", event)) return;
			if (!pi.getActiveTools().includes(TOOL)) return;
			const requested = event.input.path;
			if (requested.trim() === "") return;
			const absolute = resolveUserPath(requested, ctx.cwd);
			if (!(await isPdfFile(absolute))) return;
			return {
				block: true,
				reason: `This file is a PDF. Call read_pdf with path ${JSON.stringify(requested)}. read does not extract PDF text.`,
			};
		} catch {
			// A thrown tool_call hook blocks the tool. Let read continue.
			return;
		}
	});
}
