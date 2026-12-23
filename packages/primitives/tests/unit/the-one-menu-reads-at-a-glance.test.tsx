// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, readerSettings, Store } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppBar, registerDefaultViews } from "../../src/index.js";

/**
 * THE ONE MENU READS AT A GLANCE (Graview HQ feature:f-one-menu-top-right,
 * f-one-menu-as-drawn).
 * Opened on Things it read: the app, History, Conversations, "Talk in
 * Household", "Chat with Things support", a heading "Keeping this app"
 * over a lone Studio pill, Text size with a sentence and four pills, and
 * Motion with three. Now it is a grid of short items: one Conversations
 * (the face's), History, one Display item that opens the scheme, text size
 * and motion in place — Enter opens it, Escape folds it and leaves the menu
 * open, the keyboard back on the item — and "Edit this app" under them,
 * with no heading of its own.
 */
let host: HTMLDivElement | undefined;
let root: Root | undefined;
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
  root = undefined;
  vi.restoreAllMocks();
});

const schema = createSchema([defineNode("task", { fields: z.object({ title: z.string() }), plural: "Tasks" })]);

function draw(node: ReactNode): HTMLDivElement {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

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

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);

function things() {
  return draw(
    <GraviewProvider store={new Store({ schema, mutations: [], invariants: [] })} views={registerDefaultViews(schema, createViews(schema))} initialView={EMPTY_VIEW} settings={readerSettings()}>
      <AppBar
        brand={undefined}
        name="Things"
        home={{ href: "/", current: true }}
        places={[]}
        current={null}
        reach={{}}
        find={false}
        tools={null}
        appItems={[{ label: "Conversations", onSelect: () => undefined }]}
        keeping={<button type="button" className="graview-bar-item" data-testid="studio-place">Edit this app</button>}
        scheme={{ value: "system", onChoose: () => undefined }}
      />
    </GraviewProvider>,
  );
}

describe("the one menu, at a glance", () => {
  it("is short items — Conversations, History, Activity, Display, then Edit this app — under no heading but the app's, the settings folded behind Display", async () => {
    things();
    act(() => $('[data-testid="app-menu-open"]')!.click());
    await settled(() => expect($('[data-testid="app-menu-display"]')).not.toBeNull());
    const menu = $('[data-testid="app-menu"]')!;
    expect(menu.textContent).not.toContain("Keeping this app");
    expect(menu.textContent).not.toContain("Applies everywhere");
    const shown = [...menu.querySelectorAll<HTMLElement>('[data-testid="app-menu-items"] :is(button, a)')].filter((one) => one.closest("[hidden]") === null).map((one) => one.textContent?.trim());
    expect(shown).toEqual(["Conversations", "History", "Activity", "Display", "Edit this app"]);
    // Folded: the scheme, text size and motion are drawn, hidden, until Display is pressed.
    const display = $('[data-testid="app-menu-display"]')!;
    expect(display.getAttribute("aria-expanded")).toBe("false");
    const pane = document.getElementById(display.getAttribute("aria-controls")!)!;
    expect(pane.hidden).toBe(true);
    expect(pane.querySelector('[data-testid="app-menu-scheme"]')).not.toBeNull();
    expect([...pane.querySelectorAll('[data-testid^="setting-text-size-"]')].map((one) => one.textContent)).toEqual(["Smaller", "Default", "Larger", "Largest"]);
    expect([...pane.querySelectorAll('[data-testid^="setting-motion-"]')].map((one) => one.textContent)).toEqual(["Default", "Reduced", "Full"]);
  });

  it("opens Display in place, and Escape inside it folds it with the menu still open and the keyboard back on the item", async () => {
    things();
    act(() => $('[data-testid="app-menu-open"]')!.click());
    await settled(() => expect($('[data-testid="app-menu-display"]')).not.toBeNull());
    const display = $('[data-testid="app-menu-display"]')! as HTMLButtonElement;
    act(() => display.click());
    expect(display.getAttribute("aria-expanded")).toBe("true");
    const larger = $('[data-testid="setting-text-size-20px"]')!;
    expect(larger.closest("[hidden]")).toBeNull();
    larger.focus();
    act(() => {
      larger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(display.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(display);
    expect($('[data-testid="app-menu"]')!.hidden).toBe(false);
    // A second Escape, from the row, puts the menu away as before.
    act(() => {
      display.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect($('[data-testid="app-menu"]')!.hidden).toBe(true);
  });
});
