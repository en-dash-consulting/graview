// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, z } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createColumnsLens } from "../../src/lens/columns.js";
import { DRAWN_AT_ONCE } from "../../src/near-rows.js";

/**
 * A LONG STATUS BOARD DRAWS ONLY THE CARDS NEAR THE SCREEN (Graview HQ
 * feature:f-status-board-quick-on-a-phone).
 *
 * HQ's stage board, two thousand features, took a phone more than a second
 * to show, and its scroll held: every card was drawn, and every card's
 * moves asked — an act compiled per column per card — on every draw. The
 * board draws each column's cards in blocks, only the blocks near the
 * window, as a long list does; a block away from it is one empty item as
 * tall as its cards. Each card says its place in its whole column, a
 * card's moves are asked once while the graph stands, and finding in the
 * page and printing draw every card.
 *
 * jsdom lays nothing out, so the board is laid out by hand, as a phone
 * stacks it: the columns one under another, each heading 30 pixels, each
 * card 100, each empty item as tall as it says, from the top of a window
 * 768 tall.
 */
const feature = defineNode("feature", {
  fields: z.object({ name: z.string(), stage: z.enum(["considering", "planned", "building", "shipped"]) }),
  plural: "Features",
  label: (node: { name: string }) => node.name,
});
const schema = createSchema([feature]);
const { defineMutation } = bindSchema(schema);
const setStage = defineMutation("set-stage", {
  title: "Set its stage",
  subject: { kinds: ["feature"], arg: "featureId" },
  writes: ["stage"],
  input: z.object({ featureId: nodeRef(["feature"]), stage: z.enum(["considering", "planned", "building", "shipped"]) }),
  apply: (ctx, args) => ctx.patchNode(args.featureId, { stage: args.stage }),
});
const STAGES = ["considering", "planned", "building", "shipped"] as const;
/** Six hundred features, a hundred and fifty in each column. */
const MANY = 600;
const store = (count = MANY) =>
  new Store({
    schema,
    mutations: [setStage],
    snapshot: { nodes: Array.from({ length: count }, (_, at) => ({ id: `f${String(at).padStart(4, "0")}`, kind: "feature", name: `Feature ${at}`, stage: STAGES[Math.floor((at * STAGES.length) / count)] })) as never, edges: [] },
  });
const owner = { kind: "human" as const, id: "u:owner", roles: ["owner"] };

/* THE BOARD, LAID OUT BY HAND: a heading 30 pixels, a card 100, an empty item its own height, the columns stacked. */
const CARD = 100;
let scrolled = 0;
/** Whether the page is laid out yet: before it is, nothing has a box, and the board cannot say where the window is. */
let laidOut = true;
const layoutOf = (board: Element) => {
  const boxes = new Map<Element, { top: number; height: number }>();
  let y = 0;
  for (const element of board.querySelectorAll("h3, [data-graview-listed], [data-graview-far], .graview-columns-slot")) {
    const height = element.hasAttribute("data-graview-far") ? Number.parseFloat((element as HTMLElement).style.height) || 0 : element.tagName === "H3" ? 30 : CARD;
    boxes.set(element, { top: y, height });
    y += height;
  }
  return { boxes, height: y };
};
const boxOf = (element: Element): { top: number; height: number } | undefined => {
  if (!laidOut) return undefined;
  const board = element.closest('[data-testid="columns-lens"]');
  if (!board) return undefined;
  const { boxes, height } = layoutOf(board);
  return element === board ? { top: 0, height } : boxes.get(element);
};
const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
const real = { rect: Element.prototype.getBoundingClientRect, top: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop")!, height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")! };

let frames: FrameRequestCallback[] = [];
const raf = window.requestAnimationFrame;
beforeEach(() => {
  frames = [];
  scrolled = 0;
  laidOut = true;
  window.requestAnimationFrame = (callback) => frames.push(callback);
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (!laidOut) return { ...rect(0, 0), left: 0, right: 0, width: 0 } as DOMRect;
    const at = boxOf(this);
    return at ? rect(at.top - scrolled, at.height) : rect(0, 0);
  };
  Object.defineProperty(HTMLElement.prototype, "offsetTop", { configurable: true, get(this: HTMLElement) { return boxOf(this)?.top ?? 0; } });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return boxOf(this)?.height ?? 0; } });
});
afterEach(() => {
  window.requestAnimationFrame = raf;
  Element.prototype.getBoundingClientRect = real.rect;
  Object.defineProperty(HTMLElement.prototype, "offsetTop", real.top);
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", real.height);
});
const aFrame = () =>
  act(async () => {
    const now = frames;
    frames = [];
    for (const callback of now) callback(performance.now());
    await new Promise<void>((done) => setTimeout(done, 5));
  });
const someFrames = async (count = 8) => {
  for (let at = 0; at < count; at++) await aFrame();
};
const scrollTo = async (y: number) => {
  scrolled = y;
  await act(async () => {
    window.dispatchEvent(new Event("scroll"));
  });
  await someFrames();
};

/** The board, and how many times a card's moves were asked of the policy. */
async function open(held = store()) {
  let asked = 0;
  const permits = held.permits.bind(held);
  held.permits = ((...args: Parameters<typeof permits>) => {
    asked += 1;
    return permits(...args);
  }) as typeof held.permits;
  const lens = createColumnsLens<typeof schema>({ bindings: { feature: { column: "stage" } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <GraviewProvider store={held} views={createViews(schema)} initialView={EMPTY_VIEW} principal={owner}>
        <lens.View nodes={held.graph.nodesOfKind("feature") as never} fidelity="full" cardinality="many" mode="fullscreen" selected={false} />
      </GraviewProvider>,
    ),
  );
  await someFrames();
  return { host, asked: () => asked, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}

const cards = (host: HTMLElement) => host.querySelectorAll("[data-graview-listed]").length;
const drawn = (host: HTMLElement, id: string) => host.querySelector(`[data-graview-listed="${id}"]`) !== null;
const board = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-testid="columns-lens"]')!;
/** A screen (768) and a screen either side, in cards of 100, and a block of cards at each end of each column. */
const NEAR_MOST = Math.ceil((3 * 768) / CARD) + 2 * 8 * STAGES.length;
/** The board as tall as every heading and every card. */
const WHOLE = STAGES.length * 30 + MANY * CARD;

describe("a long status board", { timeout: 60_000 }, () => {
  it("draws only the cards near the window, and stays as tall as every card", async () => {
    const { host, unmount } = await open();
    expect(cards(host)).toBeGreaterThan(0);
    expect(cards(host)).toBeLessThanOrEqual(NEAR_MOST);
    expect(drawn(host, "f0000")).toBe(true);
    expect(board(host).getBoundingClientRect().height).toBe(WHOLE);
    // Every column's heading and count stand, its cards drawn or not.
    expect([...host.querySelectorAll('[data-testid="columns-count"]')].map((one) => one.textContent)).toEqual(["150", "150", "150", "150"]);
    await unmount();
  });

  it("draws two blocks of cards before the window is measured, and asks the moves of those alone", async () => {
    laidOut = false;
    const { host, asked, unmount } = await open();
    // A list's first screen is sixty rows; a card stands taller than a row, so two blocks of eight fill a tall screen.
    expect(cards(host)).toBe(16);
    expect(drawn(host, "f0015")).toBe(true);
    expect(drawn(host, "f0016")).toBe(false);
    // Each card drawn asks once of each of its three other columns.
    expect(asked()).toBe(16 * 3);
    await unmount();
  });

  it("draws the cards of the column the window has moved to, and lets go of the ones it left", async () => {
    const { host, unmount } = await open();
    await scrollTo(450 * CARD);
    expect(drawn(host, "f0450")).toBe(true);
    expect(drawn(host, "f0000")).toBe(false);
    expect(cards(host)).toBeLessThanOrEqual(NEAR_MOST);
    expect(board(host).getBoundingClientRect().height).toBe(WHOLE);
    await scrollTo(WHOLE);
    expect(drawn(host, `f0${MANY - 1}`)).toBe(true);
    await unmount();
  });

  it("holds its height while a step takes cards out, so WebKit keeps the scroll at the end", async () => {
    const { host, unmount } = await open();
    // Each card a step takes out, and the board's least height as it goes.
    const held: string[] = [];
    const removeChild = Node.prototype.removeChild;
    Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
      if (child instanceof HTMLElement && child.hasAttribute("data-graview-listed")) held.push(board(host).style.minHeight);
      return removeChild.call(this, child) as T;
    };
    try {
      await scrollTo(WHOLE);
    } finally {
      Node.prototype.removeChild = removeChild;
    }
    expect(drawn(host, "f0000")).toBe(false);
    expect(held.length).toBeGreaterThan(0);
    expect(new Set(held)).toEqual(new Set([`${WHOLE}px`]));
    // Let go once the step is drawn: the board stands as tall as its cards say.
    expect(board(host).style.minHeight).toBe("");
    await unmount();
  });

  it("says each card's place in its whole column", async () => {
    const { host, unmount } = await open();
    await scrollTo(200 * CARD);
    const card = host.querySelector('[data-graview-listed="f0200"]')!;
    // The 51st of the 150 planned.
    expect(card.getAttribute("aria-posinset")).toBe("51");
    expect(card.getAttribute("aria-setsize")).toBe("150");
    await unmount();
  });

  it("asks the moves of the cards it draws, once each while the graph stands", async () => {
    const { host, asked, unmount } = await open();
    const first = asked();
    // Each card drawn asks of its three other columns, never of six hundred cards.
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(NEAR_MOST * 3);
    await scrollTo(300 * CARD);
    const away = asked();
    await scrollTo(0);
    // Back where it began: the cards drawn again were asked already.
    expect(asked()).toBe(away);
    expect(drawn(host, "f0000")).toBe(true);
    await unmount();
  });

  it("keeps the card the keyboard is on drawn when the window moves away", async () => {
    const { host, unmount } = await open();
    const link = host.querySelector<HTMLElement>('[data-graview-listed="f0000"] .graview-spec-item-link')!;
    await act(async () => link.focus());
    await scrollTo(400 * CARD);
    expect(drawn(host, "f0000")).toBe(true);
    // The next block, where Tab goes next.
    expect(drawn(host, "f0008")).toBe(true);
    expect(drawn(host, "f0100")).toBe(false);
    await unmount();
  });

  it("draws where a card carried to another column would land", async () => {
    const { host, unmount } = await open();
    await scrollTo(450 * CARD);
    const link = host.querySelector<HTMLElement>('[data-graview-listed="f0450"] .graview-spec-item-link')!;
    await act(async () => link.focus());
    const key = (key: string) =>
      act(async () => {
        document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      });
    await key(" ");
    // To "building", its place there the 150th's: its first column is far above the window.
    await key("ArrowLeft");
    expect(host.querySelector('[data-graview-column="building"] [data-testid="columns-slot"]')).not.toBeNull();
    await unmount();
  });

  it("draws every card for finding in the page, and near the window again after a press", async () => {
    const { host, unmount } = await open();
    await act(async () => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true }));
    });
    expect(cards(host)).toBe(MANY);
    await act(async () => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    await someFrames();
    expect(cards(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });

  it("draws every card to be printed, and near the window again once printed", async () => {
    const { host, unmount } = await open();
    await act(async () => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(cards(host)).toBe(MANY);
    await act(async () => {
      window.dispatchEvent(new Event("afterprint"));
    });
    await someFrames();
    expect(cards(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });

  it("draws a short board whole at once", async () => {
    const { host, unmount } = await open(store(DRAWN_AT_ONCE));
    expect(cards(host)).toBe(DRAWN_AT_ONCE);
    expect(host.querySelector("[data-graview-far]")).toBeNull();
    await unmount();
  });
});
