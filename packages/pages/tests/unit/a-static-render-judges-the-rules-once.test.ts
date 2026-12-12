import { bindSchema, createSchema, defineApp, defineNode, Store, z, type Principal } from "@graview/core";
import { renderPlace, renderSite } from "@graview/pages/static";
import { describe, expect, it } from "vitest";

/*
 * A STATIC RENDER JUDGES THE APP'S RULES ONCE, NOT ONCE PER RECORD PAGE
 * (HQ feature:f-static-pages-judge-rules-once).
 *
 * Each record's page in `renderSite` asked the seat's store for every
 * problem and kept those touching its record. A store keeps that answer
 * while nothing it reads has moved, but not where a rule reads the time of
 * day: there every page judged every rule over every record again, so an
 * export of a large app spent most of its time judging (Cloud measured
 * 34 ms a page, 34 s for a thousand pages). A render is one moment: the
 * rules are judged once for it, and each page is handed its record's own
 * problems — the same ones, as the same seat may see them.
 */

const item = defineNode("item", {
  fields: z.object({ label: z.string(), status: z.enum(["open", "done"]) }),
  edges: { pairs: { to: ["item"], description: "the item it is paired with" } },
  plural: "Items",
});
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([item, note]);
const { defineInvariant } = bindSchema(schema);

const RULES = 6;
const keeper: Principal = { kind: "human", id: "user-k", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user-r", roles: ["reader"] };
const policy = { grants: [], sees: [{ roles: ["keeper"], kinds: ["item", "note"] }, { roles: ["reader"], kinds: ["item"] }] };

/** An app of `records` items and a few notes, whose rules count each record they judge — and, when asked, say they read the clock. */
function counted(records: number, options: { readonly clock?: boolean } = {}) {
  const judged = { count: 0 };
  const rules = Array.from({ length: RULES }, (_, at) =>
    defineInvariant(`rule-${at}`, {
      label: `Rule ${at}`,
      scope: { kind: "item" },
      ...(options.clock ? { readsTheClock: true } : {}),
      evaluate({ graph, subject }) {
        judged.count += 1;
        if (at !== 0 || subject.status !== "open") return [];
        // An open item's problem names the item it is paired with too.
        const paired = graph.out(subject.id, "pairs").map((other) => other.id);
        return [{ invariant: "rule-0", subjectId: subject.id, label: "Still open", message: `${subject.label} is still open`, nodeIds: [subject.id, ...paired], repairs: [] }];
      },
    }),
  );
  const unread = defineInvariant("note-unread", {
    label: "Unread note",
    scope: { kind: "note" },
    ...(options.clock ? { readsTheClock: true } : {}),
    evaluate({ subject }) {
      judged.count += 1;
      return [{ invariant: "note-unread", subjectId: subject.id, label: "Unread note", message: `${subject.label} is unread`, nodeIds: [subject.id], repairs: [] }];
    },
  });
  const nodes = [
    ...Array.from({ length: records }, (_, at) => ({ id: `i${at}`, kind: "item", label: `Item ${at}`, status: at % 7 === 0 ? "open" : "done" })),
    { id: "n0", kind: "note", label: "Note zero" },
  ];
  const edges = [{ kind: "pairs", from: "i0", to: "i1" }];
  const invariants = [...rules, unread];
  const store = new Store({ schema, invariants, policy, snapshot: { nodes: nodes as never, edges: edges as never } });
  const app = defineApp({ name: "Items", schema, mutations: [], invariants, policy });
  // Every record's judgment, once: what one render may spend.
  const once = records * RULES + 1;
  return { store, app, judged, once };
}

/** One page of a site's file, by its address. */
const pageIn = (html: string, address: string): string => {
  const start = html.indexOf(`id="page${address}"`);
  expect(start, address).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf("</article>", start));
};

describe("a static render judges the app's rules once, not once per record page", () => {
  for (const clock of [false, true]) {
    it(`judges each rule over each record once for the whole file${clock ? ", where a rule reads the clock" : ""}`, () => {
      for (const records of [100, 400]) {
        const { store, app, judged, once } = counted(records, { clock });
        const site = renderSite(store, app, { viewer: keeper, today: "2026-12-12" });
        expect(site.pages.length).toBeGreaterThan(records);
        // Not pages × records × rules: the judgments grow with the records alone.
        expect(judged.count).toBe(once);
      }
    });
  }

  it("judges once for one page after another, as one seat under a sight, while nothing changes", () => {
    const { store, app, judged, once } = counted(100);
    for (const id of ["i0", "i1", "i2", "i3"]) renderPlace(store, app, `/items/${id}`, { viewer: keeper });
    expect(judged.count).toBe(once);
  });

  it("gives each record's page the problems that name it, and no other page", () => {
    const { store, app } = counted(30, { clock: true });
    const { html } = renderSite(store, app, { viewer: keeper, today: "2026-12-12" });
    // Its own problem, and the one it is named in.
    expect(pageIn(html, "/items/i0")).toContain("Item 0 is still open");
    expect(pageIn(html, "/items/i1")).toContain("Item 0 is still open");
    expect(pageIn(html, "/items/i7")).toContain("Item 7 is still open");
    expect(pageIn(html, "/items/i7")).not.toContain("Item 0 is still open");
    expect(pageIn(html, "/items/i2")).not.toContain('class="gv-problems"');
    expect(pageIn(html, "/notes/n0")).toContain("Note zero is unread");
    // Said once on a page, though it names the record twice (as its subject and among its records).
    expect(pageIn(html, "/items/i0").match(/Item 0 is still open/g)).toHaveLength(1);
  });

  it("shows a seat only the problems of what it may see", () => {
    const { store, app } = counted(30, { clock: true });
    const { html, pages } = renderSite(store, app, { viewer: reader, today: "2026-12-12" });
    expect(pages.some((page) => page.address.startsWith("/notes"))).toBe(false);
    expect(html).not.toContain("Note zero is unread");
    expect(pageIn(html, "/items/i0")).toContain("Item 0 is still open");
  });
});
