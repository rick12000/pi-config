import { homedir } from "node:os";
import { isAbsolute, join, resolve, win32 } from "node:path";
import { fileURLToPath } from "node:url";

const UNICODE_SPACES = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;

function fromWindowsShell(filePath: string): string {
	if (process.platform !== "win32") return filePath;
	if (!filePath.startsWith("/") || filePath.startsWith("//") || filePath.includes("\\")) return filePath;
	const match = /^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/(.*))?$/i.exec(filePath);
	if (!match) return filePath;
	const suffix = match[2]?.replaceAll("/", "\\");
	return `${match[1].toUpperCase()}:\\${suffix ?? ""}`;
}

/**
 * Resolve a tool path the way the built-in read tool does:
 * trim, drop a leading @, expand ~, and resolve against the session cwd.
 */
export function resolveUserPath(input: string, cwd: string): string {
	let filePath = input.trim().replace(UNICODE_SPACES, " ");
	if (filePath.startsWith("@")) filePath = filePath.slice(1).trim();
	if (filePath === "") throw new Error("Path is empty.");
	filePath = fromWindowsShell(filePath);
	if (filePath === "~") filePath = homedir();
	else if (filePath.startsWith("~/") || filePath.startsWith("~\\")) filePath = join(homedir(), filePath.slice(2));
	if (/^file:\/\//i.test(filePath)) filePath = fileURLToPath(filePath);
	if (process.platform === "win32" && filePath.startsWith("\\\\?\\")) {
		filePath = win32.normalize(filePath);
	}
	return isAbsolute(filePath) ? resolve(filePath) : resolve(cwd, filePath);
}
