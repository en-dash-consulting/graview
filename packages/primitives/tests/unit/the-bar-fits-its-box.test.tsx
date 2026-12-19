// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { AppBar, BAR_FIND_FOLDS, TOOL, type BarFaces, type BarPlace } from "../../src/index.js";

/**
 * THE BAR FITS ITS BOX.
 *
 * graview.dev's landing page gives the garden a box about 650 px wide on a
 * 1440 desk, and on 0.1.17 the bar laid itself out as a desk's there: the
 * app's name crushed to a letter a line down the side and over the page
 * under it, the place cut to "W… ▾", and Find holding the room. The bar
 * reads its own width, never the screen's; the name breaks only between
 * words; Find is put away until it is asked for, then takes the row and
 * says its shortcut (Graview HQ feature:f-one-menu-as-drawn); and the
 * switch can be its marks alone, the words its names.
 *
 * What is measured — lines, widths, overlap — is measured in a browser
 * (`verify-chrome-quiet`, "the bar fits its box"); this holds what the bar
 * says and the rules it is drawn by.
 */
let host: HTMLDivElement | undefined;
afterEach(() => {
  host?.remove();
  host = undefined;
});

const places: readonly BarPlace[] = [
  { key: "home", label: "Home", path: "/", group: "home" },
  { key: "place:p", label: "What the room said about the budget and the county pilot", path: "/places/p", group: "pictures", kind: "k" },
];
const faces: BarFaces = {
  scene: { label: "Scene", current: false, go: () => undefined },
  pages: { label: "Pages", current: true, go: () => undefined },
};

function drawn(element: ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(element));
  return { root, at: host };
}

const sheet = (at: HTMLElement) => [...at.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");

describe("the bar's own rules", () => {
  it("lay the bar out by its own width — container queries on the bar, never the screen's", () => {
    const { root, at } = drawn(<AppBar brand={undefined} name="Farm Bureau POM Workshop" home={{ go: () => undefined, current: false }} faces={faces} places={places} current="place:p" reach={{}} tools={null} />);
    const css = sheet(at);
    expect(css).toMatch(/\.graview-bar\{[^}]*container:graview-bar\/inline-size/);
    expect(css).toMatch(/@container graview-bar \(max-width/);
    expect(css).not.toMatch(/@media[^{]*width/);
    act(() => root.unmount());
  });

  it("break the app's name only between words, on at most two lines, never letter by letter", () => {
    const { root, at } = drawn(<AppBar brand={undefined} name="Farm Bureau POM Workshop" home={{ go: () => undefined, current: false }} faces={faces} places={places} current="place:p" reach={{}} tools={null} />);
    const css = sheet(at);
    // The rules that drew "S e e d b e d" down the bar's side: a word broken anywhere, in a column held to a third of the bar.
    expect(css).not.toMatch(/anywhere[^}]*}[^{]*\.graview-bar-(name|home|app)/);
    expect(css).not.toMatch(/\.graview-bar-(home|app|app-name|name)\{[^}]*overflow-wrap:anywhere/);
    expect(css).not.toMatch(/\.graview-bar-app\{[^}]*max-width:3\d%/);
    expect(css).toMatch(/\.graview-bar-app-name\{[^}]*-webkit-line-clamp:2/);
    // The whole name is the way home's title, and its text.
    const home = at.querySelector('[data-testid="app-home"]')!;
    expect(home.getAttribute("title")).toMatch(/^Farm Bureau POM Workshop/);
    expect(at.querySelector('[data-testid="app-name"]')?.textContent).toBe("Farm Bureau POM Workshop");
    act(() => root.unmount());
  });

  it("give the place first, then the name; the place keeps room for its words, whole on hover", () => {
    const { root, at } = drawn(<AppBar brand={undefined} name="Farm Bureau POM Workshop" home={{ go: () => undefined, current: false }} faces={faces} places={places} current="place:p" reach={{}} tools={null} />);
    const css = sheet(at);
    const shrink = (rule: string) => Number(new RegExp(`\\.${rule}\\{[^}]*flex:[\\d.]+ ([\\d.]+)`).exec(css)?.[1]);
    expect(shrink("graview-bar-mid")).toBeGreaterThan(shrink("graview-bar-app"));
    // The scene and the pages are in the app menu now (Roadmap f-app-bar-calm): nothing of them stands on the row to give.
    expect(css).not.toContain(".graview-bar-faces");
    // The place keeps room for its words.
    expect(css).toMatch(/\.graview-bar-mid\[data-place\]\{min-width:\d+em;/);
    const open = at.querySelector('[data-testid="app-places-open"]')!;
    expect(open.getAttribute("title")).toBe("What the room said about the budget and the county pilot");
    act(() => root.unmount());
  });
});

describe("Find on the bar", () => {
  it("says its shortcut — ⌘K on a Mac, Ctrl K elsewhere — until the keyboard is in it or it holds words", () => {
    const platform = Object.getOwnPropertyDescriptor(Navigator.prototype, "platform");
    for (const [said, expected] of [
      ["MacIntel", "⌘K"],
      ["Win32", "Ctrl K"],
    ] as const) {
      Object.defineProperty(navigator, "platform", { value: said, configurable: true });
      const { root, at } = drawn(<AppBar brand={undefined} name="Seedbed" home={{ go: () => undefined, current: false }} faces={faces} places={places} current="home" reach={{}} tools={null} findBox={<input type="search" aria-label="Find anything" placeholder="Find…" />} />);
      const keys = at.querySelector('[data-testid="app-find-keys"]')!;
      expect(keys.textContent).toBe(expected);
      // Said for the eye: the box's own `aria-keyshortcuts` says it to the ear.
      expect(keys.getAttribute("aria-hidden")).toBe("true");
      // The box is the face's, in the bar's place for it.
      expect(at.querySelector('[data-testid="app-find"] input[type="search"]')).not.toBeNull();
      const css = sheet(at);
      expect(css).toContain(":is(:focus-within,:has(input:not(:placeholder-shown)))>.graview-bar-find-keys{display:none}");
      act(() => root.unmount());
      host?.remove();
    }
    if (platform) Object.defineProperty(Navigator.prototype, "platform", platform);
    delete (navigator as unknown as Record<string, unknown>)["platform"];
  });
});

describe("search in the bar, just left of the person's indicator (Graview HQ feature:f-search-box-beside-the-indicator)", () => {
  it("stands as a box where the bar has room, folds to a magnifier a tool's size below BAR_FIND_FOLDS, and opened takes the row: the app and its places step aside rather than the row growing", () => {
    const { root, at } = drawn(<AppBar brand={undefined} name="Seedbed" home={{ go: () => undefined, current: false }} faces={faces} places={places} current="home" reach={{}} tools={null} findBox={<input type="search" aria-label="Find anything" />} />);
    const css = sheet(at);
    expect(css).toMatch(/\.graview-bar-find\{[^}]*display:flex/);
    // One width, at rest and in use: the indicator beside it never moves as the keyboard comes and goes.
    expect(css).toMatch(/\.graview-bar-find\{[^}]*width:12rem;flex:0 0 auto/);
    expect(css).toContain(`@container graview-bar (max-width: ${BAR_FIND_FOLDS - 0.02}px){\n.graview-bar-find:not(:focus-within){display:none}\n.graview-bar-find-open{display:inline-flex}`);
    expect(css).toContain(".graview-bar[data-finding] :is(.graview-bar-app,.graview-bar-mid,.graview-bar-views,.graview-nav-side){display:none}");
    expect(css).toContain(".graview-bar[data-finding] .graview-bar-find{display:flex;flex:1 1 auto;width:auto;min-width:0}");
    // The magnifier: a tool's size, named, pressed across 44 by 44.
    const open = at.querySelector<HTMLButtonElement>('[data-testid="app-find-open"]')!;
    expect(open.getAttribute("aria-label")).toBe("Find");
    expect(parseFloat(open.style.height)).toBe(TOOL);
    expect(css).toMatch(/\.graview-bar-find-open::before\{[^}]*inset:-7px/);
    // Search and the indicator stand together, search first and the indicator last: nothing between them, nothing of the nav among them.
    const end = at.querySelector(".graview-bar-end")!;
    const order = [...end.querySelectorAll<HTMLElement>("[data-testid]")].map((one) => one.dataset["testid"]).filter((id) => ["app-find-open", "app-find", "app-menu-open"].includes(id!));
    expect(order).toEqual(["app-find-open", "app-find", "app-menu-open"]);
    expect(end.querySelector("[data-place-path], [data-testid=app-places-open], [data-testid=app-home]")).toBeNull();
    expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(false);
    act(() => root.unmount());
  });
});
