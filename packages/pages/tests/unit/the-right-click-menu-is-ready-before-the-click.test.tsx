// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store } from "@graview/core";
import { fetchInspector } from "@graview/primitives";
import { createViews, type MenuSectionSource, type MenuTarget } from "@graview/react";
import type { FastProvider, HostAi, ThinkingProvider } from "@graview/tools/frame";
import { stubFast, stubThinking } from "@graview/tools/inline-ai";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";

/**
 * THE RIGHT-CLICK MENU IS READY BEFORE THE CLICK (FR-186). The menu derived
 * its acts and sections as it opened, fetched its AI section behind
 * Suspense, and asked for suggestions afresh every time, so it filled in
 * while the reader watched. Now the pointer resting on a record (150 ms; a
 * pass-over does nothing), the keyboard landing on one, or a finger going
 * down on one gets its menu ready — the acts derived and kept, each
 * section's `prepare`, the lazy chunks fetched — and suggestions are kept
 * per record until it changes. Hovering asks no model at all.
 */
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), done: z.boolean().default(false), flagged: z.boolean().default(false) }),
  plural: "Tasks",
  label: (node) => node.label,
});
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Mark it done",
  subject: { kinds: ["task"], arg: "taskId" },
  writes: ["done"],
  input: z.object({ taskId: nodeRef(["task"]) }),
  apply: (ctx, args) => void ctx.patchNode(args.taskId, { done: true }),
});
// Offered done or not: what Suggested still has to say of a record once it changed.
const flag = defineMutation("flag", {
  title: "Flag it",
  subject: { kinds: ["task"], arg: "taskId" },
  writes: ["flagged"],
  input: z.object({ taskId: nodeRef(["task"]) }),
  apply: (ctx, args) => void ctx.patchNode(args.taskId, { flagged: true }),
});
const TASKS = [
  { id: "book", kind: "task", label: "Book the hall", done: false },
  { id: "deposit", kind: "task", label: "Pay the deposit", done: false },
  { id: "cake", kind: "task", label: "Order the cake", done: false },
  { id: "music", kind: "task", label: "Find a band", done: false },
];

/** Each slot, counting the calls made of it. */
function counted() {
  const calls = { fast: 0, thinking: 0 };
  const fastStub = stubFast();
  const thinkingStub = stubThinking();
  const fast: FastProvider = { ...fastStub, decide: (state, questions) => ((calls.fast += 1), fastStub.decide(state, questions)) };
  const thinking: ThinkingProvider = { ...thinkingStub, think: (request) => ((calls.thinking += 1), thinkingStub.think(request)) };
  return { calls, fast, thinking };
}

/** A host's section that only counts when it is got ready, and for what. */
function readying() {
  const readied: (string | undefined)[] = [];
  const source: MenuSectionSource = (target: MenuTarget) => ({ id: "host", items: [{ id: "host-row", label: "The host's row", run: () => undefined }], prepare: () => void readied.push(target.on) });
  return { readied, source };
}

const MENU = '[data-testid="context-menu"]';
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

async function rendered(also: { ai?: HostAi; menuSections?: readonly MenuSectionSource[] } = {}) {
  const store = new Store({ schema, mutations: [finish, flag], snapshot: { nodes: TASKS as never, edges: [] } });
  const context: PageContext<typeof schema> = { store, views: createViews(schema), ...(also.ai ? { ai: also.ai } : {}), ...(also.menuSections ? { menuSections: also.menuSections } : {}) };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={context} initialPath="/tasks" />));
  await wait(60);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { host, store };
}

const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
const pointer = (type: string, init: MouseEventInit = {}, pointerType = "mouse") => Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }), { pointerType, isPrimary: true });
const row = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-graview-record="${id}"]`)!;
/** The pointer comes to rest on an element, for `ms`. */
async function rest(element: Element, ms: number) {
  await act(async () => void element.dispatchEvent(pointer("pointerover")));
  await wait(ms);
}
/** The pointer passes over an element, onto another, without stopping. */
async function passOver(element: Element, onto: Element) {
  await act(async () => void element.dispatchEvent(pointer("pointerover")));
  await act(async () => void element.dispatchEvent(pointer("pointerout", { relatedTarget: onto })));
}
/** A right-click, and the frame it draws — nothing after it is waited for. */
function rightClickFirstFrame(element: Element) {
  act(() => void element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 60 })));
}
/*
 * The pane the menu is drawn by, once the fetch the page started has arrived:
 * a rest (or the page's first idle) starts it, and in a full run a module
 * took longer than the rest's 400 ms to arrive, so the menu drew without
 * its field. Waited for, not timed; a rest that started nothing still
 * readies nothing (the claim below).
 */
const paneArrived = () => act(async () => void (await fetchInspector()));
const close = async () => {
  await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await wait(30);
};
const menu = () => document.querySelector<HTMLElement>(MENU);
const acts = () => [...(menu()?.querySelectorAll<HTMLElement>("[data-affordance]:not([disabled])") ?? [])].map((button) => button.textContent!.replace(/ …$/, ""));
/* What the menu suggests as it opens: its Suggested rows (the Fast slot's picks, drawn at once in their first order). */
const offers = () => menu()?.querySelectorAll('[data-menu-section="suggested"] [data-menu-item]').length ?? 0;

describe("the right-click menu is ready before the click", () => {
  it("a menu opened on a row the pointer rested on draws complete in its first frame", async () => {
    const { calls, fast } = counted();
    const { host } = await rendered({ ai: { fast } });
    await rest(row(host, "book"), 400);
    await paneArrived();
    expect(calls.fast).toBe(0);
    rightClickFirstFrame(row(host, "book"));
    expect(menu()).not.toBeNull();
    expect(acts()).toContain("Mark it done");
    // The field and the ways to ask under it, drawn with the menu, not after it; the AI's own section waits behind More….
    expect(menu()!.querySelector('[data-testid="menu-type"]')).not.toBeNull();
    expect(menu()!.querySelector('[data-menu-mode="chat"]')).not.toBeNull();
    expect(menu()!.querySelector('[data-menu-item="more"]')).not.toBeNull();
  });

  it("a pass-over readies nothing; a rest of a moment readies the menu once", async () => {
    const { readied, source } = readying();
    const { host } = await rendered({ menuSections: [source] });
    await passOver(row(host, "book"), row(host, "deposit"));
    await wait(300);
    expect(readied).toEqual([]);
    await rest(row(host, "deposit"), 300);
    expect(readied).toEqual(["deposit"]);
    // Resting there again readies nothing more until the graph moves.
    await rest(row(host, "deposit").querySelector("a") ?? row(host, "deposit"), 300);
    expect(readied).toEqual(["deposit"]);
  });

  it("the keyboard landing on a row, or a finger going down on one, readies it at once", async () => {
    const { readied, source } = readying();
    const { host } = await rendered({ menuSections: [source] });
    const link = row(host, "cake").querySelector<HTMLElement>("a[href]")!;
    await act(async () => link.focus());
    expect(readied).toEqual(["cake"]);
    await act(async () => void row(host, "music").dispatchEvent(pointer("pointerdown", { clientX: 30, clientY: 30 }, "touch")));
    await act(async () => void row(host, "music").dispatchEvent(pointer("pointerup", { clientX: 30, clientY: 30 }, "touch")));
    expect(readied).toEqual(["cake", "music"]);
  });

  it("hovering across a list asks no model", async () => {
    const { calls, fast, thinking } = counted();
    const { host } = await rendered({ ai: { fast, thinking } });
    for (const { id } of TASKS) await rest(row(host, id), 200);
    expect(calls).toEqual({ fast: 0, thinking: 0 });
  });

  it("a reopened menu draws what was suggested in its first frame, and asks no model for what all fits its rows", async () => {
    // Each record here has two suggestions at most: shown as they are (Roadmap f-jev-fast-polish), so no menu asks the Fast slot.
    const { calls, fast } = counted();
    const { host, store } = await rendered({ ai: { fast } });
    // Fetched as the page is first idle; waited for here rather than left to an earlier test to have fetched.
    await paneArrived();
    rightClickFirstFrame(row(host, "deposit"));
    const first = offers();
    expect(first).toBeGreaterThan(0);
    expect(menu()!.querySelector('[data-testid="inline-ai-thinking"]')).toBeNull();
    await wait(200);
    expect(calls.fast).toBe(0);
    await close();

    rightClickFirstFrame(row(host, "deposit"));
    expect(offers()).toBe(first);
    await close();

    // The record changes: what is suggested follows it, still asking nothing.
    await act(async () => void store.apply({ name: "finish", args: { taskId: "deposit" } }));
    rightClickFirstFrame(row(host, "deposit"));
    expect(offers()).toBeGreaterThan(0);
    await wait(200);
    expect(calls.fast).toBe(0);
  });
});
