import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { extractPdf, isPdfFile, parsePageSpec, readPdfBytes } from "./extract.ts";
import { itemsToText, type Glyph } from "./layout.ts";
import { resolveUserPath } from "./paths.ts";

function glyph(partial: Partial<Glyph> & Pick<Glyph, "str" | "x" | "y">): Glyph {
	return {
		width: 40,
		height: 12,
		fontSize: 12,
		hasEOL: true,
		dir: "ltr",
		...partial,
	};
}

function buildPdf(streams: string[], title = "Sample Title"): Buffer {
	const chunks: Buffer[] = [];
	let length = 0;
	const offsets: number[] = [];
	const push = (value: string) => {
		const bytes = Buffer.from(value, "latin1");
		chunks.push(bytes);
		length += bytes.length;
	};
	push("%PDF-1.4\n");
	const ids = streams.map((_, index) => ({ page: 5 + index * 2, content: 6 + index * 2 }));
	const write = (id: number, body: string) => {
		offsets[id] = length;
		push(`${id} 0 obj\n${body}\nendobj\n`);
	};
	const kids = ids.map((item) => `${item.page} 0 R`).join(" ");
	write(1, "<< /Type /Catalog /Pages 2 0 R >>");
	write(2, `<< /Type /Pages /Count ${streams.length} /Kids [${kids}] >>`);
	write(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
	write(4, `<< /Title (${title}) >>`);
	for (let i = 0; i < streams.length; i++) {
		const stream = streams[i];
		const size = Buffer.byteLength(stream, "latin1");
		write(ids[i].content, `<< /Length ${size} >>\nstream\n${stream}\nendstream`);
		write(
			ids[i].page,
			`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${ids[i].content} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
		);
	}
	const xref = length;
	const maxId = ids.at(-1)?.content ?? 4;
	let table = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
	for (let id = 1; id <= maxId; id++) {
		table += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
	}
	push(table);
	push(`trailer\n<< /Size ${maxId + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
	return Buffer.concat(chunks);
}

const HELLO = "BT\n/F1 12 Tf\n72 720 Td\n(Hello PDF) Tj\nET\n";
const SECOND = "BT\n/F1 12 Tf\n72 720 Td\n(Second page) Tj\nET\n";
const IMAGE = `BT
/F1 12 Tf
72 720 Td
(VISIBLE_TEXT) Tj
ET
BI
/W 1
/H 1
/CS /G
/BPC 8
ID
HIDDEN_IMAGE_PAYLOAD
EI
`;

function rowMajorColumns(): string {
	let stream = "BT\n/F1 12 Tf\n72 700 Td\n";
	for (let i = 1; i <= 4; i++) {
		if (i > 1) stream += "-300 -16 Td\n";
		stream += `(Left ${i}) Tj\n300 0 Td\n(Right ${i}) Tj\n`;
	}
	return `${stream}ET\n`;
}

test("keeps single-column lines and strips bidi overrides", () => {
	const text = itemsToText([
		glyph({ str: "Alpha\u202E", x: 72, y: 700 }),
		glyph({ str: "Beta", x: 72, y: 684 }),
	]);
	assert.equal(text, "Alpha\nBeta");
});

test("reads a row-major two-column page down the left column first", () => {
	const items: Glyph[] = [];
	for (let i = 0; i < 4; i++) {
		const y = 700 - i * 16;
		items.push(glyph({ str: `Left ${i + 1}`, x: 72, y, width: 50 }));
		items.push(glyph({ str: " ", x: 122, y, width: 230, height: 0, hasEOL: false }));
		items.push(glyph({ str: `Right ${i + 1}`, x: 360, y, width: 60 }));
	}
	const text = itemsToText(items);
	assert.ok(text.indexOf("Left 1") < text.indexOf("Left 4"));
	assert.ok(text.indexOf("Left 4") < text.indexOf("Right 1"));
	assert.equal(text.includes("Left 1Right"), false);
});

test("leaves a column-major page in stream order", () => {
	const items: Glyph[] = [];
	for (let i = 0; i < 4; i++) items.push(glyph({ str: `Left ${i + 1}`, x: 72, y: 700 - i * 16, width: 50 }));
	for (let i = 0; i < 4; i++) items.push(glyph({ str: `Right ${i + 1}`, x: 360, y: 700 - i * 16, width: 60 }));
	const text = itemsToText(items);
	assert.ok(text.indexOf("Left 4") < text.indexOf("Right 1"));
});

test("parses page lists and rejects a range over the per-call cap", () => {
	assert.deepEqual(parsePageSpec("2, 2, 4-5", 10), [2, 4, 5]);
	assert.deepEqual(parsePageSpec("8-", 10), [8, 9, 10]);
	assert.throws(() => parsePageSpec("1-80", 80), /at most 50 pages/);
	assert.throws(() => parsePageSpec("0", 3), /Pages start at 1/);
});

test("resolves a relative path against the session cwd", () => {
	const resolved = resolveUserPath("notes/a.pdf", "C:\\work");
	assert.equal(resolved, "C:\\work\\notes\\a.pdf");
});

test("extracts text, skips an embedded image, and can select one page", async () => {
	const bytes = new Uint8Array(buildPdf([HELLO, SECOND, IMAGE]));
	const all = await extractPdf(bytes, "report.pdf");
	assert.equal(all.pageCount, 3);
	assert.equal(all.title, "Sample Title");
	assert.match(all.pages[0].text, /Hello PDF/);
	assert.match(all.pages[1].text, /Second page/);
	assert.match(all.pages[2].text, /VISIBLE_TEXT/);
	assert.doesNotMatch(all.pages[2].text, /HIDDEN_IMAGE_PAYLOAD|endobj|%PDF/);

	const second = await extractPdf(bytes, "report.pdf", { pages: "2" });
	assert.deepEqual(second.selected, [2]);
	assert.match(second.pages[0].text, /Second page/);
	assert.doesNotMatch(second.pages.map((page) => page.text).join("\n"), /Hello PDF/);
});

test("extracts a row-major two-column page in column order", async () => {
	const bytes = new Uint8Array(buildPdf([rowMajorColumns()], "Columns"));
	const extracted = await extractPdf(bytes, "columns.pdf");
	const text = extracted.pages[0].text;
	assert.ok(text.indexOf("Left 4") < text.indexOf("Right 1"), text);
});

test("refuses a non-PDF and a file over the size cap", async () => {
	const dir = await mkdtemp(join(tmpdir(), "read-pdf-"));
	try {
		const textFile = join(dir, "notes.txt");
		const pdfFile = join(dir, "hello.pdf");
		await writeFile(textFile, "not a pdf");
		await writeFile(pdfFile, buildPdf([HELLO]));
		assert.equal(await isPdfFile(textFile), false);
		assert.equal(await isPdfFile(pdfFile), true);
		await assert.rejects(readPdfBytes(textFile), /not a PDF/);
		await assert.rejects(readPdfBytes(pdfFile, 20), /over the/);
		const read = await readPdfBytes(pdfFile);
		const extracted = await extractPdf(read, pdfFile);
		assert.match(extracted.pages[0].text, /Hello PDF/);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
