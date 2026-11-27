/**
 * Turn PDF.js text runs into reading-order plain text.
 * Images never appear here: the input is text runs only.
 */

export interface Glyph {
	str: string;
	x: number;
	y: number;
	width: number;
	height: number;
	fontSize: number;
	hasEOL: boolean;
	dir: "ltr" | "rtl" | "ttb";
}

const MAX_LINE_CHARS = 2000;

/** Text runs pdf.js already ordered down a column stay in that order. */
function isRowMajor(items: Glyph[]): boolean {
	let jumps = 0;
	let steps = 0;
	for (let i = 1; i < items.length; i++) {
		const prev = items[i - 1];
		const cur = items[i];
		const tol = Math.max(2, Math.min(prev.fontSize, cur.fontSize) * 0.45);
		const sameLine = Math.abs(prev.y - cur.y) <= tol;
		const gap = cur.x - (prev.x + prev.width);
		if (sameLine && gap > Math.max(12, prev.fontSize)) jumps++;
		else steps++;
	}
	return jumps >= 3 && jumps >= steps * 0.5;
}

/**
 * X position of a vertical gap in the middle of the page, when one exists.
 * A gap filled by body text (a table, a single column) returns null.
 */
function findGutter(items: Glyph[]): number | null {
	let minX = Infinity;
	let maxX = -Infinity;
	for (const item of items) {
		minX = Math.min(minX, item.x);
		maxX = Math.max(maxX, item.x + item.width);
	}
	const width = maxX - minX;
	if (!Number.isFinite(width) || width < 180) return null;

	const bin = 10;
	const bins = Math.ceil(width / bin);
	const cover = new Array<number>(bins).fill(0);
	for (const item of items) {
		const start = Math.max(0, Math.floor((item.x - minX) / bin));
		const end = Math.min(bins, Math.ceil((item.x + Math.max(item.width, 1) - minX) / bin));
		for (let i = start; i < end; i++) cover[i] += 1;
	}

	const lo = Math.floor(bins * 0.25);
	const hi = Math.ceil(bins * 0.75);
	let best = -1;
	let bestVal = Infinity;
	for (let i = lo; i < hi; i++) {
		if (cover[i] < bestVal) {
			bestVal = cover[i];
			best = i;
		}
	}
	if (best < 0) return null;

	const sides: number[] = [];
	for (let i = 0; i < bins; i++) {
		if (i < lo || i >= hi) sides.push(cover[i]);
	}
	const populated = sides.filter((value) => value > 0).sort((a, b) => a - b);
	const median = populated.length > 0 ? populated[Math.floor(populated.length / 2)] : 0;
	if (median === 0 || bestVal > median * 0.2) return null;

	return minX + (best + 0.5) * bin;
}

function byReadingOrder(items: Glyph[]): Glyph[] {
	const rtl = items.filter((item) => item.dir === "rtl").length * 2 > items.length;
	return [...items].sort((a, b) => {
		const tol = Math.max(2, Math.min(a.fontSize, b.fontSize) * 0.45);
		if (Math.abs(a.y - b.y) > tol) return b.y - a.y;
		return rtl ? b.x - a.x : a.x - b.x;
	});
}

/**
 * Word and InDesign emitters often write a two-column page left-to-right on
 * each line. LaTeX writes the left column, then the right, which is already
 * the order we want, so that case is left untouched.
 */
function orderPage(items: Glyph[]): Glyph[] {
	if (!isRowMajor(items)) return items;
	const gutter = findGutter(items);
	if (gutter === null) return items;

	let minX = Infinity;
	let maxX = -Infinity;
	for (const item of items) {
		minX = Math.min(minX, item.x);
		maxX = Math.max(maxX, item.x + item.width);
	}
	const pageWidth = maxX - minX;
	const spanning: Glyph[] = [];
	const left: Glyph[] = [];
	const right: Glyph[] = [];
	for (const item of items) {
		if (item.width > pageWidth * 0.6) spanning.push(item);
		else if (item.x + item.width / 2 < gutter) left.push(item);
		else right.push(item);
	}
	if (left.length < 3 || right.length < 3) return items;

	const leftTop = Math.max(...left.map((item) => item.y));
	const rightTop = Math.max(...right.map((item) => item.y));
	const bodyTop = Math.max(leftTop, rightTop);
	const above = spanning.filter((item) => item.y >= bodyTop - 2);
	const below = spanning.filter((item) => item.y < bodyTop - 2);
	return [
		...byReadingOrder(above),
		...byReadingOrder(left),
		...byReadingOrder(right),
		...byReadingOrder(below),
	];
}

function sanitizeInline(value: string): string {
	return value
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
		.replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
		.replace(/\r\n|\r|\n/g, " ");
}

interface Line {
	y: number;
	fontSize: number;
	text: string;
}

function groupLines(items: Glyph[]): Line[] {
	const lines: Line[] = [];
	let current: { y: number; fontSize: number; parts: string[]; endX: number } | null = null;
	let breakBefore = false;

	const flush = () => {
		if (!current) return;
		const text = current.parts.join("").replace(/[^\S\n]+/g, " ").trim();
		if (text) lines.push({ y: current.y, fontSize: current.fontSize, text });
		current = null;
	};

	for (const item of items) {
		if (breakBefore) flush();
		const text = sanitizeInline(item.str);
		const size = item.fontSize > 0 ? item.fontSize : 12;
		if (!text.trim()) {
			if (current) current.endX = Math.max(current.endX, item.x + item.width);
			breakBefore = item.hasEOL;
			continue;
		}
		const tol = Math.max(2, size * 0.45);
		if (!current || Math.abs(current.y - item.y) > tol) {
			flush();
			current = { y: item.y, fontSize: size, parts: [text], endX: item.x + item.width };
		} else {
			const gap = item.x - current.endX;
			const last = current.parts[current.parts.length - 1] ?? "";
			if (gap > Math.max(1.2, size * 0.17) && !last.endsWith(" ") && !text.startsWith(" ")) {
				current.parts.push(" ");
			}
			current.parts.push(text);
			current.endX = item.x + item.width;
			current.fontSize = Math.max(current.fontSize, size);
		}
		breakBefore = item.hasEOL;
	}
	flush();
	return lines;
}

function joinLines(lines: Line[]): string {
	const out: string[] = [];
	let prev: Line | undefined;
	for (const line of lines) {
		if (prev) {
			const gap = prev.y - line.y;
			const paragraph = gap < 0 || gap > prev.fontSize * 1.6;
			if (paragraph) out.push("");
		}
		out.push(line.text);
		prev = line;
	}
	return out.join("\n");
}

function capLineLength(text: string): string {
	return text
		.split("\n")
		.map((line) => {
			if (line.length <= MAX_LINE_CHARS) return line;
			const parts: string[] = [];
			for (let i = 0; i < line.length; i += MAX_LINE_CHARS) parts.push(line.slice(i, i + MAX_LINE_CHARS));
			return parts.join("\n");
		})
		.join("\n");
}

export function itemsToText(items: Glyph[]): string {
	const visible = items.filter((item) => item.str.trim() !== "");
	if (visible.length === 0) return "";
	return capLineLength(joinLines(groupLines(orderPage(visible))));
}
