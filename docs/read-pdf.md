---
title: PDF reader
tags:
  - pi
  - extensions
---

# PDF reader

`extensions/read-pdf` is a local extension. Pi discovers it from `~/.pi/agent/extensions/` and does not install, update, or replace it. `read_pdf` returns the text layer of a local PDF. Embedded images are skipped, and a page with no text is reported empty. It does not OCR.

## How a read works

The tool takes a path, an optional line `offset` and `limit` (the same 2000-line / 50KB window as `read`), and an optional `pages` spec such as `1-5`, `3,7`, or `8-`. With no spec it reads the first 50 pages and says how to continue. A file over 32MB is refused. A password-protected PDF is refused. Calls run one at a time, because they share one PDF.js worker.

`read` stays the tool for ordinary files. When `read_pdf` is active and the first 1024 bytes of a file contain `%PDF-`, that `read` call is blocked and the model is told to call `read_pdf` with the same path. A text file named `.pdf` still uses `read`. If the check throws, `read` continues: Pi treats a thrown `tool_call` hook as a failed tool, so this hook catches its own errors.

The extension touches no process globals. An earlier version wrapped `globalThis.fetch` to block remote requests during extraction. That wrapper stayed installed in the Pi process, and the model client's next request failed with `Connection error.` right after any `read_pdf` call. It is removed. The tool only passes bytes it read from a local file to PDF.js, so there is nothing to fetch. Do not patch `fetch`, `process`, or other globals in an extension: they are shared with Pi's provider clients.

Scout loads the extension from `settings.json`, because a foreground child does not auto-load `extensions/`. The path is `extensions/read-pdf/src/index.ts`, the same file `package.json` lists under `pi.extensions`. If that entry moves, update both the manifest and `subagents.defaultSubagentOnlyExtensions`. See [[subagents]].

## Layout

This follows the dependency layout in the [Pi extensions docs](https://docs.pi.dev/latest/extensions): `package.json` with `pi.extensions` pointing at `./src/index.ts`, `package-lock.json`, `node_modules/`, and the sources under `src/`. Pi loads the TypeScript through jiti and maps `@earendil-works/pi-coding-agent` and `typebox` onto its own copies. Those two are `peerDependencies` with `"*"`. They are not `dependencies`. A copy under `dependencies` would bypass that mapping and load a second set of Pi classes.

`.npmrc` sets `ignore-scripts=true` and omits optional and peer packages. `npm install` in this directory therefore installs `unpdf` and `pdfjs-dist` only. pdf.js lists `@napi-rs/canvas` as an optional dependency; omitting it keeps image decoding out of the tree. Deleting `.npmrc` and reinstalling would vendor canvas and a second copy of Pi into `node_modules/`.

`node_modules/` is gitignored. After a fresh clone, run `npm install` in `extensions/read-pdf`. The lockfile is tracked. npm also records the omitted peer graph there, so a lock diff can be large while `node_modules` still contains only the two runtime packages.

The package is `private` and has no `pi-package` keyword. It is not an entry in `settings.json` `packages`.

## Update commands

`pi update` updates the Pi CLI and leaves packages and this directory alone. `pi update --extensions`, `pi update npm:<name>`, and the package half of `pi update --all` reinstall the sources listed in `packages` under `~/.pi/agent/npm/` and `~/.pi/agent/git/`. A local path in that list is loaded from disk and is not copied. None of those commands read or write `extensions/`. See [[packages]].

Do not `pi install` this directory, and do not add it to `packages` or to the `extensions` settings array. Discovery already loads `src/index.ts`. A second settings path to that same file is skipped during discovery, and a package entry would only place this folder on the package list.

## When to change it

There is no scheduled rebuild.

After `pi update` or `pi update --all`, restart Pi. Read one text file and one PDF. Text still goes through `read`. The PDF comes back from `read_pdf` with page markers and without embedded image data. A CLI change to tool registration, `tool_call` blocking, or the `truncateHead` export shows up in those two checks. After a source edit, `/reload` is enough.

Bump `unpdf` and `pdfjs-dist` together, when a PDF fails to extract or a security release applies to either package. `unpdf` stays pinned to the pdf.js version it was built against. The current pins are `unpdf` 2.2.3 and `pdfjs-dist` 6.5.438. Change both versions in `package.json`, run `npm install` in `extensions/read-pdf` so `.npmrc` still applies, run the tests below, and restart Pi.

From `extensions/read-pdf`:

```bash
node --test --experimental-strip-types src/extract.test.ts
```

The tests cover extraction, page selection, and column layout. They do not start Pi.

Related: [[packages]] · [[subagents]] · [Pi extensions](https://docs.pi.dev/latest/extensions) · [Pi packages](https://docs.pi.dev/latest/packages)
