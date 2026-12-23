import { readFileSync } from "node:fs";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { EMPTY_VIEW } from "@graview/layout";
import { declaredViews } from "@graview/primitives";
import { GraviewProvider } from "@graview/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SPEC_VIEW_CSS } from "../../src/spec-css.js";
import { compileBlocks, SpecPlace, saysCount, type SpecBlock } from "../../src/spec-views.js";

/**
 * A GROUP HEADING SAYS ITS COUNT ONCE, AND QUIETLY. The decisions recipe's
 * headline says "Nine decisions in force, and two waiting for a ruling",
 * and the list under it headed its groups "In force 9" and "Waiting for a
 * ruling 2": the same numbers twice on one screen. A count the headline or
 * its line already says is left off its group's heading; one it does not
 * say stays, in the muted ink and figures of one width, never as loud as
 * the label.
 */
const recipe = new URL("../../../../docs/site/recipes/decisions/", import.meta.url);
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };

function home(blocks: readonly unknown[]): string {
  const document = JSON.parse(readFileSync(new URL("app.json", recipe), "utf8"));
  const seed = JSON.parse(readFileSync(new URL("seed.json", recipe), "utf8"));
  const compiled = compileDocument(document, { today: () => "2026-10-02" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
  const app = compiled.app as GraviewApp<AnySchema>;
  const snapshot = { nodes: seed.nodes, edges: (seed.edges ?? []).map((edge: { id?: string }, i: number) => ({ id: edge.id ?? `e${i}`, ...edge })) };
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: snapshot as never });
  return renderToStaticMarkup(
    <GraviewProvider store={store} views={declaredViews(app)} initialView={EMPTY_VIEW} principal={owner}>
      <SpecPlace blocks={compileBlocks(blocks as never) as readonly SpecBlock[]} slot="home" />
    </GraviewProvider>,
  );
}

const headings = (html: string) => [...html.matchAll(/class="graview-spec-list-heading"[^>]*>([\s\S]*?)<\/h\d>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());

describe("a group heading's count", () => {
  const document = JSON.parse(readFileSync(new URL("app.json", recipe), "utf8"));
  const blocks = document.views.home as unknown[];

  it("is left off where the headline already says it, and kept where it does not", () => {
    const html = home(blocks);
    expect(html).toContain("in force, and two waiting");
    const said = headings(html);
    expect(said).toContain("Waiting for a ruling");
    expect(said).toContain("In force");
    expect(said.some((heading) => /^Replaced \d+$/.test(heading))).toBe(true);
  });

  it("is said by every heading when nothing above says a number", () => {
    const said = headings(home(blocks.slice(2)));
    expect(said.every((heading) => /\d+$/.test(heading))).toBe(true);
  });

  it("is quiet where it is said: the muted ink, the body's weight, figures of one width", () => {
    expect(SPEC_VIEW_CSS).toContain(".graview-spec-list-count{color:var(--graview-ink-muted);font-weight:var(--graview-weight-body,400);font-variant-numeric:tabular-nums}");
  });

  it("knows a count said in figures or in words, and not inside another number", () => {
    expect(saysCount("nine decisions in force", 9)).toBe(true);
    expect(saysCount("twenty-six of thirty-five packages", 26)).toBe(true);
    expect(saysCount("twenty-six of thirty-five packages", 5)).toBe(false);
    expect(saysCount("26 of 35 packages", 26)).toBe(true);
    expect(saysCount("126 packages", 26)).toBe(false);
    expect(saysCount("", 3)).toBe(false);
  });
});
