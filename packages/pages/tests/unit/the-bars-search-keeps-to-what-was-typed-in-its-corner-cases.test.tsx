// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, z } from "@graview/core";
import { createViews, GraviewProvider, useGraview, type AiDesk } from "@graview/react";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PageFind, PagesApp } from "../../src/index.js";
import { heldOf, tell } from "../../../primitives/src/quick-ask-desk.js";

/**
 * THE BAR'S SEARCH KEEPS TO WHAT WAS TYPED IN ITS CORNER CASES (Graview HQ
 * feature:f-bar-search-corner-cases), left over from the second review of
 * #1008: a host that hands each path back slower than a person types, keys
 * that come before the address is drawn, a place that changes on the same
 * path, and the shortcut the box says where the quick ask holds Command-K.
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
async function mount(tree: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(tree));
  await rest();
  undo = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return host;
}
const box = (host: Element) => host.querySelector<HTMLInputElement>('[data-testid="nav-find"]')!;
const setValue = (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
const key = async (host: Element, words: string) => {
  box(host).focus();
  await act(async () => setValue(box(host), words));
};
const press = async (element: Element) => {
  await act(async () => void element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
  await rest();
};
const listed = (host: Element) => host.querySelector("main")!.textContent ?? "";

/** A host that keeps the address itself: every path the face reports is handed back through `path`, when the host gets round to it. */
function slowHost() {
  const reported: string[] = [];
  let handBack: (path: string) => void = () => undefined;
  function Host() {
    const [path, setPath] = useState<string | undefined>(undefined);
    handBack = setPath;
    return <PagesApp context={{ store: store() }} initialPath="/tasks" {...(path !== undefined ? { path } : {})} onNavigate={(to) => void reported.push(to)} />;
  }
  return { Host, reported, handBack: (path: string) => act(async () => handBack(path)) };
}

describe("the words in the bar's search", () => {
  it("keep every letter where the host hands each path back slower than a person types", async () => {
    const slow = slowHost();
    const host = await mount(<slow.Host />);
    await key(host, "v");
    await key(host, "va");
    expect(slow.reported).toEqual(["/tasks?q=v", "/tasks?q=va"]);
    // The host hands "v" back after "va" was typed: the box keeps "va".
    await slow.handBack("/tasks?q=v");
    expect(box(host).value).toBe("va");
    await key(host, "van");
    expect(box(host).value).toBe("van");
    await slow.handBack("/tasks?q=va");
    expect(box(host).value).toBe("van");
    await slow.handBack("/tasks?q=van");
    await rest();
    expect(box(host).value).toBe("van");
    expect(listed(host)).not.toContain("Call the agent");
    // Its own Back, handed so once every echo came: followed, not taken for one.
    await slow.handBack("/tasks?q=va");
    await rest();
    expect(box(host).value).toBe("va");
  });

  it("are left behind on the next visit to the same list, however many keys came before the address was drawn", async () => {
    const host = await mount(<PagesApp context={{ store: store() }} initialPath="/tasks" />);
    box(host).focus();
    // Three keys in one turn, before the address is drawn: one word, the box emptied, the word again.
    await act(async () => {
      setValue(box(host), "van");
      setValue(box(host), "");
      setValue(box(host), "van");
    });
    await rest();
    expect(box(host).value).toBe("van");
    expect(listed(host)).not.toContain("Call the agent");
    // The list again, from the bar: whole, with nothing in the box.
    await press(host.querySelector('[data-testid="app-bar"] [data-place-path="/tasks"]')!);
    expect(listed(host)).toContain("Call the agent");
    expect(box(host).value).toBe("");
  });
});

/** A bar this wide, laid out enough for it to read its own width. */
const barAs = (width: number) =>
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const w = this.matches(".graview-bar") ? width : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: 48, width: w, height: 48, toJSON: () => ({}) } as DOMRect;
  });

describe("the search opened over a narrow bar", () => {
  it("is put away when the place changes on the same path, the keyboard elsewhere", async () => {
    barAs(390);
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{ width: 1, height: 1 }] as unknown as DOMRectList);
    const slow = slowHost();
    const host = await mount(<slow.Host />);
    const bar = () => host.querySelector('[data-testid="app-bar"]')!;
    await press(host.querySelector('[data-testid="app-find-open"]')!);
    await key(host, "van");
    await rest();
    expect(bar().hasAttribute("data-finding")).toBe(true);
    // The keyboard goes elsewhere, and the host sends the face to another place on the same path, the same words in it.
    await act(async () => box(host).blur());
    expect(bar().hasAttribute("data-finding")).toBe(true);
    await slow.handBack("/tasks?q=van&sort=label");
    await rest();
    expect(bar().hasAttribute("data-finding")).toBe(false);
  });
});

describe("the box's shortcut", () => {
  it("names only / where the quick ask holds Command-K", async () => {
    let desk: AiDesk | undefined;
    const Reads = () => ((desk = useGraview().aiDesk), null);
    const host = await mount(
      <GraviewProvider store={store()} views={createViews(schema)}>
        <Reads />
        <MemoryRouter initialEntries={["/"]}>
          <PageFind context={{ store: store() } as never} />
        </MemoryRouter>
      </GraviewProvider>,
    );
    expect(box(host).getAttribute("aria-keyshortcuts")).toBe("/ Meta+K Control+K");
    await act(async () => {
      heldOf(desk!).drawn = 1;
      tell(heldOf(desk!));
    });
    expect(box(host).getAttribute("aria-keyshortcuts")).toBe("/");
  });
});
