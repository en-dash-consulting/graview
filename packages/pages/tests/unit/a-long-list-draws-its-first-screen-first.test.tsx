// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, z } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";
import { DRAWN_AT_ONCE, FIRST_SCREEN } from "../../src/page-list.js";

/**
 * A LONG LIST DRAWS ITS FIRST SCREEN FIRST.
 *
 * Following the link to two thousand talks on a slow machine, the heading
 * came only once every row had been drawn: nearly three seconds at a
 * quarter of the speed, past ten on the nightly's runner, and a person
 * walking the app met a link that did not seem to open anything. The
 * list draws a screenful at once and the rest in the frames after, saying
 * it is busy until every row is in; a key that goes past what is drawn
 * (End, an arrow off the last) draws the rest first, and choosing all
 * reads the list, not the rows drawn.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), done: z.boolean().default(false) }), plural: "Tasks", label: (node: { label: string }) => node.label });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Mark it done",
  subject: { kinds: ["task"], arg: "taskId" },
  writes: ["done"],
  input: z.object({ taskId: nodeRef(["task"]) }),
  apply: (ctx, args) => ctx.patchNode(args.taskId, { done: true }),
});
const MANY = 600;
const add = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "task", label: args.label, done: false } as never),
});
const store = (count = MANY) =>
  new Store({
    schema,
    mutations: [finish, add],
    snapshot: { nodes: Array.from({ length: count }, (_, at) => ({ id: `t${at}`, kind: "task", label: `Task ${String(at).padStart(3, "0")}`, done: false })) as never, edges: [] },
  });

/* The frames are ours to give: each one asked for waits until the test says a frame has passed. */
let frames: FrameRequestCallback[] = [];
const raf = window.requestAnimationFrame;
beforeEach(() => {
  frames = [];
  window.requestAnimationFrame = (callback) => frames.push(callback);
});
afterEach(() => {
  window.requestAnimationFrame = raf;
});
const aFrame = () =>
  act(async () => {
    const now = frames;
    frames = [];
    for (const callback of now) callback(performance.now());
    await new Promise<void>((done) => setTimeout(done, 5));
  });

async function open(path: string, held = store()) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: held }} initialPath={path} />));
  await act(async () => new Promise<void>((done) => setTimeout(done, 20)));
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}

const rows = (host: HTMLElement) => host.querySelectorAll("[data-graview-record]").length;
const list = (host: HTMLElement) => host.querySelector<HTMLElement>(".graview-list")!;
const untilWhole = async (host: HTMLElement) => {
  for (let at = 0; at < 100 && rows(host) < MANY; at++) await aFrame();
};

describe("a long list", () => {
  it("draws a screenful first, says it is busy, and draws the rest in the frames after", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toMatch(/Tasks/);
    expect(rows(host)).toBe(FIRST_SCREEN);
    expect(list(host).getAttribute("aria-busy")).toBe("true");
    // The first rows are the list's first, in its order.
    expect(host.querySelector("[data-graview-record]")?.getAttribute("data-graview-record")).toBe("t0");
    await untilWhole(host);
    expect(rows(host)).toBe(MANY);
    expect(list(host).hasAttribute("aria-busy")).toBe(false);
    await unmount();
  });

  it("draws its first screen first when the records arrive after the page", async () => {
    const held = store(0);
    const { host, unmount } = await open("/tasks?sort=", held);
    expect(rows(host)).toBe(0);
    await act(async () => {
      held.applyAll(Array.from({ length: MANY }, (_, at) => ({ name: "add-task", args: { id: `n${at}`, label: `New ${String(at).padStart(3, "0")}` } })));
    });
    expect(rows(host)).toBe(FIRST_SCREEN);
    expect(list(host).getAttribute("aria-busy")).toBe("true");
    await untilWhole(host);
    expect(rows(host)).toBe(MANY);
    await unmount();
  });

  it("draws a short list whole at once", async () => {
    const { host, unmount } = await open("/tasks?sort=", store(DRAWN_AT_ONCE));
    expect(rows(host)).toBe(DRAWN_AT_ONCE);
    expect(list(host).hasAttribute("aria-busy")).toBe(false);
    await unmount();
  });

  it("draws the rest before End goes to the last row", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    expect(rows(host)).toBeLessThan(MANY);
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.focus());
    await act(async () => {
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
    });
    expect(rows(host)).toBe(MANY);
    expect(document.activeElement?.getAttribute("data-graview-choose-box")).toBe(`t${MANY - 1}`);
    expect(list(host).hasAttribute("aria-busy")).toBe(false);
    await unmount();
  });

  it("chooses every record with Cmd-A before the rest is drawn, and the rows drawn after come chosen", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    expect(rows(host)).toBeLessThan(MANY);
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.focus());
    await act(async () => {
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "a", metaKey: true, bubbles: true, cancelable: true }));
    });
    expect(list(host).getAttribute("aria-label")).toBe(`Tasks, ${MANY} chosen`);
    await untilWhole(host);
    expect(host.querySelector<HTMLInputElement>(`[data-graview-choose-box="t${MANY - 1}"]`)?.checked).toBe(true);
    await unmount();
  });

  it("chooses a range with Shift past what is drawn", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.click());
    await act(async () => first.focus());
    await act(async () => {
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "End", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(list(host).getAttribute("aria-label")).toBe(`Tasks, ${MANY} chosen`);
    expect(host.querySelector<HTMLInputElement>(`[data-graview-choose-box="t${MANY - 1}"]`)?.checked).toBe(true);
    await unmount();
  });
});
