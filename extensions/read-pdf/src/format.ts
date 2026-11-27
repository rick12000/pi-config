import {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	formatSize,
	truncateHead,
	type TruncationResult,
} from "@earendil-works/pi-coding-agent";
import type { ExtractedPdf } from "./extract.ts";

function pageList(selected: number[]): string {
	if (selected.length === 0) return "none";
	const ranges: string[] = [];
	let start = selected[0];
	let prev = selected[0];
	for (let i = 1; i <= selected.length; i++) {
		const page = selected[i];
		if (page === prev + 1) {
			prev = page;
			continue;
		}
		ranges.push(start === prev ? String(start) : `${start}-${prev}`);
		start = page;
		prev = page;
	}
	return ranges.join(", ");
}

function renderDocument(extracted: ExtractedPdf): string {
	const showing = pageList(extracted.selected);
	const lines = [`PDF ${extracted.fileName}`];
	if (extracted.capped) {
		const last = extracted.selected[extracted.selected.length - 1] ?? 0;
		lines.push(
			`Pages: ${extracted.pageCount}. Showing ${showing} of ${extracted.pageCount}. Continue with pages="${last + 1}-".`,
		);
	} else {
		lines.push(`Pages: ${extracted.pageCount}. Showing ${showing}.`);
	}
	if (extracted.title) lines.push(`Title: ${extracted.title}`);
	lines.push("");
	for (const page of extracted.pages) {
		lines.push(`--- page ${page.number} ---`);
		const body = page.text.trim();
		lines.push(body || "[No extractable text on this page. Embedded images are skipped.]");
		lines.push("");
	}
	return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

export function formatPdfText(
	extracted: ExtractedPdf,
	offset?: number,
	limit?: number,
): { text: string; truncation?: TruncationResult } {
	const body = renderDocument(extracted);
	const lines = body.split("\n");
	const total = lines.length;
	const start = offset ? Math.max(0, Math.floor(offset) - 1) : 0;
	if (start >= lines.length) {
		throw new Error(`Offset ${offset} is beyond the extracted text (${lines.length} lines).`);
	}

	let selected: string;
	let userLimited: number | undefined;
	if (limit !== undefined) {
		const count = Math.max(0, Math.floor(limit));
		const end = Math.min(start + count, lines.length);
		selected = lines.slice(start, end).join("\n");
		userLimited = end - start;
	} else {
		selected = lines.slice(start).join("\n");
	}

	const truncation = truncateHead(selected);
	const startDisplay = start + 1;
	if (truncation.firstLineExceedsLimit) {
		const firstLineSize = formatSize(Buffer.byteLength(lines[start] ?? "", "utf8"));
		return {
			text: `[Line ${startDisplay} is ${firstLineSize}, over the ${formatSize(DEFAULT_MAX_BYTES)} limit. Call read_pdf again with a narrower pages range.]`,
			truncation,
		};
	}

	let text = truncation.content;
	if (truncation.truncated) {
		const endDisplay = startDisplay + truncation.outputLines - 1;
		const next = endDisplay + 1;
		const why = truncation.truncatedBy === "lines" ? `${DEFAULT_MAX_LINES} line limit` : `${formatSize(DEFAULT_MAX_BYTES)} limit`;
		text += `\n\n[Showing lines ${startDisplay}-${endDisplay} of ${total} (${why}). Use offset=${next} to continue.]`;
	} else if (userLimited !== undefined && start + userLimited < lines.length) {
		const remaining = lines.length - (start + userLimited);
		const next = start + userLimited + 1;
		text += `\n\n[${remaining} more lines. Use offset=${next} to continue.]`;
	}
	return { text, truncation: truncation.truncated ? truncation : undefined };
}
