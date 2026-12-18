import { createSchema, defineNode, Store, z } from "@graview/core";
import { tickDetails, ticksOf } from "@graview/core/history";
import { applySteps, sayStep, type MigrationStep } from "@graview/ship";
import { PagesApp } from "@graview/pages";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { mintedIds, namesOf } from "../scripts/lib/watch.mjs";

/**
 * NO TICK OF THE TIMELINE SAYS A DECLARED ID (the watch's
 * machine-words-shown, held on the words before any page draws them). A
 * sync's tick read "trunk-tenant:baycounty is patched: reactTaxForms; …"
 * for 66 records; its caption and its details are judged here by the
 * watch's own names — the declaration's kinds, keys and acts, and a
 * record's minted id — whether the log was written before this or after.
 * The pages face's lists of what happened (a home's Recently, a record's
 * "What has happened") are judged the same way.
 */
const fields = z.object({ name: z.string(), reactTaxForms: z.number().optional(), reactForms: z.number().optional() });
const display = { labels: { reactTaxForms: "Tax form classes", reactForms: "Form classes not ready" } };
const tenant = defineNode("trunk-tenant", { fields, plural: "tenants", noun: "tenant", display, label: (node) => String(node.name) });
const branch = defineNode("migration-branch", { fields, plural: "migration branches", noun: "migration branch", display, label: (node) => String(node.name) });
const schema = createSchema([tenant, branch]);
const nodes = [
  ...Array.from({ length: 52 }, (_, i) => ({ id: `trunk-tenant:county${i}`, kind: "trunk-tenant", name: `county${i}` })),
  ...Array.from({ length: 14 }, (_, i) => ({ id: `migration-branch:migrate-town${i}`, kind: "migration-branch", name: `migrate/town${i}` })),
];
const steps: MigrationStep[] = nodes.map((node) => ({ what: "patch-node", id: node.id, fields: node.kind === "trunk-tenant" ? { reactTaxForms: 3 } : { reactForms: 2, reactTaxForms: 1 } }));

/** The declared ids a line shows, as the watch would catch them. */
function idsShown(store: Store<never>, line: string): string[] {
  const { ids, kinds } = namesOf(store) as { ids: string[]; kinds: string[] };
  const minted = (mintedIds(kinds) as RegExp).exec(line)?.[1];
  const words = new Set(line.split(/[^\p{L}\p{N}:_-]+/u));
  return [...(minted ? [minted] : []), ...ids.filter((id) => words.has(id))];
}

describe("a tick's caption and details", () => {
  for (const [name, intent] of [
    ["said as it lands now", undefined],
    ["kept in a log written before, every record's id joined", `seed sync: ${steps.map((step) => sayStep(step)).join("; ")}`],
  ] as const) {
    it(`carry no declared id, ${name}`, () => {
      const store = new Store({ schema, snapshot: { nodes, edges: [] } as never });
      applySteps(store, steps, intent ? { intent } : {});
      const tick = ticksOf(store).at(-1)!;
      for (const line of [tick.said, ...tickDetails(store, tick)]) expect(idsShown(store as never, line), line).toEqual([]);
      expect(tick.said.length).toBeLessThanOrEqual(120);
    });
  }

  it("are caught by this check when they do carry one", () => {
    const store = new Store({ schema, snapshot: { nodes, edges: [] } as never });
    const shown = idsShown(store as never, sayStep(steps[0]!));
    expect(shown).toContain("trunk-tenant:county0");
    expect(shown).toContain("reactTaxForms");
  });
});

/** The rows of a section the page drew, as text. */
const rowsOf = (html: string, testId: string): string[] => {
  const section = html.match(new RegExp(`<section[^>]*data-testid="${testId}"[^>]*>[\\s\\S]*?</section>`))?.[0] ?? "";
  return [...section.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((row) => row[1]!.replace(/<[^>]+>/g, "").replace(/&#x27;|&quot;|&amp;/g, " "));
};

describe("the pages face's lists of what happened, over a sync an old log kept", () => {
  const old = `seed sync: ${steps.map((step) => sayStep(step)).join("; ")}`;
  const synced = () => {
    const store = new Store({ schema, snapshot: { nodes, edges: [] } as never });
    applySteps(store, steps, { intent: old });
    return store;
  };
  const principal = { kind: "human" as const };

  it("say it in one line with no declared id on a home's Recently", () => {
    const store = synced();
    const rows = rowsOf(renderToStaticMarkup(createElement(PagesApp, { context: { store: store as never, principal }, initialPath: "/" })), "recently");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatch(/^Changed 52 tenants and 14 migration branches — /);
    expect(idsShown(store as never, rows[0]!)).toEqual([]);
  });

  it("say it in one line with no declared id on a record's history", () => {
    const store = synced();
    const html = renderToStaticMarkup(createElement(PagesApp, { context: { store: store as never, principal }, initialPath: "/trunk-tenant/trunk-tenant:county0" }));
    const rows = rowsOf(html, "record-history");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatch(/^Changed 52 tenants and 14 migration branches/);
    expect(idsShown(store as never, rows[0]!)).toEqual([]);
  });
});
