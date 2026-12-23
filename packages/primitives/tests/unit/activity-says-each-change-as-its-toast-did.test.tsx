// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, type Principal } from "@graview/core";
import { changeStatement } from "@graview/core/history";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fetchInspector, registerDefaultViews, Shell } from "../../src/index.js";

beforeAll(() => fetchInspector());

/**
 * ACTIVITY SAYS EACH CHANGE AS ITS TOAST DID (Graview HQ
 * feature:f-activity-reads-as-sentences). A row of Activity read the act's
 * own order — Finish "Redirect the post" — beside a bordered chip for the
 * record and bordered "As it was" and "Undo" buttons. It says the change as
 * the toast after it did (`changeStatement`): one sentence, the record's
 * name in it the way to the record, and "As it was" and Undo as words, no box
 * drawn round any of them. A merge is still one row that names it.
 */
const post = defineNode("post", { fields: z.object({ label: z.string(), done: z.optional(z.boolean()) }), plural: "Posts" });
const schema = createSchema([post]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Finish",
  subject: { kinds: ["post"], arg: "id" },
  writes: ["done"],
  input: z.object({ id: nodeRef(["post"]) }),
  describe: (args, graph) => `Finish "${(graph.getNode(args.id) as { label: string }).label}"`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { done: true });
  },
});
const nora: Principal = { kind: "human", id: "nora", name: "Nora" };

(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};
let unmount: (() => Promise<void>) | undefined;
afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  document.body.innerHTML = "";
});

async function settled(holds: () => void): Promise<void> {
  for (const end = Date.now() + 4000; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    try {
      holds();
      return;
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

function storeOf() {
  return new Store({
    schema,
    mutations: [finish],
    snapshot: { nodes: [{ id: "p1", kind: "post", label: "Redirect the post" }, { id: "p2", kind: "post", label: "Redirect-the-post" }, { id: "p3", kind: "post", label: "Old news" }] as never, edges: [] },
  });
}

/** The Shell's inbox open on Activity: its rows. */
async function rows(store: Store<typeof schema>): Promise<HTMLElement[]> {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <GraviewProvider store={store} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }} principal={nora}>
        <Shell<typeof schema> scheme="light" onScheme={() => {}} />
      </GraviewProvider>,
    ),
  );
  unmount = () => act(async () => root.unmount());
  await settled(() => expect(document.querySelector('[data-testid="inbox-button"]')).not.toBeNull());
  await act(async () => document.querySelector<HTMLElement>('[data-testid="inbox-button"]')!.click());
  await settled(() => expect(document.querySelector('[data-testid="inbox-tab-activity"]')).not.toBeNull());
  await act(async () => document.querySelector<HTMLElement>('[data-testid="inbox-tab-activity"]')!.click());
  await settled(() => expect(document.querySelector('[data-testid="diff-log"] > li')).not.toBeNull());
  return [...document.querySelectorAll<HTMLElement>('[data-testid="diff-log"] > li')];
}

/** Whether a control is drawn with no box: no border and no fill of its own. */
const boxless = (element: HTMLElement) => ["none", "medium"].includes(element.style.border) && ["none", "transparent"].includes(element.style.background) && ["", "none"].includes(element.style.boxShadow);

describe("a row of Activity", () => {
  it("says the change as its toast did, the record's name the way to it, As it was and Undo as words", async () => {
    const store = storeOf();
    store.apply({ name: "finish", args: { id: "p1" } }, { author: nora });
    const toast = changeStatement(store, store.batches().at(-1)!.id);
    expect(toast.sentence).toBe("Redirect the post: marked done");
    const [row] = await rows(store);
    const words = row!.querySelector<HTMLElement>("[data-graview-activity-words]")!;
    expect(words.textContent).toBe(`you ${toast.sentence}`);
    expect(row!.textContent).not.toContain('Finish "Redirect the post"');
    // The record's name, in the sentence, is the way to it: one link, no chip.
    const named = [...words.querySelectorAll<HTMLElement>('[data-testid="activity-record"]')];
    expect(named.map((one) => one.textContent)).toEqual(["Redirect the post"]);
    expect(named[0]!.getAttribute("data-record")).toBe("p1");
    expect(row!.querySelector('[data-graview-primitive="chip"]')).toBeNull();
    // As it was and Undo, as words: no box round either, both reached from the keyboard; never "View", which on the toast goes to the record.
    const view = row!.querySelector<HTMLButtonElement>('[data-testid="show-past"]')!;
    const undo = row!.querySelector<HTMLButtonElement>('[data-testid="undo-turn"]')!;
    expect(view.textContent).toBe("As it was");
    expect(undo.textContent).toBe("Undo");
    for (const control of [view, undo, named[0]!]) {
      expect(boxless(control), control.outerHTML).toBe(true);
      expect(control.tabIndex).toBe(0);
    }
    expect(view.getAttribute("aria-label")).toBe(`Show the app as it was after “${toast.sentence}”`);
    // A finger's target (WCAG 2.5.8): the name, inline, padded to 25 pixels tall (5 + its 15 + 5) and given back its width, so no line moves; the words held to 24.
    expect(named[0]!.style.display).toBe("inline");
    expect(named[0]!.style.padding).toBe("5px 3px");
    expect(named[0]!.style.margin).toBe("0px -3px");
    for (const word of [view, undo]) {
      expect(word.style.minHeight).toBe("24px");
      expect(word.style.minWidth).toBe("24px");
    }
  });

  it("names a merge as one change, and goes to the record that stays", async () => {
    const store = storeOf();
    store.apply({ name: "merge-post", args: { id: "p2", into: "p1" } }, { author: nora });
    const all = await rows(store);
    expect(all).toHaveLength(1);
    const words = all[0]!.querySelector<HTMLElement>("[data-graview-activity-words]")!;
    expect(words.textContent).toBe("you Merged “Redirect-the-post” into “Redirect the post”");
    expect(words.textContent).not.toContain("$archived");
    expect([...words.querySelectorAll('[data-testid="activity-record"]')].map((one) => one.getAttribute("data-record"))).toEqual(["p1"]);
    // And the toast says it the same way.
    expect(changeStatement(store, store.batches().at(-1)!.id).sentence).toBe("Merged “Redirect-the-post” into “Redirect the post”");
  });

  it("says an archive as what happened, never the field it is kept in", async () => {
    const store = storeOf();
    store.apply({ name: "archive-post", args: { id: "p3" } }, { author: nora });
    const [row] = await rows(store);
    expect(row!.querySelector("[data-graview-activity-words]")!.textContent).toBe("you Archived “Old news”");
  });

  it("names nothing it no longer can go to: a record removed is its name, plain", async () => {
    const store = storeOf();
    store.apply({ name: "remove-post", args: { id: "p3" } }, { author: nora });
    const [row] = await rows(store);
    expect(row!.querySelector("[data-graview-activity-words]")!.textContent).toBe("you Removed “Old news”");
    expect(row!.querySelector('[data-testid="activity-record"]')).toBeNull();
  });

  it("says a merge whole, however long the names, as its toast does", async () => {
    const store = storeOf();
    const long = "Redirect the post from the old flat on Wellington Street to the new one";
    store.apply({ name: "edit-post", args: { id: "p2", label: long } }, { author: nora });
    store.applyAll([{ name: "merge-post", args: { id: "p2", into: "p1" } }, { name: "archive-post", args: { id: "p3" } }], { author: nora, intent: "Cursor: merge-post, archive-post" });
    const toast = changeStatement(store, store.batches().at(-1)!.id).sentence;
    expect(toast).toBe(`Merged “${long}” into “Redirect the post” and archived “Old news”`);
    expect(toast.length).toBeGreaterThan(120);
    const [row] = await rows(store);
    expect(row!.querySelector("[data-graview-activity-words]")!.textContent).toBe(`you ${toast}`);
  });
});
