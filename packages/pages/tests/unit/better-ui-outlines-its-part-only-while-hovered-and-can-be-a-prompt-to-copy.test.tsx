// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, z } from "@graview/core";
import type { HostAi } from "@graview/tools/frame";
import { stubFast } from "@graview/tools/inline-ai";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PagesApp, type PageContext } from "../../src/index.js";

/*
 * BETTER UI OUTLINES ITS PART ONLY WHILE HOVERED, AND ITS PANEL CAN BE A
 * PROMPT TO COPY (Graview HQ feature:f-menu-quiet-outline-and-copy-prompt).
 * The dashed outline over the part a menu is open on shows only while the
 * pointer is on Better UI's button or the keyboard is in it — never just
 * because the menu is open. A host's `betterUi` says what Better UI does:
 * `"inline"` (unsaid) its agent, `"prompt"` a panel with a prompt to copy
 * into the person's own AI that asks no model and fetches no agent, and
 * `"off"` no Better UI at all, its outline never fetched.
 */
const fetched = vi.hoisted(() => ({ outline: 0, agent: 0 }));
vi.mock("../../../primitives/src/section-outline.js", async (actual) => {
  fetched.outline += 1;
  return await actual();
});
vi.mock("../../../primitives/src/section-better.js", async (actual) => {
  fetched.agent += 1;
  return await actual();
});

const feature = defineNode("feature", {
  fields: z.object({ name: z.string().min(1) }),
  plural: "Features",
  label: (node: { name: string }) => node.name,
});
const schema = createSchema([feature]);


let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

async function rendered(ai: HostAi) {
  const store = new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "feature:f-quiet", kind: "feature", name: "Quiet outline" }] as never, edges: [] } });
  const context: PageContext<typeof schema> = {
    store,
    views: createViews(schema),
    ai,
    onProposeChange: (async () => ({ applied: false })) as never,
    composeChange: (() => ({ ok: false, problems: [] })) as never,
  };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={context} initialPath="/features" />));
  await wait(60);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return host;
}

const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
async function until(ready: () => boolean, turns = 80) {
  for (let turn = 0; turn < turns && !ready(); turn += 1) await wait(50);
}
const menu = () => document.querySelector<HTMLElement>('[data-testid="context-menu"]');
const betterButton = () => menu()?.querySelector<HTMLButtonElement>('[data-menu-mode="better"]') ?? null;
const outline = () => document.querySelector('[data-testid="section-outline"]');
const promptPanel = () => document.querySelector<HTMLElement>('[data-testid="better-prompt-panel"]');
const pointer = (type: string) => Object.assign(new MouseEvent(type, { bubbles: type !== "pointerenter" && type !== "pointerleave", cancelable: true }), { pointerType: "mouse", isPrimary: true });
const ground = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-graview-page-title]")!;
async function rightClick(host: HTMLElement) {
  const at = ground(host);
  await act(async () => void at.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 20 }), { pointerType: "mouse", isPrimary: true })));
  await act(async () => void at.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 20 })));
  await until(() => menu() !== null);
}
/* Better UI's part of the menu arrives with the first right-click: the menu is opened again until it is drawn. */
async function openMenuOnTheList(host: HTMLElement) {
  for (let tries = 0; tries < 20 && !betterButton(); tries += 1) {
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await wait(30);
    await rightClick(host);
    await wait(80);
  }
}

describe("Better UI's outline", () => {
  it("is not drawn as the menu opens, and is drawn only while the pointer is on Better UI or the keyboard is in it", { timeout: 30_000 }, async () => {
    const host = await rendered({ fast: stubFast() });
    await openMenuOnTheList(host);
    expect(betterButton()).not.toBeNull();
    await wait(100);
    expect(outline()).toBeNull();

    await act(async () => void betterButton()!.dispatchEvent(pointer("pointerover")));
    await until(() => outline() !== null);
    expect(outline()).not.toBeNull();
    await act(async () => void betterButton()!.dispatchEvent(pointer("pointerout")));
    await wait(30);
    expect(outline()).toBeNull();

    await act(async () => betterButton()!.focus());
    await until(() => outline() !== null);
    expect(outline()).not.toBeNull();
    await act(async () => betterButton()!.blur());
    await wait(30);
    expect(outline()).toBeNull();
  });
});

describe("a host's betterUi", () => {
  it("off: no Better UI button, and its outline is never fetched or drawn", async () => {
    const before = fetched.outline;
    const host = await rendered({ fast: stubFast(), betterUi: "off" });
    await rightClick(host);
    await wait(300);
    expect(menu()).not.toBeNull();
    expect(betterButton()).toBeNull();
    // The menu's own box and Chat stay.
    expect(menu()!.querySelector('[data-menu-mode="chat"]')).not.toBeNull();
    expect(outline()).toBeNull();
    expect(fetched.outline).toBe(before);
  });

  it("prompt: Better UI opens a panel with a prompt in the page's own words to copy, asks no model and fetches no agent", async () => {
    let asked = 0;
    const stub = stubFast();
    const fast = { ...stub, decide: ((state, questions) => (asked += 1, stub.decide(state, questions))) as typeof stub.decide };
    const agentBefore = fetched.agent;
    const written: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void written.push(text) } });
    const host = await rendered({ fast, betterUi: "prompt" });
    await openMenuOnTheList(host);
    // The menu's own box is as it always was.
    expect(menu()!.querySelector<HTMLInputElement>('[data-testid="menu-type"]')!.placeholder).toBe("Tell Graview what you want…");
    expect(menu()!.querySelector('[data-menu-mode="chat"]')).not.toBeNull();
    await wait(300);
    const askedBefore = asked;

    await act(async () => betterButton()!.click());
    await until(() => promptPanel() !== null);
    const panel = promptPanel()!;
    const prompt = panel.querySelector('[data-testid="better-prompt"]')!.textContent!;
    expect(prompt).toBe("Improve the UI of the “Features” page, in its list of “Features”. Make it easier to understand, and beautiful.");
    // Said in the names a person sees: no id.
    expect(prompt).not.toContain("feature:");
    expect(panel.textContent).toContain("Inline AI is coming soon.");
    expect(panel.querySelector('[data-testid="better-prompt-how"]')!.textContent).toMatch(/paste it into your own AI/);
    const copy = panel.querySelector<HTMLButtonElement>('[data-testid="better-prompt-copy"]')!;
    expect(copy.textContent).toBe("Copy");
    await act(async () => copy.click());
    await wait(20);
    expect(written).toEqual([prompt]);
    expect(copy.textContent).toBe("Copied");

    await wait(200);
    expect(asked).toBe(askedBefore);
    expect(fetched.agent).toBe(agentBefore);
    expect(document.querySelector('[data-testid="better-panel"]')).toBeNull();
  });

  it("prompt: offered with no model given, since nothing is asked of one", async () => {
    const host = await rendered({ betterUi: "prompt" });
    await openMenuOnTheList(host);
    expect(betterButton()).not.toBeNull();
  });

  it("unsaid: Better UI is today's, and needs a model", async () => {
    const host = await rendered({});
    await rightClick(host);
    await wait(300);
    expect(betterButton()).toBeNull();
  });
});
