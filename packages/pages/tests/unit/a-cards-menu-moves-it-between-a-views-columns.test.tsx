// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, type Policy, type Principal } from "@graview/core";
import { takeBackLast } from "@graview/primitives/pages";
import { holdRecordBoxes } from "@graview/core/record-boxes";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";

/**
 * A CARD'S MENU MOVES IT BETWEEN A VIEW'S COLUMNS (Graview HQ
 * feature:f-menu-moves-a-card-between-columns). A roadmap's worker view
 * draws its items in Now / Next / Later columns by a `priority` field,
 * each column marked `data-column="priority:<value>"`. A right-click on a
 * card offers "Move to" each other column this seat may move it to — the
 * act that sets the field, run as the seat and taken back with one undo —
 * and nothing where no act moves it or the seat may not run one. A choice
 * field with an act of its own opens its choices from any record's menu,
 * the current one marked.
 */
const item = defineNode("item", {
  fields: z.object({ label: z.string().min(1), priority: z.enum(["now", "next", "later"]), size: z.enum(["small", "large"]).default("small") }),
  plural: "Items",
  label: (node) => node.label,
  display: { format: { priority: (value) => ({ now: "Now", next: "Next", later: "Later" })[value as string] ?? String(value) } },
});
const schema = createSchema([item]);
const { defineMutation } = bindSchema(schema);
const setPriority = defineMutation("set-priority", {
  title: "Set the priority",
  subject: { kinds: ["item"], arg: "itemId" },
  writes: ["priority"],
  input: z.object({ itemId: nodeRef(["item"]), priority: z.enum(["now", "next", "later"]) }),
  apply: (ctx, args) => void ctx.patchNode(args.itemId, { priority: args.priority }),
});
const ITEMS = [
  { id: "maps", kind: "item", label: "Offline maps", priority: "now", size: "small" },
  { id: "sync", kind: "item", label: "Calendar sync", priority: "next", size: "small" },
];
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const READER: Principal = { kind: "human", id: "p2", roles: ["reader"] };
const policy: Policy = { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner", "reader"], kinds: ["item"] }] };

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

/**
 * The items' page with a worker view drawn in it as its host draws one: a
 * shadow root with three marked columns, a card for each item its host
 * judged it drew, and — unless `marked` is false — the columns marked.
 */
async function rendered({ principal = OWNER, marked = true }: { readonly principal?: Principal; readonly marked?: boolean } = {}) {
  const store = new Store({ schema, mutations: [setPriority], policy, snapshot: { nodes: ITEMS as never, edges: [] } });
  const context: PageContext<typeof schema> = { store, views: createViews(schema), principal };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={context} initialPath="/items" />));
  await wait(60);
  const region = document.createElement("div");
  region.setAttribute("data-worker-view", "roadmap");
  host.querySelector("main")!.appendChild(region);
  const shadow = region.attachShadow({ mode: "open" });
  const column = (value: string) => (marked ? ` data-column="priority:${value}" data-column-kind="item"` : "");
  shadow.innerHTML = `<div class="lanes"><section${column("now")}><h3>Now</h3><div data-record="maps" tabindex="0">Offline maps</div></section><section${column("next")}><h3>Next</h3><div data-record="sync" tabindex="0">Calendar sync</div></section><section${column("later")}><h3>Later</h3></section></div>`;
  holdRecordBoxes(region, {
    boxes: () => [
      { id: "maps", x: 0, y: 0, width: 200, height: 50 },
      { id: "sync", x: 0, y: 100, width: 200, height: 50 },
    ],
    shows: () => ["maps", "sync"],
  });
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { host, store, shadow };
}

const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
async function until(ready: () => boolean, turns = 80) {
  for (let turn = 0; turn < turns && !ready(); turn += 1) await wait(50);
}
const menu = () => document.querySelector<HTMLElement>('[data-testid="context-menu"]');
const rows = () => [...(menu()?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? [])].map((row) => row.getAttribute("data-menu-item"));
const row = (id: string) => menu()?.querySelector<HTMLButtonElement>(`[data-menu-item="${id}"]`) ?? null;
async function rightClick(element: Element, x: number, y: number) {
  await act(async () => void element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, composed: true, cancelable: true, button: 2, clientX: x, clientY: y })));
  await until(() => menu()?.querySelector("[data-menu-item]") !== null && menu() !== null);
  await wait(30);
}
const priorityOf = (store: Store<typeof schema>, id: string) => (store.graph.getNode(id) as { priority?: string } | undefined)?.priority;

describe("a card in a column a worker view marked", () => {
  it("offers a move to each other column, not its own", async () => {
    const { shadow } = await rendered();
    await rightClick(shadow.querySelector('[data-record="maps"]')!, 40, 20);
    expect(row("move-to-column-next")?.textContent).toBe("Move to Next");
    expect(row("move-to-column-later")?.textContent).toBe("Move to Later");
    expect(rows()).not.toContain("move-to-column-now");
  });

  it("moves it by running the act that sets the field, and one undo puts it back", async () => {
    const { shadow, store } = await rendered();
    await rightClick(shadow.querySelector('[data-record="maps"]')!, 40, 20);
    await act(async () => row("move-to-column-later")!.click());
    expect(priorityOf(store, "maps")).toBe("later");
    const last = store.batches().at(-1)!;
    expect(last.ops[0]?.mutation?.name).toBe("set-priority");
    expect(last.author).toMatchObject({ id: "p1" });
    await act(async () => void takeBackLast(store, OWNER));
    expect(priorityOf(store, "maps")).toBe("now");
  });

  it("offers a seat that may not run the act no move", async () => {
    const { shadow } = await rendered({ principal: READER });
    await rightClick(shadow.querySelector('[data-record="maps"]')!, 40, 20);
    expect(menu()).not.toBeNull();
    expect(rows().filter((id) => id?.startsWith("move-to-column") || id?.startsWith("choose-"))).toEqual([]);
  });

  it("offers no move on a card in no marked column", async () => {
    const { shadow } = await rendered({ marked: false });
    await rightClick(shadow.querySelector('[data-record="maps"]')!, 40, 20);
    expect(menu()).not.toBeNull();
    expect(rows().filter((id) => id?.startsWith("move-to-column"))).toEqual([]);
  });

  it("offers no move on a record's row opened after a card's menu", async () => {
    const { host, shadow } = await rendered();
    await rightClick(shadow.querySelector('[data-record="maps"]')!, 40, 20);
    expect(rows()).toContain("move-to-column-next");
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await wait(30);
    await rightClick(host.querySelector('[data-graview-record="maps"]')!, 40, 300);
    expect(rows().filter((id) => id?.startsWith("move-to-column"))).toEqual([]);
  });

  it("leaves the field its column moves out of the choices it opens", async () => {
    const { shadow } = await rendered();
    await rightClick(shadow.querySelector('[data-record="maps"]')!, 40, 20);
    expect(rows()).not.toContain("choose-priority");
  });
});

describe("a choice field with an act of its own, on a record's menu", () => {
  it("opens its choices, the current one marked, and a choice runs the act", async () => {
    const { host, store } = await rendered();
    await rightClick(host.querySelector('[data-graview-record="sync"]')!, 40, 300);
    const opener = row("choose-priority");
    expect(opener?.getAttribute("aria-expanded")).toBe("false");
    // A field the app has no act of its own for is not opened from the menu.
    expect(rows()).not.toContain("choose-size");
    await act(async () => opener!.click());
    const choices = [...menu()!.querySelectorAll<HTMLButtonElement>('[data-testid="choices-priority"] button')];
    expect(choices.map((one) => one.getAttribute("data-menu-item"))).toEqual(["choose-priority-now", "choose-priority-next", "choose-priority-later"]);
    expect(choices.filter((one) => one.getAttribute("aria-current") === "true").map((one) => one.getAttribute("data-menu-item"))).toEqual(["choose-priority-next"]);
    // The keyboard is on the current choice once it opens.
    expect(document.activeElement).toBe(row("choose-priority-next"));
    await act(async () => row("choose-priority-now")!.click());
    expect(priorityOf(store, "sync")).toBe("now");
    expect(store.batches().at(-1)!.ops[0]?.mutation?.name).toBe("set-priority");
  });

  it("opens with the right arrow and closes back to its row with the left", async () => {
    const { host } = await rendered();
    await rightClick(host.querySelector('[data-graview-record="sync"]')!, 40, 300);
    const opener = row("choose-priority")!;
    opener.focus();
    await act(async () => void opener.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })));
    expect(opener.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(row("choose-priority-next"));
    await act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })));
    expect(row("choose-priority-next")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("is not offered to a seat that may not run the act", async () => {
    const { host } = await rendered({ principal: READER });
    await rightClick(host.querySelector('[data-graview-record="sync"]')!, 40, 300);
    expect(menu()).not.toBeNull();
    expect(rows()).not.toContain("choose-priority");
  });
});
