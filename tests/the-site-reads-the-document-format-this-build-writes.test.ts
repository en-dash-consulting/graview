import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import { FORMAT, FORMAT_VERSION } from "../packages/core/src/document/format.js";

/*
 * The site is committed, not built in CI: `docs/site/chapters.js` carries
 * a copy of the compiler, and the pages carry documents. When the format
 * moved to 2 and `chapters.js` was not built again (`pnpm site:build`),
 * every live app on graview.dev failed with "Invalid input: expected 1",
 * and only a browser harness said so.
 */

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const at = (...parts: string[]) => resolve(repoRoot, ...parts);

const walk = (dir: string, keep: (path: string) => boolean): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "dist") return [];
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? walk(path, keep) : keep(path) ? [path] : [];
  });

describe("the site reads the document format this build writes", () => {
  it("every script on the site that carries the compiler was built at this format", () => {
    const scripts = walk(at("docs/site"), (path) => path.endsWith(".js"));
    /* The bundler keeps the two constants side by side: `const p4="graview-document",wE=2`. */
    const declared = new RegExp(`=${JSON.stringify(FORMAT)},[\\w$]+=(\\d+)\\b`, "g");
    const built = scripts.flatMap((path) => [...readFileSync(path, "utf8").matchAll(declared)].map((m) => ({ script: relative(repoRoot, path), version: Number(m[1]) })));
    expect(built.map((b) => b.script)).toContain("docs/site/chapters.js");
    expect(built.filter((b) => b.version !== FORMAT_VERSION), "built again with `pnpm site:build`").toEqual([]);
  });

  it("every document a site page carries is at this format and compiles", () => {
    const pages = walk(at("docs/site"), (path) => path.endsWith(".html"));
    const carried = pages.flatMap((path) =>
      [...readFileSync(path, "utf8").matchAll(/<script type="application\/json" id="([^"]+)">(.*?)<\/script>/gs)]
        .map((m) => ({ page: relative(repoRoot, path), id: m[1], value: JSON.parse(m[2] || "null") as Record<string, unknown> | null }))
        .filter((d) => d.value?.["format"] === FORMAT),
    );
    expect(carried.map((d) => `${d.page}#${d.id}`)).toContain("docs/site/docs/site.html#site-app");
    for (const d of carried) {
      expect(d.value?.["formatVersion"], `${d.page}#${d.id}`).toBe(FORMAT_VERSION);
      const compiled = compileDocument(d.value);
      expect(compiled.ok ? [] : compiled.findings.map((f) => f.message), `${d.page}#${d.id}`).toEqual([]);
    }
  });

  it("every document under apps/ compiles with this build's compiler", () => {
    const documents = walk(at("apps"), (path) => path.endsWith(".json"))
      .map((path) => ({ path: relative(repoRoot, path), value: JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown> }))
      .filter((d) => d.value?.["format"] === FORMAT);
    expect(documents.map((d) => d.path)).toContain("apps/site/app.json");
    for (const d of documents) {
      const compiled = compileDocument(d.value);
      expect(compiled.ok ? [] : compiled.findings.map((f) => f.message), d.path).toEqual([]);
    }
  });
});
