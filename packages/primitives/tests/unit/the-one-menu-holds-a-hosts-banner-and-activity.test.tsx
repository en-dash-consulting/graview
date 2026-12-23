// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { bindSchema, createSchema, defineNode, nodeRef, Store, type AnySchema, type GraviewApp, type Policy, type Principal } from "@graview/core";
import "@graview/core/field-sight";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppBar, Inbox, registerDefaultViews, type BarMenu } from "../../src/index.js";

/**
 * THE ONE MENU'S BANNER AND ITS ACTIVITY (Graview HQ
 * feature:f-menu-how-to-use-banner, feature:f-menu-activity-flyout).
 *
 * A host puts a few words above every part of the menu — its "How to use" —
 * which open expanded, fold as a disclosure and stay folded for that person
 * on every page and visit. And Activity is an item of the app's part, right
 * after History, that opens what has happened from the mark: with the seat
 * where the face holds one, and only what the seat may see. `pnpm verify
 * chrome` holds the same in a real browser.
 */
let host: HTMLDivElement | undefined;
let root: Root | undefined;
const realRect = Element.prototype.getBoundingClientRect;
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};
beforeEach(() => {
  localStorage.clear();
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const wide = this.classList.contains("graview-bar") ? 1440 : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: wide, bottom: 0, width: wide, height: 0, toJSON: () => ({}) } as DOMRect;
  };
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
  root = undefined;
  Element.prototype.getBoundingClientRect = realRect;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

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

const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const plain = createSchema([note]);
const ada: Principal = { kind: "human", id: "ada", name: "Ada Okafor" };

/** The bar under a provider, as a face draws it. */
function bar(props: { readonly menu?: BarMenu; readonly tools?: ReactNode; readonly store?: Store<AnySchema>; readonly principal?: Principal }) {
  const { store = new Store({ schema: plain, mutations: [], invariants: [] }) as unknown as Store<AnySchema>, principal = ada, tools = null, menu } = props;
  return draw(
    <GraviewProvider store={store} principal={principal} views={registerDefaultViews(store.schema, createViews(store.schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
      <AppBar
        brand={undefined}
        name="Homeflow"
        home={{ href: "/", current: true }}
        places={[{ key: "home", label: "Home", path: "/", group: "home" }]}
        current="home"
        reach={{ href: (path) => path }}
        find
        findBox={<input aria-label="Find anything" data-testid="find-box" />}
        tools={tools}
        scheme={{ value: "system", onChoose: () => undefined }}
        {...(menu ? { menu } : {})}
      />
    </GraviewProvider>,
  );
}

async function opened(): Promise<HTMLElement> {
  act(() => $('[data-testid="app-menu-open"]')!.click());
  await settled(() => expect($('[data-testid="app-menu"] [data-testid="app-menu-display"]')).not.toBeNull());
  return $('[data-testid="app-menu"]')!;
}

const HOW_TO: BarMenu["banner"] = {
  title: "How to use Graview",
  body: "Use your AI to build whatever app you want, and to keep its data up to date",
  link: { label: "Read how", href: "https://graview.cloud/docs#start" },
  rememberAs: "cloud-how-to",
};

describe("a host's banner above the one menu", () => {
  it("stands above every part, a search box placed first too, and opens expanded", async () => {
    bar({ menu: { banner: HOW_TO, search: { at: "first", label: "Search everywhere", onSearch: () => undefined } } });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-banner"]')).not.toBeNull());
    const banner = menu.querySelector<HTMLElement>('[data-testid="app-menu-banner"]')!;
    const search = menu.querySelector<HTMLElement>('[data-menu-part="search"]')!;
    expect(banner.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const part of menu.querySelectorAll("[data-menu-part]")) expect(banner.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const toggle = banner.querySelector<HTMLButtonElement>('[data-testid="app-menu-banner-toggle"]')!;
    expect(toggle.textContent).toContain("How to use Graview");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const said = $(`#${toggle.getAttribute("aria-controls")}`)!;
    expect(said.hidden).toBe(false);
    expect(said.textContent).toContain("Use your AI to build whatever app you want");
    // Opened in place: no target where the host names none.
    const link = said.querySelector<HTMLAnchorElement>('[data-testid="app-menu-banner-link"]')!;
    expect(link.getAttribute("href")).toBe("https://graview.cloud/docs#start");
    expect(link.hasAttribute("target")).toBe(false);
    const result = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("once folded stays folded for that person on the next page and visit, under the name the host keeps it by", async () => {
    bar({ menu: { banner: HOW_TO } });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-banner-toggle"]')).not.toBeNull());
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-banner-toggle"]')!.click());
    expect(menu.querySelector('[data-testid="app-menu-banner-toggle"]')!.getAttribute("aria-expanded")).toBe("false");
    expect(menu.querySelector<HTMLElement>('[data-testid="app-menu-banner-said"]')!.hidden).toBe(true);
    // The menu stays open: folding is not leaving it.
    expect(menu.hidden).toBe(false);
    expect(localStorage.getItem("graview:menu-banner:cloud-how-to")).toBe("folded");

    // Another page: drawn anew, folded as it was left.
    act(() => root!.unmount());
    host!.remove();
    bar({ menu: { banner: HOW_TO } });
    const again = await opened();
    await settled(() => expect(again.querySelector('[data-testid="app-menu-banner-toggle"]')).not.toBeNull());
    expect(again.querySelector('[data-testid="app-menu-banner-toggle"]')!.getAttribute("aria-expanded")).toBe("false");
    // Another host's banner, under another name, is not folded by it.
    act(() => root!.unmount());
    host!.remove();
    bar({ menu: { banner: { ...HOW_TO, rememberAs: "elsewhere" } } });
    const other = await opened();
    await settled(() => expect(other.querySelector('[data-testid="app-menu-banner-toggle"]')).not.toBeNull());
    expect(other.querySelector('[data-testid="app-menu-banner-toggle"]')!.getAttribute("aria-expanded")).toBe("true");
  });

  it("is kept under one name where the host names none, and unfolded forgets it was folded", async () => {
    bar({ menu: { banner: { title: "How to use", body: "One line." } } });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-banner-toggle"]')).not.toBeNull());
    const toggle = menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-banner-toggle"]')!;
    act(() => toggle.click());
    expect(localStorage.getItem("graview:menu-banner")).toBe("folded");
    act(() => toggle.click());
    expect(localStorage.getItem("graview:menu-banner")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("opens its link where the host says, and is not folded where it may not be", async () => {
    bar({ menu: { banner: { ...HOW_TO, link: { label: "Read how", href: "/docs", target: "_blank" }, collapsible: false } } });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-banner"]')).not.toBeNull());
    expect(menu.querySelector('[data-testid="app-menu-banner-toggle"]')).toBeNull();
    expect(menu.querySelector('[data-testid="app-menu-banner-title"]')!.textContent).toBe("How to use Graview");
    const link = menu.querySelector<HTMLAnchorElement>('[data-testid="app-menu-banner-link"]')!;
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
  });

  it("leaves the keyboard on the menu's first row when it opens, as without a banner", async () => {
    const landsOn = async (menu: BarMenu) => {
      bar({ menu });
      act(() => $('[data-testid="app-menu-open"]')!.click());
      await settled(() => expect($('[data-testid="app-menu"] [data-testid="app-menu-display"]')).not.toBeNull());
      act(() => $('[data-testid="app-menu-open"]')!.click());
      act(() => $('[data-testid="app-menu-open"]')!.click());
      const at = document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.textContent ?? null;
      act(() => root!.unmount());
      host!.remove();
      return at;
    };
    const without = await landsOn({});
    expect(without).not.toBe("app-menu-banner-toggle");
    expect(await landsOn({ banner: HOW_TO })).toBe(without);
    expect(await landsOn({ banner: { ...HOW_TO, collapsible: false } })).toBe(without);
  });

  it("draws nothing above the parts where the host hands none", async () => {
    bar({});
    const menu = await opened();
    expect(menu.querySelector('[data-testid="app-menu-banner"]')).toBeNull();
  });
});

/* A few notes and an act that adds one, for what Activity says. */
const { defineMutation } = bindSchema(plain);
const addNote = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string() }),
  describe: (args) => `Add “${args.label}”`,
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label });
  },
});

describe("Activity in the one menu", () => {
  it("stands right after History in the app's part, and not where the host leaves it out", async () => {
    bar({});
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    const items = [...menu.querySelectorAll<HTMLElement>('[data-testid="app-menu-items"] .graview-one-menu-item')].map((one) => one.dataset["testid"]);
    expect(items.indexOf("app-menu-activity")).toBe(items.indexOf("app-menu-history") + 1);
    act(() => root!.unmount());
    host!.remove();
    bar({ menu: { omit: ["activity"] } });
    const without = await opened();
    expect(without.querySelector('[data-testid="app-menu-history"]')).not.toBeNull();
    expect(without.querySelector('[data-testid="app-menu-activity"]')).toBeNull();
  });

  it("opens from the mark as the menu is put away, listing the latest changes, each naming its record, and the way into the whole history", async () => {
    const store = new Store({ schema: plain, mutations: [addNote], invariants: [] }) as unknown as Store<AnySchema>;
    store.apply({ name: "add-note", args: { label: "Call the plumber" } } as never, { author: ada });
    bar({ store });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    // Nothing of what it holds was drawn before it was pressed.
    expect($('[data-testid="menu-activity"]')).toBeNull();
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-activity"]')!.click());
    await settled(() => expect($('[data-testid="menu-activity"] [data-testid="diff-log"]')).not.toBeNull());
    expect(menu.hidden).toBe(true);
    const pane = $('[data-testid="menu-activity"]')!;
    expect(menu.contains(pane)).toBe(false);
    expect(pane.getAttribute("aria-label")).toBe("Activity");
    expect(pane.querySelector('[data-testid="activity-record"]')!.textContent).toContain("Call the plumber");
    expect(pane.querySelector('[data-testid="menu-activity-history"]')!.textContent).toBe("All of the history");
  });

  it("opens with the seat where the face's inbox holds one, the seat drawn once", async () => {
    const store = new Store({ schema: plain, mutations: [addNote], invariants: [] }) as unknown as Store<AnySchema>;
    store.apply({ name: "add-note", args: { label: "Call the plumber" } } as never, { author: ada });
    bar({ store, tools: <Inbox seat={<span data-testid="the-seat">The seat</span>} /> });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    expect(document.querySelectorAll('[data-testid="the-seat"]')).toHaveLength(1);
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-activity"]')!.click());
    await settled(() => expect($('[data-testid="menu-activity"] [data-testid="the-seat"]')).not.toBeNull());
    expect(document.querySelectorAll('[data-testid="the-seat"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="menu-activity"]')).toHaveLength(1);
    // Put away, the seat is seated again, hidden, and still once.
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect($('[data-testid="menu-activity"]')).toBeNull();
    expect(document.querySelectorAll('[data-testid="the-seat"]')).toHaveLength(1);
  });
});

/* Two shoppers, each seeing only their own enquiries. */
const shopper = defineNode("shopper", { fields: z.object({ label: z.string() }), plural: "Shoppers" });
const enquiry = defineNode("enquiry", {
  fields: z.object({ label: z.string() }),
  plural: "Enquiries",
  edges: { from: { to: ["shopper"], cardinality: "one", description: "who asked", inverse: "their enquiries" } },
});
const shops = createSchema([shopper, enquiry]);
const ask = bindSchema(shops).defineMutation("ask", {
  title: "Ask",
  subject: { kinds: ["shopper"], arg: "shopperId" },
  creates: ["enquiry"],
  input: z.object({ shopperId: nodeRef(["shopper"]), label: z.string() }),
  describe: (args) => `Ask “${args.label}”`,
  apply(ctx, args) {
    const id = ctx.freshId(args.label, "enquiry");
    ctx.addNode({ id, kind: "enquiry", label: args.label });
    ctx.addEdge({ kind: "from", from: id, to: args.shopperId });
  },
});
const policy: Policy = {
  grants: [{ roles: ["shopper"], mutations: ["ask"], self: true }, { roles: ["clerk"], mutations: ["ask"] }],
  sees: [{ roles: ["shopper"], kinds: ["shopper", "enquiry"], own: true }, { roles: ["clerk"], kinds: ["shopper", "enquiry"] }],
};
const clerk: Principal = { kind: "human", id: "clerk:owen", name: "Owen Price", roles: ["clerk"] };
const bethan: Principal = { kind: "human", id: "shopper:bethan", name: "Bethan", roles: ["shopper"] };
const freya: Principal = { kind: "human", id: "shopper:freya", name: "Freya Davies", roles: ["shopper"] };

/** A tips app whose title a sight keeps from the public (Roadmap f-field-sight). */
const tips = {
  format: "graview-document",
  formatVersion: 2,
  name: "Tips",
  kinds: {
    person: { noun: "person", plural: "people", people: true, fields: { title: { type: "string", required: true } } },
    tip: { noun: "tip", plural: "tips", fields: { title: { type: "string" }, votes: { type: "number" } } },
  },
  acts: { "add-tip": { title: "Add a tip", creates: "tip" } },
  roles: ["staff", "public"],
  policy: {
    grants: [{ roles: "*", mutations: "*" }],
    sees: [{ roles: ["staff"], kinds: ["tip", "person"] }, { roles: ["public"], kinds: ["person"] }, { roles: ["public"], kinds: ["tip"], hide: ["title"] }],
  },
} as unknown as GraviewDocument;

describe("Activity in the one menu, as the seat may see the app", () => {
  it("lists no change to a record the seat may not see, not even as one that happened", async () => {
    const store = new Store({
      schema: shops,
      mutations: [ask],
      policy,
      snapshot: { nodes: [{ id: "shopper:bethan", kind: "shopper", label: "Bethan" }, { id: "shopper:freya", kind: "shopper", label: "Freya Davies" }] as never, edges: [] },
    });
    store.apply({ name: "ask", args: { shopperId: "shopper:bethan", label: "A test drive" } }, { author: bethan });
    store.apply({ name: "ask", args: { shopperId: "shopper:freya", label: "Finance on the Golf" } }, { author: freya });
    bar({ store: store as unknown as Store<AnySchema>, principal: bethan });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-activity"]')!.click());
    await settled(() => expect($('[data-testid="menu-activity"] [data-testid="diff-log"]')).not.toBeNull());
    const pane = $('[data-testid="menu-activity"]')!;
    expect(pane.textContent).toContain("A test drive");
    expect(pane.textContent).not.toMatch(/Freya|Finance|shopper:freya|cannot see/);
    expect(pane.querySelector('[data-testid="withheld-change"]')).toBeNull();
  });

  it("says a change part of which is kept from the seat by what it may see alone, never by its maker's words or name", async () => {
    const store = new Store({
      schema: shops,
      mutations: [ask],
      policy,
      snapshot: { nodes: [{ id: "shopper:bethan", kind: "shopper", label: "Bethan" }, { id: "shopper:freya", kind: "shopper", label: "Freya Davies" }] as never, edges: [] },
    });
    // One gesture: Bethan's enquiry, seen by her, then Freya's, kept from her; its words name Freya.
    store.applyAll(
      [
        { name: "ask", args: { shopperId: "shopper:bethan", label: "A test drive" } },
        { name: "ask", args: { shopperId: "shopper:freya", label: "Finance on the Golf" } },
      ],
      { author: clerk, intent: "Book the enquiries for Bethan and Freya Davies" },
    );
    bar({ store: store as unknown as Store<AnySchema>, principal: bethan });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-activity"]')!.click());
    await settled(() => expect($('[data-testid="menu-activity"] [data-testid="diff-log"]')).not.toBeNull());
    const pane = $('[data-testid="menu-activity"]')!;
    expect(pane.textContent).toContain("A test drive");
    expect(pane.textContent).not.toMatch(/Freya|Finance|Owen|Book the enquiries/);
  });

  it("counts and names in a digest of the app's own actor only what the seat may see", async () => {
    const store = new Store({
      schema: shops,
      mutations: [ask],
      policy: { ...policy, grants: [...policy.grants, { roles: ["actor"], mutations: ["ask"] }] },
      snapshot: { nodes: [{ id: "shopper:bethan", kind: "shopper", label: "Bethan" }, { id: "shopper:freya", kind: "shopper", label: "Freya Davies" }] as never, edges: [] },
    });
    const actor = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true, roles: ["actor"] } as const;
    store.apply({ name: "ask", args: { shopperId: "shopper:bethan", label: "A test drive" } }, { author: actor as never });
    store.applyAll(
      [
        { name: "ask", args: { shopperId: "shopper:bethan", label: "A paint quote" } },
        { name: "ask", args: { shopperId: "shopper:freya", label: "Finance on the Golf" } },
      ],
      { author: actor as never },
    );
    bar({ store: store as unknown as Store<AnySchema>, principal: bethan });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-activity"]')!.click());
    await settled(() => expect($('[data-testid="menu-activity"] [data-testid="diff-log"]')).not.toBeNull());
    const pane = $('[data-testid="menu-activity"]')!;
    // The change kept from Bethan in part is nobody's she may be told of, and folds into no count of the actor's.
    expect(pane.textContent).not.toMatch(/Freya|Finance|3 things/);
  });

  it("names no field a sight keeps from the seat", async () => {
    const compiled = compileDocument(tips);
    if (!compiled.ok) throw new Error("the tips document does not compile");
    const app = compiled.app as GraviewApp<AnySchema>;
    const staff: Principal = { kind: "human", id: "person:s", roles: ["staff"] };
    const pub: Principal = { kind: "human", id: "person:p", name: "P", roles: ["public"] };
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      ...(app.policy ? { policy: app.policy } : {}),
      snapshot: { nodes: [{ id: "person:s", kind: "person", title: "S" }, { id: "person:p", kind: "person", title: "P" }] as never, edges: [] },
    });
    store.apply({ name: "add-tip", args: { title: "Secret Merger Plan", votes: 1 } }, { author: staff });
    bar({ store, principal: pub });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-activity"]')).not.toBeNull());
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-activity"]')!.click());
    await settled(() => expect($('[data-testid="menu-activity"] h2')).not.toBeNull());
    // The change that set the kept field is served withheld, and so is not listed at all.
    const pane = $('[data-testid="menu-activity"]')!;
    expect(pane.textContent!.toLowerCase()).not.toMatch(/secret|merger|cannot see/);
    expect(pane.querySelector('[data-testid="menu-activity-empty"]')).not.toBeNull();
  });
});
