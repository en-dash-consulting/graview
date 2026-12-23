import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";

/**
 * A TEXT SAID MONO IS MONO ON THE STATIC PAGE TOO (feature:f-designed-apps-next-pass).
 * `"mono": true` set a path or a version in the brand's mono face on the
 * live page, and `@graview/pages/static` drew it in the text face: the
 * place's description dropped it. It carries it (`DescribedPart.mono`).
 */
const { renderPlace } = await import("@graview/pages/static");
const anyone: Principal = { kind: "human", id: "u:anyone", roles: [] };

describe("a static page", () => {
  it("sets a text and a field said mono in the brand's mono face", () => {
    const compiled = compileDocument({
      format: "graview-document",
      formatVersion: 2,
      name: "Docs",
      kinds: { doc: { noun: "doc", plural: "docs", fields: { title: { type: "string", required: true }, path: { type: "string" } } } },
      views: {
        home: [{ headline: "Docs" }, { text: "docs/architecture.md", mono: true }],
        doc: { page: [{ title: "{title}" }, { field: "path", mono: true }] },
      },
    });
    if (!compiled.ok) throw new Error("did not compile");
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, snapshot: { nodes: [{ id: "doc:a", kind: "doc", title: "Architecture", path: "docs/architecture.md" }], edges: [] } as never });
    const home = renderPlace(store, app, "home", { viewer: anyone });
    expect(home.html).toContain('<p class="gv-text gv-mono">docs/architecture.md</p>');
    expect(home.css).toMatch(/\.gv-mono \{ font-family: var\(--graview-font-mono\)/);
    const record = renderPlace(store, app, "/docs/doc%3Aa", { viewer: anyone });
    expect(record.html).toContain('<dd class="gv-mono">docs/architecture.md</dd>');
  });
});
