// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, type GraviewApp } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { registerDefaultViews } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { StudioPlace } from "../../src/index.js";

/**
 * "EDIT THIS APP" OPENS THE DECLARATION ON THE ONE FACE, AND IT ACTS THERE.
 *
 * The studio drew the retired scene face at altitude — districts with an
 * "open" button each, and a card for a district drawn off the dialog's
 * edge under the district's own popup — so a person opening "Edit this
 * app" on Things could open no kind and run no act. It is drawn now as
 * every app is, the one face: its kinds a page of their own, each kind's
 * page its facts, and a blank fact a slot the seat fills, which runs the
 * studio's act on the declaration.
 */
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
  document.body.innerHTML = "";
});

const note = defineNode("note", { fields: z.object({ label: z.string().min(1) }), plural: "Notes", label: (node) => node.label });
const schema = createSchema([note]);
const notes: GraviewApp<typeof schema> = { name: "notes", schema, mutations: [] };

async function settled(holds: () => void): Promise<void> {
  for (const end = Date.now() + 8000; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    try {
      holds();
      return;
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

const store = new Store({ schema, mutations: [], invariants: [] });
const views = registerDefaultViews(schema, createViews(schema));
let redraw: (scheme: "light" | "dark") => Promise<void> = async () => undefined;

async function opened(): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  redraw = async (scheme) =>
    act(async () =>
      root.render(
        <GraviewProvider store={store} views={views} initialView={EMPTY_VIEW} scheme={scheme}>
          <StudioPlace app={notes} within="box" />
        </GraviewProvider>,
      ),
    );
  await redraw("light");
  cleanup = async () => {
    await act(async () => root.unmount());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  const way = host.querySelector<HTMLButtonElement>('[data-testid="studio-place"]')!;
  expect(way.textContent).toBe("Edit this app");
  await act(async () => way.click());
  await settled(() => expect(document.querySelector('[data-testid="studio-face"] a[href="/kinds"]')).not.toBeNull());
  return document.querySelector<HTMLElement>('[data-testid="studio-face"]')!;
}

const click = async (element: Element | null) => {
  expect(element).not.toBeNull();
  await act(async () => (element as HTMLElement).click());
};

describe("the studio, opened from Edit this app", () => {
  it("is the one face, not the scene's districts at altitude", async () => {
    const face = await opened();
    expect(face.querySelector("[data-graview-one-place]")).not.toBeNull();
    // The retired picture: a district per kind of the declaration, each with an "open" button.
    expect(document.querySelector('[data-testid="studio"] [data-graview-view="kind:kind"] button')).toBeNull();
  });

  it("lists the app's kinds, opens one, and runs the studio's act from a blank fact", async () => {
    const face = await opened();
    await click(face.querySelector('a[href="/kinds"]'));
    await settled(() => expect([...face.querySelectorAll('[data-testid="records"] a')].map((one) => one.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("note")])));
    await click([...face.querySelectorAll('[data-testid="records"] a')].find((one) => one.textContent?.includes("note")) ?? null);
    await settled(() => expect(face.querySelector("[data-graview-page-title]")?.textContent).toContain("note"));
    // The empty fields wait behind the facts' one fold (Graview HQ feature:f-record-page-leads-with-what-it-asks).
    await click(face.querySelector('[data-testid="record-empty-fields"]'));
    const slot = face.querySelector<HTMLButtonElement>('[data-graview-blank-fact="noun"] button[data-graview-blank]');
    await click(slot);
    const box = face.querySelector<HTMLInputElement>('[data-graview-blank-fact="noun"] input')!;
    expect(box).not.toBeNull();
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "jotting");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => box.closest("form")!.requestSubmit());
    await settled(() => expect(face.querySelector('[data-graview-field="noun"]')?.textContent).toBe("jotting"));
  });

  it("keeps the page it is on when what it is handed moves (the scheme), drawing again in its one root", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const face = await opened();
    await click(face.querySelector('a[href="/kinds"]'));
    await settled(() => expect(face.querySelector('[data-testid="records"] a')).not.toBeNull());
    await redraw("dark");
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    const now = document.querySelector('[data-testid="studio-face"]')!;
    expect(now.querySelector('[data-testid="records"] a')).not.toBeNull();
    expect(errors.mock.calls.map((call) => String(call[0])).filter((said) => /createRoot/.test(said))).toEqual([]);
  });

  it("closes on an Escape pressed in the face that nothing in the face took", async () => {
    const face = await opened();
    const link = face.querySelector<HTMLElement>('a[href="/kinds"]')!;
    link.focus();
    await act(async () => {
      link.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    await settled(() => expect(document.querySelector('[data-testid="studio"]')).toBeNull());
  });

  it("stays open on an Escape the face took on the document, as it does coming down a level", async () => {
    const face = await opened();
    // The one face hears its level keys on the document, after the studio's own listener.
    const takes = (event: KeyboardEvent) => event.key === "Escape" && event.preventDefault();
    document.addEventListener("keydown", takes);
    try {
      const link = face.querySelector<HTMLElement>('a[href="/kinds"]')!;
      link.focus();
      await act(async () => {
        link.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(document.querySelector('[data-testid="studio"]')).not.toBeNull();
    } finally {
      document.removeEventListener("keydown", takes);
    }
  });
});
