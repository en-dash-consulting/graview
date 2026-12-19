// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, z } from "@graview/core";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPageRegistry, PageFind, PagesApp, type PageContext } from "../../src/index.js";

/**
 * THE BAR'S SEARCH HOLDS ONLY WHAT IT IS LOOKING FOR (Graview HQ
 * feature:f-search-box-beside-the-indicator). Its words are the search
 * page's or the list's; gone to another page they are gone, or Escape there
 * sends a person to a search they had left. And where the app's own shell
 * places Find itself, or goes without it, the bar draws no search at all.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks", label: (node: { label: string }) => node.label });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "Persons", label: (node: { label: string }) => node.label });
const schema = createSchema([task, person]);
const store = () =>
  new Store({
    schema,
    snapshot: {
      nodes: [
        { id: "t-van", kind: "task", label: "Book the van" },
        { id: "t-call", kind: "task", label: "Call the agent" },
        { id: "p-ada", kind: "person", label: "Ada" },
        { id: "p-bo", kind: "person", label: "Bo" },
      ] as never,
      edges: [],
    },
  });

let undo: (() => Promise<void>) | undefined;
afterEach(async () => {
  await undo?.();
  undo = undefined;
  vi.restoreAllMocks();
});
const rest = (ms = 40) => act(async () => new Promise<void>((done) => setTimeout(done, ms)));
async function face(initialPath: string, registry?: unknown) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: store() }} initialPath={initialPath} {...(registry ? { registry: registry as never } : {})} />));
  await rest();
  undo = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return host;
}
const box = (host: Element) => host.querySelector<HTMLInputElement>('[data-testid="nav-find"]')!;
async function type(host: Element, words: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  box(host).focus();
  // A letter at a time, as a person types.
  for (let at = 1; at <= words.length; at++) {
    await act(async () => {
      set.call(box(host), words.slice(0, at));
      box(host).dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  await rest();
}
const press = async (element: Element) => {
  await act(async () => void element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
  await rest();
};

describe("the words in the bar's search", () => {
  it("are gone on the record they found, and Escape there goes nowhere", async () => {
    const host = await face("/");
    await type(host, "van");
    expect(box(host).value).toBe("van");
    await press(host.querySelector('[data-testid="search-hit"] a[href]')!);
    expect(host.querySelector("main")!.textContent).toContain("Book the van");
    expect(box(host).value).toBe("");
    box(host).focus();
    await act(async () => void box(host).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    await rest();
    expect(host.textContent).not.toContain("SEARCH");
    expect(host.querySelector('[data-testid="search-hit"]')).toBeNull();
    expect(host.querySelector("main h1, main h2")!.textContent).toContain("Book the van");
  });

  it("are one list's: another list opens whole, with nothing in the box", async () => {
    const host = await face("/tasks");
    await type(host, "van");
    expect(box(host).value).toBe("van");
    expect(host.querySelector("main")!.textContent).not.toContain("Call the agent");
    await press(host.querySelector('[data-testid="app-bar"] [data-place-path="/persons"]')!);
    expect(host.querySelector("main")!.textContent).toContain("Ada");
    expect(host.querySelector("main")!.textContent).toContain("Bo");
    expect(box(host).value).toBe("");
  });

  it("stay as typed on the way to the search page, however fast the keys come", async () => {
    const host = await face("/");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    for (const words of ["v", "va", "van"])
      act(() => {
        set.call(box(host), words);
        box(host).dispatchEvent(new Event("input", { bubbles: true }));
      });
    expect(box(host).value).toBe("van");
    await rest();
    expect(box(host).value).toBe("van");
    expect(host.querySelector('[data-testid="search-hit"]')!.textContent).toContain("Book the van");
  });
});

/** A bar this wide, laid out enough for it to read its own width. */
const barAs = (width: number) =>
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const w = this.matches(".graview-bar") ? width : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: 48, width: w, height: 48, toJSON: () => ({}) } as DOMRect;
  });

describe("the search opened over a narrow bar", () => {
  it("is put away once a result is opened from the keyboard, the new page's bar whole", async () => {
    barAs(390);
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{ width: 1, height: 1 }] as unknown as DOMRectList);
    const host = await face("/");
    const bar = () => host.querySelector('[data-testid="app-bar"]')!;
    await press(host.querySelector('[data-testid="app-find-open"]')!);
    await type(host, "van");
    expect(bar().hasAttribute("data-finding")).toBe(true);
    await act(async () => void box(host).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })));
    const hit = document.activeElement!;
    expect(hit.closest('[data-testid="search-hit"]')).not.toBeNull();
    expect(bar().hasAttribute("data-finding")).toBe(true);
    // Enter on a link is its click.
    await press(hit);
    expect(host.querySelector("main")!.textContent).toContain("Book the van");
    expect(bar().hasAttribute("data-finding")).toBe(false);
  });
});

/** What the bar draws of a search: nothing where there is none, not a gap, a shortcut or a magnifier. */
const searchIn = (host: Element) => {
  const bar = host.querySelector('[data-testid="app-bar"]')!;
  return { magnifier: bar.querySelector('[data-testid="app-find-open"]') !== null, keys: bar.querySelector('[data-testid="app-find-keys"]') !== null, room: bar.querySelector('[data-testid="app-find"]:not([hidden])') !== null };
};
describe("a shell of the app's own", () => {
  const registry = (Shell: (props: { readonly context: PageContext<typeof schema>; readonly children: ReactNode }) => ReactNode, options?: { readonly without: readonly "find"[] }) => createPageRegistry(schema).surface("shell", Shell as never, options as never);

  it("that places Find itself leaves the bar with no search: no gap, no shortcut, no magnifier", async () => {
    const host = await face("/", registry(({ context, children }) => <div><PageFind context={context} /><main>{children}</main></div>));
    expect(host.querySelectorAll('[data-testid="nav-find"]')).toHaveLength(1);
    expect(searchIn(host)).toEqual({ magnifier: false, keys: false, room: false });
  });

  it("that goes without Find leaves the bar with none; one that says nothing keeps the bar's", async () => {
    const plain = ({ children }: { readonly children: ReactNode }) => <main>{children}</main>;
    const without = await face("/", registry(plain, { without: ["find"] }));
    expect(searchIn(without)).toEqual({ magnifier: false, keys: false, room: false });
    await undo!();
    const kept = await face("/", registry(plain));
    expect(kept.querySelector('[data-testid="app-find"] input')).not.toBeNull();
    expect(searchIn(kept)).toEqual({ magnifier: true, keys: true, room: true });
  });
});
