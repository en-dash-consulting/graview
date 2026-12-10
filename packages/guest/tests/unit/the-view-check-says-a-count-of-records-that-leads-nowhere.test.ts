import { createSchema, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import type { WorkerViewManifest } from "../../src/host/views.js";

/*
 * THE VIEW CHECK SAYS A COUNT OF RECORDS THAT LEADS NOWHERE (Graview HQ
 * feature:f-summary-figure-links-its-records). A view that draws "3 slides"
 * where the seat sees three slides, and gives no way to open them, is told
 * so with the link that fixes it — and only where it is sure: a number that
 * is not the kind's count, a count of one, a figure that is a link or holds
 * one, and a number before some other word say nothing.
 */
const slide = defineNode("slide", { fields: z.object({ title: z.string() }) });
const workItem = defineNode("workItem", { plural: "work items", fields: z.object({ title: z.string() }) });
const deck = defineNode("deck", { fields: z.object({ title: z.string() }) });
const store = () =>
  new Store<AnySchema>({
    schema: createSchema([slide, workItem, deck] as never) as AnySchema,
    mutations: [],
    policy: { grants: [{ roles: "*", mutations: "*" }] },
    snapshot: {
      nodes: [
        { id: "slide:a", kind: "slide", title: "Opening" },
        { id: "slide:b", kind: "slide", title: "Middle" },
        { id: "slide:c", kind: "slide", title: "Close" },
        ...Array.from({ length: 1204 }, (_, at) => ({ id: `workItem:${at}`, kind: "workItem", title: `Item ${at}` })),
        { id: "deck:a", kind: "deck", title: "The deck" },
      ],
      edges: [],
    } as never,
  });
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
const manifest: WorkerViewManifest = { name: "summary", title: "Summary", attach: "home", cardinality: "many" };
const drawing = (html: string) => `graview.onProps(() => graview.render(graview.html\`${html}\`));`;

const countProblems = async (html: string) => {
  const result = await runWorkerViewHeadless({ store: store(), principal: owner, manifest, source: drawing(html), run: nodeIsolate(), views: [] });
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.description.problems.filter((one) => one.key?.startsWith("count-leads-nowhere:"));
};

describe("the view check, of a figure that counts a kind's records", () => {
  it("says a count that leads nowhere, with the link to the kind's list that fixes it", async () => {
    const problems = await countProblems(`<section><h2>The deck</h2><p class="stat">3 slides</p></section>`);
    expect(problems).toEqual([
      {
        at: 'figure "3 slides"',
        key: "count-leads-nowhere:summary:slide",
        says: 'It draws "3 slides", the count of the slides this seat sees, and it leads nowhere: a person told how many cannot open them. Make the figure a link to their list: <a data-place="slides">3 slides</a>.',
      },
    ]);
  });

  it("reads a figure drawn in parts, a plural of several words and a number with thousands", async () => {
    const problems = await countProblems(`<div><strong>3</strong> Slides</div><div><b>1,204</b> work items</div>`);
    expect(problems.map((one) => one.key)).toEqual(["count-leads-nowhere:summary:slide", "count-leads-nowhere:summary:workItem"]);
    /* A stat tile: the number in one block, the word in the next. */
    expect((await countProblems(`<div class="tile"><div class="n">3</div><div class="what">slides</div></div>`)).map((one) => one.at)).toEqual(['figure "3 slides"']);
  });

  it("says nothing of a figure that is a link, sits in a press or a control the view drew, or holds a link", async () => {
    expect(await countProblems(`<a data-place="slides">3 slides</a>`)).toEqual([]);
    expect(await countProblems(`<button data-place="slides"><strong>3</strong> slides</button>`)).toEqual([]);
    expect(await countProblems(`<p>3 slides · <a data-place="slides">See them</a></p>`)).toEqual([]);
    expect(await countProblems(`<div role="button">3 slides</div>`)).toEqual([]);
    expect(await countProblems(`<span aria-pressed="false">3 slides</span>`)).toEqual([]);
  });

  it("says nothing of a figure the view's own code hears a click on", async () => {
    const source = `graview.onProps(() => graview.render(graview.html\`<div class="stat">3 slides</div>\`));
graview.on("click", ".stat", () => graview.navigate("slides"));`;
    const result = await runWorkerViewHeadless({ store: store(), principal: owner, manifest, source, run: nodeIsolate(), views: [] });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    expect(result.description.problems.filter((one) => one.key?.startsWith("count-leads-nowhere:"))).toEqual([]);
  });

  it("does not judge a view of one record, whose counts are that record's own", async () => {
    const result = await runWorkerViewHeadless({ store: store(), principal: owner, manifest: { name: "deck-page", attach: "deck", cardinality: "one" }, input: { node: { id: "deck:a" } }, source: drawing(`<p>3 slides</p>`), run: nodeIsolate(), views: [] });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    expect(result.description.problems.filter((one) => one.key?.startsWith("count-leads-nowhere:"))).toEqual([]);
  });

  it("says nothing of a second copy once one copy of the count leads to the list", async () => {
    expect(await countProblems(`<a data-place="slides">3 slides</a><footer>3 slides in all</footer>`)).toEqual([]);
  });

  it("says nothing where it is not sure the number counts the kind's records", async () => {
    /* Not the count the seat sees. */
    expect(await countProblems(`<p>2 slides left to write</p>`)).toEqual([]);
    /* One of a kind: "1 deck" matches by chance too often. */
    expect(await countProblems(`<p>1 deck</p>`)).toEqual([]);
    /* The number before another word, or inside a larger number or a decimal. */
    expect(await countProblems(`<p>3 minutes, 13 slides, 1.3 slides, v3 slides, 3 slideshows</p>`)).toEqual([]);
    /* A number in one column of a table and a word in the next. */
    expect(await countProblems(`<table><tr><td>3</td><td>Slides overview</td></tr></table>`)).toEqual([]);
    /* Hidden from a person. */
    expect(await countProblems(`<p hidden>3 slides</p>`)).toEqual([]);
  });
});
