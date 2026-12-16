import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { compileDocumentWithoutCheck as compileDocument } from "../../src/document/compile.js";
import { serializeCompiled } from "../../src/document/index.js";

/**
 * AN APP STILL STORED IN FORMAT 1 IS BUILT FROM ITS COMPILED APP, WITHOUT
 * THE COMPILER (0.3.0). A host moves its apps to format 2 one at a time,
 * when it chooses (docs/pages-and-lenses-are-one.md), so every app it has
 * not moved is a format-1 document handed beside the app its server
 * compiled of it — which holds that document upgraded. The page must take
 * the two as one document, as the server did, and build the app it was
 * handed; told apart, every unmoved app fetched the whole compiler on
 * every load and compiled itself in the page.
 */
const read = (name: string): Record<string, unknown> => (JSON.parse(readFileSync(new URL(`./fixtures/format-1/${name}`, import.meta.url), "utf8")) as { document: Record<string, unknown> }).document;

describe("a format-1 document handed beside the app compiled of it", () => {
  for (const name of ["todo.json", "rota.json", "seedbed.json", "every-lens.json"]) {
    it(`is built from the compiled app, and the compiler is never fetched (${name})`, async () => {
      vi.resetModules();
      const fetched: string[] = [];
      vi.doMock("../../src/document/compile.js", async (original) => {
        fetched.push("compile");
        return original();
      });
      const document = read(name);
      expect(document["formatVersion"]).toBe(1);
      const compiled = compileDocument(document as never);
      if (!compiled.ok) throw new Error(`${name} compiles`);
      const wire = JSON.parse(JSON.stringify(serializeCompiled(compiled)));
      const { appFromOrCompile } = await import("../../src/compiled.js");
      fetched.length = 0;
      const page = await appFromOrCompile({ compiled: wire, document });
      expect(page.ok).toBe(true);
      expect(fetched).toEqual([]);
      vi.doUnmock("../../src/document/compile.js");
    });
  }

  it("is still compiled in the page when the compiled app was made of another document", async () => {
    vi.resetModules();
    const { appFromOrCompile } = await import("../../src/compiled.js");
    const document = read("todo.json");
    const compiled = compileDocument(document as never);
    if (!compiled.ok) throw new Error("todo compiles");
    const wire = JSON.parse(JSON.stringify(serializeCompiled(compiled)));
    const changed = { ...document, name: `${String(document["name"])} again` };
    const page = await appFromOrCompile({ compiled: wire, document: changed });
    expect(page.ok && page.app.name).toBe(`${String(document["name"])} again`);
  });
});
