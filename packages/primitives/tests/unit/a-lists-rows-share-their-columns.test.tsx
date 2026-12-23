import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { compileBlocks, declaredViews, SpecPlace } from "@graview/primitives";
import { GraviewProvider, type ViewComponent } from "@graview/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { rowColumnsOf, rowTracks } from "../../src/spec-views.js";

/**
 * A LIST'S ROWS SHARE THEIR COLUMNS (feature:f-designed-apps-next-pass).
 *
 * On a home written as blocks a row was a flex line, so its second fact
 * started wherever that row's share put it — "README.md" at one x and
 * "docs/guides/…md" at another, a date floating mid-page. Each top-level
 * block of a row is now a cell, every row of the list one kind's, and the
 * list says the grid the cells share (`--graview-row-columns`): the name
 * takes the room left, a figure stands at its column's end, a condition
 * that does not hold leaves its cell empty so what follows keeps its x.
 *
 * And two things a row needed and could not say: a fact set in the brand's
 * mono face (`"mono": true` on a text or a field), and a field said without
 * its name — on a row the column says what it is, so "Date  Mar 3, 2025"
 * is "Mar 3, 2025", unless the block writes its own `label`.
 */
const document = {
  format: "graview-document",
  formatVersion: 1,
  name: "Docs",
  kinds: {
    doc: {
      noun: "doc",
      plural: "docs",
      fields: { title: { type: "string", required: true }, path: { type: "string" }, reviewed: { type: "date" }, decided: { type: "date" } },
    },
  },
  views: {
    home: [{ headline: "Docs" }, { list: "all('doc')", as: "row", sort: "title" }],
    doc: {
      row: [
        { title: "{title}" },
        { text: "{path}", lines: 1, mono: true },
        { when: "present(reviewed)", show: [{ field: "reviewed", label: "Reviewed" }] },
        { field: "decided" },
      ],
    },
  },
};
const anyone: Principal = { kind: "human", id: "u:anyone", roles: [] };

const drawn = (doc: typeof document | Record<string, unknown> = document, nodes?: readonly Record<string, unknown>[]) => {
  const compiled = compileDocument(doc, { today: () => "2026-12-22" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = new Store<AnySchema>({
    schema: app.schema,
    snapshot: {
      nodes: nodes ?? [
        { id: "doc:readme", kind: "doc", title: "Larkspur", path: "README.md", decided: "2025-03-03" },
        { id: "doc:arch", kind: "doc", title: "Architecture", path: "docs/architecture.md", reviewed: "2025-05-15", decided: "2024-01-17" },
      ],
      edges: [],
    } as never,
  });
  const views = declaredViews(app);
  return renderToStaticMarkup(
    <GraviewProvider store={store} views={views as never} initialView={EMPTY_VIEW} principal={anyone}>
      <SpecPlace blocks={compileBlocks(document.views.home)} slot="home" />
    </GraviewProvider>,
  );
};

describe("a list's rows", () => {
  it("say the columns they share: the name the room left where a path and figures follow it, a trailing figure on the edge", () => {
    const html = drawn();
    // Four columns stand on the grid from 42rem: the name never under 12rem (or 40%), a path up to half the row, a figure never over 10rem.
    expect(html).toMatch(/class="graview-spec-listing" data-graview-columns="42" style="--graview-row-columns:minmax\(min\(12rem,40%\),1.5fr\) fit-content\(min\(50%,26rem\)\) fit-content\(min\(30%,10rem\)\) fit-content\(min\(30%,10rem\)\)"/);
    expect(html).toContain('class="graview-spec-listing-room"');
  });

  it("size the name to its words where words follow it, and give it the room where only figures do (feature:f-derived-home-gallery-unframed)", () => {
    expect(rowTracks([{ sort: "name" }, { sort: "words", fill: true }])).toBe("fit-content(45%) minmax(0,1fr)");
    expect(rowTracks([{ sort: "name" }, { sort: "figure", end: true }])).toBe("minmax(min(12rem,40%),1.5fr) fit-content(min(30%,10rem))");
    expect(rowTracks([{ sort: "name" }, { sort: "mark" }, { sort: "figure", end: true }])).toBe("minmax(min(12rem,40%),1.5fr) fit-content(min(30%,10rem)) fit-content(min(30%,10rem))");
    // Words in the middle (an assignee most rows leave empty) take no room from the name; a version after the name stands at the edge.
    expect(rowTracks([{ sort: "name" }, { sort: "mono" }, { sort: "words" }, { sort: "mark" }])).toBe("minmax(min(12rem,40%),1.5fr) fit-content(min(50%,26rem)) fit-content(min(40%,14rem)) fit-content(min(30%,10rem))");
    expect(rowTracks([{ sort: "name" }, { sort: "mono" }])).toBe("minmax(min(12rem,40%),1.5fr) fit-content(min(50%,26rem))");
  });

  it("draw each block in a cell of its own, an unmet condition as an empty cell, so every row has as many", () => {
    const html = drawn();
    const rows = [...html.matchAll(/<div class="graview-spec graview-spec-row"[^>]*>(.*?)<\/div><\/div><\/(?:li|a)/g)].map((m) => [...m[1]!.matchAll(/<div class="graview-spec-cell" data-graview-cell="(\w+)"( data-graview-cell-end="")?>(.*?)<\/div>(?=<div class="graview-spec-cell"|$)/g)]);
    expect(rows).toHaveLength(2);
    for (const cells of rows) expect(cells.map((cell) => cell[1])).toEqual(["name", "mono", "figure", "figure"]);
    // Larkspur has no review: its third cell is there, and empty.
    const larkspur = rows.find((cells) => cells[0]![3]!.includes("Larkspur"))!;
    expect(larkspur[2]![3]).toBe("");
    expect(larkspur[3]![2]).toBe(' data-graview-cell-end=""');
  });

  it("lead with every record's name where any record's blocks leave it out, whatever the first one says", () => {
    const pathOnly = { ...document, views: { home: document.views.home, doc: { row: [{ text: "{path}", lines: 1, mono: true }] } } };
    const html = drawn(pathOnly, [
      { id: "doc:a", kind: "doc", title: "README", path: "README.md" },
      { id: "doc:b", kind: "doc", title: "How it fits together", path: "docs/architecture.md" },
    ]);
    expect(html.match(/data-graview-row-name=""/g)).toHaveLength(2);
    expect(html).toContain(">How it fits together</strong>");
  });

  it("set a text said mono in the mono face", () => {
    expect(drawn()).toMatch(/<p class="graview-spec-text" data-graview-mono=""[^>]*>docs\/<wbr\/>architecture\.<wbr\/>md<\/p>/);
  });

  it("never cut a mono text, whatever its lines say: an identifier differs where a clamp would cut it", () => {
    const html = drawn();
    expect(html).toMatch(/<p class="graview-spec-text" data-graview-mono="" data-graview-lines="all"/);
  });

  it("stand a mono column every row fills with figures (a version) at its column's end, and leave a path where words start", () => {
    const versions = {
      ...document,
      kinds: { doc: { ...document.kinds.doc, fields: { ...document.kinds.doc.fields, pinned: { type: "string" } } } },
      views: { home: document.views.home, doc: { row: [{ title: "{title}" }, { text: "{pinned}", mono: true }, { text: "{path}", mono: true }] } },
    };
    const html = drawn(versions, [
      { id: "doc:a", kind: "doc", title: "react", pinned: "18.2.0", path: "packages/web" },
      { id: "doc:b", kind: "doc", title: "zod", pinned: "3.22.4-beta.1", path: "packages/api" },
    ]);
    const cells = [...html.matchAll(/<div class="graview-spec-cell" data-graview-cell="(\w+)"( data-graview-cell-end="")?>/g)].slice(0, 3);
    expect(cells.map((cell) => [cell[1], cell[2] !== undefined])).toEqual([["name", false], ["mono", true], ["mono", false]]);
  });

  it("draw a field without its name in the list's columns, its name still said to a screen reader, and the label its block wrote drawn", () => {
    const html = drawn();
    expect(html).toMatch(/data-graview-field="decided"><span class="graview-spec-label graview-spec-said">Decided<\/span><span class="graview-spec-value">Mar 3, 2025<\/span>/);
    expect(html).toMatch(/data-graview-field="reviewed"><span class="graview-spec-label">Reviewed<\/span>/);
  });

  it("keep a field's name drawn on a row drawn alone, as a kind's list page and the scene draw one", () => {
    const compiled = compileDocument(document, { today: () => "2026-12-22" });
    if (!compiled.ok) throw new Error("did not compile");
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, snapshot: { nodes: [{ id: "doc:a", kind: "doc", title: "A", decided: "2025-03-03" }], edges: [] } as never });
    const views = declaredViews(app);
    const Row = views.lookup("doc" as never, { cardinality: "one", fidelity: "glyph" }) as ViewComponent<AnySchema>;
    const html = renderToStaticMarkup(
      <GraviewProvider store={store} views={views} initialView={EMPTY_VIEW} principal={anyone}>
        <Row node={store.graph.getNode("doc:a") as never} cardinality="one" fidelity="glyph" mode="scene" selected={false} />
      </GraviewProvider>,
    );
    expect(html).toMatch(/data-graview-field="decided"><span class="graview-spec-label">Decided<\/span>/);
  });

  it("keep a field's name on a card, where it is read alone", () => {
    const compiled = compileDocument({ ...document, views: { doc: { card: [{ title: "{title}" }, { field: "decided" }] } } }, { today: () => "2026-12-22" });
    if (!compiled.ok) throw new Error("did not compile");
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, snapshot: { nodes: [{ id: "doc:a", kind: "doc", title: "A", decided: "2025-03-03" }], edges: [] } as never });
    const views = declaredViews(app);
    const Card = views.lookup("doc" as never, { cardinality: "one", fidelity: "summary" }) as ViewComponent<AnySchema>;
    const html = renderToStaticMarkup(
      <GraviewProvider store={store} views={views} initialView={EMPTY_VIEW} principal={anyone}>
        <Card node={store.graph.getNode("doc:a") as never} cardinality="one" fidelity="summary" mode="scene" selected={false} />
      </GraviewProvider>,
    );
    expect(html).toMatch(/<span class="graview-spec-label">Decided<\/span>/);
  });
});

describe("the columns of a row", () => {
  it("are none for a row taller than a line", () => {
    expect(rowColumnsOf(compileBlocks([{ title: "{name}" }, { list: "all('doc')" }]), false)).toBeNull();
  });

  it("lead with the name where no block names the record, and give the room left to words where nothing names it", () => {
    expect(rowColumnsOf(compileBlocks([{ text: "{path}", mono: true }, { field: "decided" }]), true)?.map((column) => column.sort)).toEqual(["name", "mono", "figure"]);
    expect(rowColumnsOf(compileBlocks([{ badge: "{status}" }, { text: "{summary}" }]), false)?.map((column) => column.sort)).toEqual(["mark", "name"]);
    // Never a badge: with no words, the first column that is not a mark.
    expect(rowColumnsOf(compileBlocks([{ badge: "{status}" }, { text: "{path}", mono: true }]), false)?.map((column) => column.sort)).toEqual(["mark", "name"]);
  });

  it("stand a date or a number on the edge, and say a field of words as words", () => {
    const typeOf = (field: string) => ({ owner: "string", due: "date", size: "number" })[field];
    expect(rowColumnsOf(compileBlocks([{ title: "{name}" }, { field: "owner" }, { field: "size" }, { field: "due" }]), false, typeOf)).toEqual([{ sort: "name" }, { sort: "words" }, { sort: "figure", end: true }, { sort: "figure", end: true }]);
  });

  it("never make a cell some rows leave empty the name", () => {
    expect(rowColumnsOf(compileBlocks([{ when: "present(x)", show: [{ title: "{x}" }] }, { text: "{summary}" }]), true)?.map((column) => column.sort)).toEqual(["name", "words", "words"]);
  });

  it("let trailing words share the room with the name", () => {
    expect(rowColumnsOf(compileBlocks([{ title: "{path}" }, { text: "{summary}" }]), false)).toEqual([{ sort: "name" }, { sort: "words", fill: true }]);
  });
});
