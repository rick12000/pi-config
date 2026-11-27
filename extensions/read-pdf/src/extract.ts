import { open } from "node:fs/promises";
import { basename } from "node:path";
import type { Glyph } from "./layout.ts";
import { itemsToText } from "./layout.ts";
export const MAX_PDF_BYTES = 32 * 1024 * 1024;
export const MAX_PAGES_PER_CALL = 50;

const MAX_TEXT_ITEMS = 8_000;
const MAX_PAGE_CHARS = 100_000;
const PDF_MAGIC = Buffer.from("%PDF-");

class PdfReadError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PdfReadError";
	}
}

export interface PdfPageText {
	number: number;
	text: string;
}

export interface ExtractedPdf {
	fileName: string;
	pageCount: number;
	selected: number[];
	capped: boolean;
	title?: string;
	pages: PdfPageText[];
}

interface PdfTextRun {
	str?: unknown;
	transform?: unknown;
	width?: unknown;
	height?: unknown;
	hasEOL?: unknown;
	dir?: unknown;
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function asNumber(value: unknown, fallback = 0): number {
	return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function parsePageSpec(spec: string, pageCount: number): number[] {
	if (spec.length > 200) throw new PdfReadError('pages is too long. Use a short list such as "1-10" or "4".');
	if (pageCount < 1) throw new PdfReadError("This PDF has no pages.");

	const pages: number[] = [];
	for (const raw of spec.split(",")) {
		const part = raw.trim();
		const range = /^(\d*)\s*-\s*(\d*)$/.exec(part);
		let start: number;
		let end: number;
		if (range && (range[1] !== "" || range[2] !== "")) {
			start = range[1] === "" ? 1 : Number(range[1]);
			end = range[2] === "" ? pageCount : Number(range[2]);
		} else if (/^\d+$/.test(part)) {
			start = end = Number(part);
		} else {
			throw new PdfReadError(`Invalid pages value ${JSON.stringify(spec)}. Use 1, 3-5, or 8-.`);
		}
		if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < 1) {
			throw new PdfReadError(`Invalid pages value ${JSON.stringify(spec)}. Pages start at 1.`);
		}
		if (start > pageCount) {
			throw new PdfReadError(`Page ${start} is past the end of this PDF (${pageCount} pages).`);
		}
		if (end < start) throw new PdfReadError(`Invalid pages value ${JSON.stringify(spec)}. A range must run forward.`);
		const last = Math.min(end, pageCount);
		for (let page = start; page <= last; page++) pages.push(page);
	}

	const unique: number[] = [];
	const seen = new Set<number>();
	for (const page of pages) {
		if (seen.has(page)) continue;
		seen.add(page);
		unique.push(page);
	}
	if (unique.length > MAX_PAGES_PER_CALL) {
		throw new PdfReadError(
			`pages selects ${unique.length} pages. read_pdf reads at most ${MAX_PAGES_PER_CALL} pages per call.`,
		);
	}
	return unique;
}

function selectPages(spec: string | undefined, pageCount: number): { selected: number[]; capped: boolean } {
	if (pageCount < 1) return { selected: [], capped: false };
	if (spec === undefined || spec.trim() === "") {
		const last = Math.min(pageCount, MAX_PAGES_PER_CALL);
		return {
			selected: Array.from({ length: last }, (_, index) => index + 1),
			capped: pageCount > MAX_PAGES_PER_CALL,
		};
	}
	return { selected: parsePageSpec(spec, pageCount), capped: false };
}

function toGlyphs(items: unknown[]): Glyph[] {
	const glyphs: Glyph[] = [];
	for (const item of items) {
		if (!item || typeof item !== "object" || !("str" in item)) continue;
		const run = item as PdfTextRun;
		if (typeof run.str !== "string" || run.str === "") continue;
		const transform = Array.isArray(run.transform) ? run.transform : [];
		const fontSize = Math.hypot(asNumber(transform[2]), asNumber(transform[3]));
		const height = asNumber(run.height);
		const dir = run.dir === "rtl" || run.dir === "ttb" ? run.dir : "ltr";
		glyphs.push({
			str: run.str,
			x: asNumber(transform[4]),
			y: asNumber(transform[5]),
			width: asNumber(run.width),
			height,
			fontSize: fontSize > 0 ? fontSize : height > 0 ? height : 12,
			hasEOL: run.hasEOL === true,
			dir,
		});
	}
	return glyphs;
}

function cleanTitle(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	const title = value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
	return title ? title.slice(0, 200) : undefined;
}

function pdfFailure(error: unknown): Error {
	if (error instanceof PdfReadError) return error;
	if (error instanceof Error && error.message === "Operation aborted") return error;
	const name = error instanceof Error ? error.name : "";
	const message = error instanceof Error ? error.message : "unknown error";
	if (name === "PasswordException" || /password/i.test(message)) {
		return new Error("This PDF is password protected. read_pdf does not unlock PDFs.");
	}
	if (name === "InvalidPDFException") return new Error("File is not a readable PDF.");
	const detail = message.replace(/\s+/g, " ").slice(0, 180);
	return new Error(`Could not read this PDF. ${detail}`);
}

export async function isPdfFile(absolutePath: string): Promise<boolean> {
	let handle: Awaited<ReturnType<typeof open>> | undefined;
	try {
		handle = await open(absolutePath, "r");
		const stat = await handle.stat();
		if (!stat.isFile() || stat.size < 5 || stat.size > MAX_PDF_BYTES) return false;
		const buf = Buffer.alloc(Math.min(1024, stat.size));
		const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
		return buf.subarray(0, bytesRead).includes(PDF_MAGIC);
	} catch {
		return false;
	} finally {
		await handle?.close();
	}
}

export async function readPdfBytes(absolutePath: string, maxBytes = MAX_PDF_BYTES): Promise<Uint8Array> {
	const handle = await open(absolutePath, "r");
	try {
		const stat = await handle.stat();
		if (!stat.isFile()) throw new Error("Path is not a file.");
		if (stat.size > maxBytes) {
			throw new Error(`PDF is ${formatBytes(stat.size)}, over the ${formatBytes(maxBytes)} limit.`);
		}
		if (stat.size < 5) throw new Error("File is not a PDF.");
		const buf = Buffer.alloc(stat.size);
		const { bytesRead } = await handle.read(buf, 0, stat.size, 0);
		const data = buf.subarray(0, bytesRead);
		if (!data.subarray(0, Math.min(data.length, 1024)).includes(PDF_MAGIC)) {
			throw new Error("File is not a PDF.");
		}
		return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
	} finally {
		await handle.close();
	}
}

interface PdfDocument {
	numPages: number;
	getPage(pageNumber: number): Promise<PdfPage>;
	getMetadata(): Promise<{ info?: { Title?: unknown } }>;
	cleanup(keepLoadedFonts?: boolean): Promise<unknown>;
}

interface PdfPage {
	getTextContent(options?: { includeMarkedContent?: boolean }): Promise<{ items: unknown[] }>;
	cleanup(resetStats?: boolean): boolean;
}

let pdfQueue: Promise<unknown> = Promise.resolve();

/** PDF.js keeps one worker in the process. Concurrent documents corrupt it. */
function exclusivePdf<T>(fn: () => Promise<T>): Promise<T> {
	const run = pdfQueue.then(fn, fn);
	pdfQueue = run.then(
		() => undefined,
		() => undefined,
	);
	return run;
}

export async function extractPdf(
	bytes: Uint8Array,
	fileName: string,
	options: { pages?: string; signal?: AbortSignal } = {},
): Promise<ExtractedPdf> {
	if (options.signal?.aborted) throw new Error("Operation aborted");
	return exclusivePdf(() => extractPdfNow(bytes, fileName, options));
}

async function extractPdfNow(
	bytes: Uint8Array,
	fileName: string,
	options: { pages?: string; signal?: AbortSignal },
): Promise<ExtractedPdf> {
	if (options.signal?.aborted) throw new Error("Operation aborted");
	const { getDocumentProxy } = await import("unpdf");
	const { VerbosityLevel } = await import("unpdf/pdfjs");
	let pdf: PdfDocument | undefined;
	try {
		// getDocument hands the buffer to the worker, which detaches it.
		pdf = (await getDocumentProxy(bytes.slice(), {
			verbosity: VerbosityLevel.ERRORS,
			useSystemFonts: false,
			enableXfa: false,
			isOffscreenCanvasSupported: false,
			isImageDecoderSupported: false,
			useWasm: false,
			maxImageSize: 0,
			disableAutoFetch: true,
			disableStream: true,
			disableRange: true,
			stopAtErrors: false,
		})) as PdfDocument;

		const { selected, capped } = selectPages(options.pages, pdf.numPages);
		let title: string | undefined;
		try {
			const metadata = await pdf.getMetadata();
			title = cleanTitle(metadata.info?.Title);
		} catch {
			title = undefined;
		}

		const pages: PdfPageText[] = [];
		for (const pageNumber of selected) {
			if (options.signal?.aborted) throw new Error("Operation aborted");
			const page = await pdf.getPage(pageNumber);
			try {
				const content = await page.getTextContent({ includeMarkedContent: false });
				const glyphs = toGlyphs(content.items);
				const clipped = glyphs.length > MAX_TEXT_ITEMS;
				let text = itemsToText(clipped ? glyphs.slice(0, MAX_TEXT_ITEMS) : glyphs);
				if (clipped) text += "\n[Page text truncated after 8000 text runs.]";
				if (text.length > MAX_PAGE_CHARS) text = `${text.slice(0, MAX_PAGE_CHARS)}\n[Page text truncated.]`;
				pages.push({ number: pageNumber, text });
			} catch (error) {
				if (options.signal?.aborted || (error instanceof Error && error.message === "Operation aborted")) {
					throw new Error("Operation aborted");
				}
				pages.push({ number: pageNumber, text: "[This page could not be read.]" });
			} finally {
				page.cleanup();
			}
		}

		return {
			fileName: basename(fileName).replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 180) || "document.pdf",
			pageCount: pdf.numPages,
			selected,
			capped,
			title,
			pages,
		};
	} catch (error) {
		throw pdfFailure(error);
	} finally {
		await pdf?.cleanup().catch(() => undefined);
	}
}
