import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { compileDocumentWithoutCheck, MAX_VIEW_BLOCKS, MAX_VIEW_BLOCKS_IN_ALL, MAX_VIEW_DEPTH, readDocument, type GraviewDocument } from "../../src/document/index.js";

/**
 * A PAGE REFUSES A VIEW IT CANNOT DRAW IN TIME, AND LEAVES THE REST OF THE
 * VIEW CHECK TO THE CHECKER (Graview HQ feature:f-view-checks-off-the-page).
 * Every block of a view is worked out on every draw, so the page's own
 * compile (`compileDocumentWithoutCheck`) still holds a view to its depth
 * and its size, wherever the blocks are, a malformed block's among them.
 * What only tells an author what to fix — a tone outside the kit, a field
 * a kind lacks — is the checked compile's, which a page does not carry.
 */
const form = JSON.parse(readFileSync(new URL("fixtures/exit-interview.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const codes = (compiled: { readonly findings: readonly { readonly code: string }[] }) => compiled.findings.map((one) => one.code);
const withViews = (views: object): GraviewDocument => ({ ...form, views: views as never });

const title = { title: "{title}" };
const many = (n: number): object[] => Array.from({ length: n }, () => ({ ...title }));
const nested = (depth: number): object => (depth === 0 ? title : { group: [nested(depth - 1)] });

/** Each a view no page draws, with the path the page's compile refuses it at. */
const pastTheLimits: readonly [string, GraviewDocument, string, string][] = [
  ["more blocks at its top than a view holds", withViews({ interview: { card: many(MAX_VIEW_BLOCKS + 1) } }), "view-size", "views.interview.card"],
  ["more blocks in all than a view holds", withViews({ interview: { page: Array.from({ length: 11 }, () => ({ group: many(11) })) } }), "view-size", "views.interview.page"],
  ["blocks nested past the depth", withViews({ interview: { row: [nested(MAX_VIEW_DEPTH)] } }), "view-depth", "views.interview.row.0.group.0.group.0.group.0.group"],
  ["a home past its size", withViews({ home: many(MAX_VIEW_BLOCKS + 1).map(() => ({ headline: "Interviews" })) }), "view-size", "views.home"],
  // A block the checker calls malformed (a text and a group at once) is never a way past the count.
  ["blocks inside a malformed block", withViews({ interview: { page: [{ text: "{title}", group: many(MAX_VIEW_BLOCKS_IN_ALL) }] } }), "view-size", "views.interview.page"],
  ["a template longer than a block's words may be", withViews({ interview: { card: [{ text: `{title} ${"and {title} ".repeat(30)}` }] } }), "view-template", "views.interview.card.0.text"],
  ["a worked-out figure's label longer than a block's words may be", withViews({ home: [{ figure: "count(all('interview'))", label: "{count(all('answer'))} ".repeat(20) }] }), "view-template", "views.home.0.label"],
  ["a template inside a malformed block", withViews({ interview: { card: [{ title: "{title}", badge: "{title} ".repeat(40) }] } }), "view-template", "views.interview.card.0.badge"],
  ["blocks nested inside conditions past the depth", withViews({ interview: { card: [{ when: "submitted", show: [{ when: "submitted", show: [{ when: "submitted", show: [{ when: "submitted", show: [title] }] }] }] }] } }), "view-depth", "views.interview.card.0.show.0.show.0.show.0.show"],
];

describe("a view past the limits a drawing holds to", () => {
  it.each(pastTheLimits)("is refused by the page's own compile: %s", (_, document, code, path) => {
    const page = compileDocumentWithoutCheck(document);
    expect(page.ok).toBe(false);
    expect(page.findings.filter((one) => one.code === code).map((one) => one.path)).toContain(path);
  });

  it.each(pastTheLimits)("is refused by the checked compile, and said once: %s", (_, document, code, path) => {
    const checked = compileDocument(document);
    expect(checked.ok).toBe(false);
    expect(checked.findings.filter((one) => one.code === code && one.path === path)).toHaveLength(1);
    expect(readDocument(document).findings.filter((one) => one.code === code && one.path === path)).toHaveLength(1);
  });

  it("is said in the checker's words on the page too", () => {
    const page = compileDocumentWithoutCheck(withViews({ interview: { card: many(MAX_VIEW_BLOCKS + 1) } }));
    expect(page.findings.find((one) => one.code === "view-size")?.message).toBe(`this card has ${MAX_VIEW_BLOCKS + 1} blocks at its top; a view has at most ${MAX_VIEW_BLOCKS} there, a group or a condition counting as one`);
  });

  it("is a warning on a view drawn from blocks, as the checker has always said it, so the document compiles", () => {
    const document = withViews({ items: [{ id: "glance", title: "Glance", draws: "blocks", options: { blocks: many(MAX_VIEW_BLOCKS + 1) } }] });
    const page = compileDocumentWithoutCheck(document);
    const size = page.findings.find((one) => one.code === "view-size");
    expect(size?.severity).toBe("warning");
    expect(size?.path).toBe("views.items.0.options.blocks");
  });
});

describe("a view within the limits", () => {
  it("compiles on a page with the checker's other words left out, which the checked compile still says", () => {
    const document = withViews({ interview: { card: [{ badge: "{title}", tone: "green" }, { field: "titel" }] } });
    const page = compileDocumentWithoutCheck(document);
    expect(page.ok).toBe(true);
    expect(codes(page)).not.toContain("view-tone");
    expect(codes(page)).not.toContain("view-field");
    const checked = compileDocument(document);
    expect(checked.ok).toBe(false);
    expect(codes(checked)).toEqual(expect.arrayContaining(["view-tone", "view-field"]));
  });

  it("at exactly the limits, compiles on the page", () => {
    expect(compileDocumentWithoutCheck(withViews({ interview: { card: many(MAX_VIEW_BLOCKS), row: [nested(MAX_VIEW_DEPTH - 1)] } })).ok).toBe(true);
  });
});
