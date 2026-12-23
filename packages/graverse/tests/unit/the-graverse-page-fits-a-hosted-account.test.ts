// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppAddress, DescribedApp, EverywhereEvent, UniverseDescription } from "@graview/hub/runtime";
import { HUB_UNREACHED, hubClient, mountGraverse, type Graverse, type GraverseClient, type GraverseOptions } from "../../src/index.js";

/*
 * THE GRAVERSE PAGE ON A HOSTED ACCOUNT (Graview HQ
 * feature:f-graverse-page-hosted-options): a host that is not the local hub
 * leaves out the apps on this machine and what is kept across apps, follows
 * describe to the end, files apps in its own folders, says its own words and
 * puts its own controls beside the find box; and a page mounted with none of
 * it is the page the local hub serves.
 */

const PAGE = 8;

function app(i: number, folder?: string): DescribedApp {
  const address = `@acme/app-${String(i).padStart(2, "0")}` as AppAddress;
  return {
    app: { address, name: `App ${String(i).padStart(2, "0")}`, url: `/${address}/`, space: "acme" },
    state: "ready",
    host: folder === undefined ? { kind: "local", checkouts: [] } : ({ kind: "cloud", workspace: "acme", workspaceName: "Acme", folder, role: "owner", archived: false, visibility: "private" } as unknown as DescribedApp["host"]),
  };
}

const facts = (n: number) => ({ seen: ["note"], counts: { note: n }, changedByKind: {}, unlinked: 0, store: "live" as const });

/** A host that answers describe as the hub does: every app at once, facts for `PAGE` of them a call, a cursor for the rest. */
function fakeHost(apps: readonly DescribedApp[], answer: Partial<GraverseClient> = {}) {
  const asked: string[] = [];
  const describeOf = (from: number): UniverseDescription => {
    const upTo = Math.min(apps.length, from + PAGE);
    const rest = apps.slice(upTo).map((one) => one.app.address);
    return {
      apps: apps.map((one, i) => (i >= from && i < upTo ? { ...one, facts: facts(i + 1) } : one)),
      spaces: [{ space: "acme", apps: apps.length }],
      overlap: [],
      starts: [],
      noFactsYet: rest,
      slow: [],
      ...(rest.length > 0 ? { next: `from:${upTo}` } : {}),
      said: "",
    };
  };
  const client: GraverseClient = {
    async describe(options = {}) {
      asked.push(`describe${options.after ? ` ${options.after}` : ""}`);
      return describeOf(options.after ? Number(options.after.slice(5)) : 0);
    },
    async cloud() {
      asked.push("cloud");
      return { refused: "not here" };
    },
    async *find(query) {
      asked.push(`find ${query}`);
      const group = { app: apps[0]!.app, total: 1, hits: [{ kind: "note", id: "n1", label: `A ${query}`, url: `${apps[0]!.app.url}notes/n1`, why: [] }] };
      yield { type: "app", group } as unknown as EverywhereEvent;
      yield { type: "done", answer: { groups: [group], said: "" } } as unknown as EverywhereEvent;
    },
    async apps() {
      asked.push("apps");
      return { apps: [] };
    },
    async look() {
      asked.push("look");
      return { refused: "no" };
    },
    async add() {
      asked.push("add");
      return { ok: false, said: "no" };
    },
    async remove() {
      asked.push("remove");
      return { ok: false, said: "no" };
    },
    async use() {
      asked.push("use");
      return { ok: false, said: "no" };
    },
    async *scan() {
      asked.push("scan");
    },
    async graverse(tool) {
      asked.push(`graverse ${tool}`);
      return { refused: "no" };
    },
    ...answer,
  };
  return { client, asked };
}

let mounted: Graverse | null = null;
async function mount(options: GraverseOptions): Promise<HTMLElement> {
  const root = document.createElement("div");
  document.body.append(root);
  mounted = mountGraverse(root, { space: false, today: "2026-12-16T12:00:00.000Z", ...options });
  await mounted.ready;
  // The lazy panels (./kept, ./manage) settle after the page does.
  await new Promise((done) => setTimeout(done, 30));
  return root;
}

async function findIn(root: HTMLElement, query: string): Promise<void> {
  const input = root.querySelector<HTMLInputElement>("#gv-q")!;
  input.value = query;
  input.form!.dispatchEvent(new Event("submit", { cancelable: true }));
  await new Promise((done) => setTimeout(done, 30));
}

afterEach(() => {
  mounted?.destroy();
  mounted = null;
  document.body.innerHTML = "";
  // The universe the local hub's page keeps for next time (Graview HQ feature:f-graverse-legible) is each test's own.
  window.localStorage.clear();
});

describe("the Graverse page mounted with no hosted options is the local hub's", () => {
  it("draws the apps on this machine and what is kept, and asks for what is kept", async () => {
    const { client, asked } = fakeHost([app(1), app(2)]);
    const root = await mount({ client });
    expect(root.querySelector("[data-testid=manage]")).not.toBeNull();
    expect(root.querySelector("#gv-manage-h")?.textContent).toBe("Apps on this machine");
    expect(root.querySelector("[data-testid=kept]")).not.toBeNull();
    await vi.waitFor(() => expect(asked).toContain("graverse graverse_kept"));
    expect(root.querySelector("[data-testid=host-controls]")).toBeNull();
    await findIn(root, "lamp");
    expect(root.querySelector("[data-testid=save-search]")).not.toBeNull();
    expect(root.querySelector("[data-testid=bookmark]")).not.toBeNull();
    expect(root.querySelector("[data-testid=choose]")).not.toBeNull();
  });

  it("says the hub's words while it asks and when no app is registered", async () => {
    const { client } = fakeHost([], { describe: () => new Promise(() => {}) });
    const root = document.createElement("div");
    document.body.append(root);
    mounted = mountGraverse(root, { client, space: false });
    expect(root.querySelector(".gv-said")?.textContent).toBe("Asking the hub for every app…");
    mounted.destroy();
    const empty = await mount({ client: fakeHost([]).client });
    expect(empty.querySelector(".gv-listed .gv-said")?.innerHTML).toContain("<code>graview hub add &lt;folder&gt;</code>");
  });

  it("names `graview hub status` when the hub cannot be reached", async () => {
    const unreached = hubClient("", async () => {
      throw new TypeError("down");
    });
    // Said as one that may pass: the page keeps what it drew through it.
    expect(await unreached.describe()).toEqual({ refused: HUB_UNREACHED, passing: true });
    expect(HUB_UNREACHED).toContain("graview hub status");
  });
});

describe("a hosted account's Graverse page", () => {
  it("leaves out the apps on this machine and asks nothing of them, even with no app at all", async () => {
    const { client, asked } = fakeHost([]);
    const root = await mount({ client, manage: false });
    expect(root.querySelector("[data-testid=manage]")).toBeNull();
    expect(root.textContent).not.toContain("Apps on this machine");
    expect(asked.filter((one) => ["apps", "look", "add", "remove", "use", "scan"].includes(one))).toEqual([]);
  });

  it("leaves out what is kept across apps, Save this search, Bookmark and Choose, and calls no Graverse tool", async () => {
    const { client, asked } = fakeHost([app(1), app(2)]);
    const root = await mount({ client, kept: false });
    expect(root.querySelector("[data-testid=kept]")).toBeNull();
    expect(root.querySelector("[data-testid=manage]")).not.toBeNull();
    await findIn(root, "lamp");
    expect(root.querySelectorAll(".gv-hit").length).toBe(1);
    expect(root.querySelector("[data-testid=save-search]")).toBeNull();
    expect(root.querySelector("[data-testid=bookmark]")).toBeNull();
    expect(root.querySelector("[data-testid=choose]")).toBeNull();
    expect(root.textContent).not.toContain("Kept across apps");
    expect(asked.some((one) => one.startsWith("graverse "))).toBe(false);
  });

  it("follows describe's `after` to the end, so every one of 60 apps has its count", async () => {
    const apps = Array.from({ length: 60 }, (_, i) => app(i + 1));
    const { client, asked } = fakeHost(apps);
    const root = await mount({ client });
    expect(asked.filter((one) => one.startsWith("describe"))).toHaveLength(Math.ceil(60 / PAGE));
    const counts = [...root.querySelectorAll(".gv-row.app .n")].map((one) => one.textContent);
    expect(counts).toHaveLength(60);
    expect(counts.every((one) => /^\d+$/.test(one ?? ""))).toBe(true);
    expect(root.querySelector("[data-testid=uncounted]")).toBeNull();
  });

  it("past its cap says how many apps are not counted yet, and counts the rest at a press", async () => {
    const apps = Array.from({ length: 60 }, (_, i) => app(i + 1));
    const { client, asked } = fakeHost(apps);
    const root = await mount({ client, describeCalls: 2 });
    expect(asked.filter((one) => one.startsWith("describe"))).toHaveLength(3);
    expect(root.querySelector("[data-testid=uncounted]")?.textContent).toBe(`${60 - 3 * PAGE} apps not counted yet.`);
    root.querySelector<HTMLButtonElement>("[data-testid=count-the-rest]")!.click();
    await new Promise((done) => setTimeout(done, 30));
    expect(root.querySelector("[data-testid=uncounted]")?.textContent).toBe(`${60 - 5 * PAGE} apps not counted yet.`);
    root.querySelector<HTMLButtonElement>("[data-testid=count-the-rest]")!.click();
    await new Promise((done) => setTimeout(done, 30));
    expect(root.querySelector("[data-testid=uncounted]")?.textContent).toBe(`${60 - 7 * PAGE} apps not counted yet.`);
    root.querySelector<HTMLButtonElement>("[data-testid=count-the-rest]")!.click();
    await new Promise((done) => setTimeout(done, 30));
    expect(root.querySelector("[data-testid=uncounted]")).toBeNull();
    expect([...root.querySelectorAll(".gv-row.app .n")].every((one) => /^\d+$/.test(one.textContent ?? ""))).toBe(true);
    expect(asked.filter((one) => one.startsWith("describe"))).toHaveLength(Math.ceil(60 / PAGE));
  });

  it("counts the rest once however often it is pressed, and a reload meanwhile wins over it", async () => {
    let apps = Array.from({ length: 24 }, (_, i) => app(i + 1));
    let release: () => void = () => {};
    const held = new Promise<void>((done) => (release = done));
    const { client, asked } = fakeHost(apps, {
      async describe(options = {}) {
        // The count's call is held until the reload has come and gone.
        if (options.after === "from:16") {
          asked.push("describe held");
          await held;
        }
        return fakeHost(apps).client.describe(options);
      },
      async apps() {
        return { apps: apps.map((one) => ({ address: one.app.address, name: one.app.name, checkouts: [{ path: `/apps/${one.app.address}`, current: true }] })) as never };
      },
      async remove(target) {
        apps = apps.filter((one) => `/apps/${one.app.address}` !== (target as { path: string }).path);
        return { ok: true, said: "Removed." };
      },
    });
    const root = await mount({ client, describeCalls: 1, kept: false });
    expect(root.querySelector("[data-testid=uncounted]")?.textContent).toBe("8 apps not counted yet.");
    root.querySelector<HTMLButtonElement>("[data-testid=count-the-rest]")!.click();
    await new Promise((done) => setTimeout(done, 10));
    const counting = root.querySelector<HTMLButtonElement>("[data-testid=count-the-rest]")!;
    expect(counting.textContent).toBe("Counting…");
    counting.click();
    root.querySelector<HTMLButtonElement>(".gv-row.app")!.click();
    root.querySelector<HTMLButtonElement>("[data-testid=count-the-rest]")!.click();
    await new Promise((done) => setTimeout(done, 10));
    expect(asked.filter((one) => one === "describe held")).toHaveLength(1);
    // A reload while the count is out: the last app removed from the page.
    root.querySelector<HTMLButtonElement>("[data-key=manage-toggle]")!.click();
    const remove = await vi.waitFor(() => {
      const button = root.querySelector<HTMLButtonElement>(`[data-key="remove:/apps/@acme/app-24"]`);
      if (!button) throw new Error("the apps on this machine are not drawn yet");
      return button;
    });
    remove.click();
    await vi.waitFor(() => expect(root.querySelectorAll(".gv-row.app")).toHaveLength(23));
    release();
    await new Promise((done) => setTimeout(done, 30));
    // The count answered after the reload: it commits nothing, and the removed app stays gone.
    expect(root.querySelectorAll(".gv-row.app")).toHaveLength(23);
    expect(root.textContent).not.toContain("App 24");
    expect(root.querySelector("[data-testid=count-the-rest]")?.textContent).toBe("Count the rest");
  });

  it("stops following a host that hands back the cursor it was given", async () => {
    const { client, asked } = fakeHost([app(1)], {
      describe: async () => {
        asked.push("describe");
        return { apps: [app(1)], spaces: [], overlap: [], starts: [], noFactsYet: [app(1).app.address], slow: [], next: "same", said: "" };
      },
    });
    await mount({ client });
    expect(asked.filter((one) => one === "describe")).toHaveLength(2);
  });

  it("groups apps under the folder the host files each in, keeping each app's own name", async () => {
    const { client } = fakeHost([app(1, "Clients"), app(2), app(3, "Clients"), app(4, "Archive")]);
    const root = await mount({ client, manage: false, kept: false });
    const folders = [...root.querySelectorAll("[data-testid=folder]")].map((one) => ({
      folder: one.querySelector(".gv-folder-name")?.textContent,
      apps: [...one.querySelectorAll(".gv-row.app .t")].map((row) => row.textContent),
    }));
    expect(folders).toEqual([
      { folder: "Archive", apps: ["App 04"] },
      { folder: "Clients", apps: ["App 01", "App 03"] },
    ]);
    // An app in no folder stands in its space as before; the folder switch stays the local hub's.
    expect(root.querySelector(".gv-index > .gv-list .gv-row.app:not(.in-folder) .t")?.textContent).toBe("App 02");
    expect(root.querySelector<HTMLElement>(".gv-names")!.hidden).toBe(true);
  });

  it("says the host's words for loading, no apps and unreachable, as text, in place of the hub's", async () => {
    const words = { loading: "Reading your workspaces…", empty: "No apps yet. Make one from <Home>.", unreachable: "Graview Cloud could not be reached." };
    const root = document.createElement("div");
    document.body.append(root);
    mounted = mountGraverse(root, { client: fakeHost([], { describe: () => new Promise(() => {}) }).client, space: false, words });
    expect(root.querySelector(".gv-said")?.textContent).toBe(words.loading);
    mounted.destroy();
    const empty = await mount({ client: fakeHost([]).client, manage: false, words });
    expect(empty.querySelector(".gv-listed .gv-said")?.textContent).toBe(words.empty);
    expect(empty.textContent).not.toContain("graview hub");
    mounted!.destroy();
    // The page's own client says the host's words when nothing answers.
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new TypeError("down");
    };
    try {
      const down = await mount({ manage: false, kept: false, words });
      expect(down.querySelector(".gv-listed .gv-said")?.textContent).toBe(words.unreachable);
      expect(down.querySelector(".gv")?.getAttribute("data-graverse")).toBe("refused");
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(await hubClient("", async () => Promise.reject(new TypeError("down")), { unreachable: words.unreachable }).describe()).toEqual({ refused: words.unreachable, passing: true });
  });

  it("puts the host's controls in their slot after the find box, kept across every drawing of the index", async () => {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.textContent = "Show public apps";
    let pressed = 0;
    toggle.addEventListener("click", () => pressed++);
    const { client } = fakeHost([app(1), app(2)]);
    const root = await mount({ client, controls: toggle });
    const slot = root.querySelector("[data-testid=host-controls]")!;
    expect(slot.previousElementSibling?.classList.contains("gv-find")).toBe(true);
    expect(slot.firstElementChild).toBe(toggle);
    await findIn(root, "lamp");
    await findIn(root, "");
    expect(root.querySelector("[data-testid=host-controls] > button")).toBe(toggle);
    toggle.click();
    expect(pressed).toBe(1);
  });
});

describe("the Graverse page's outline", () => {
  it("goes h1, h2, h3, and its hint sits in a landmark of its own wherever a host mounts it", async () => {
    const { client } = fakeHost([app(1), app(2)]);
    const root = await mount({ client });
    const levels = [...root.querySelectorAll("h1, h2, h3, h4")].map((one) => Number(one.tagName.slice(1)));
    levels.forEach((level, i) => expect(level - (i === 0 ? 0 : levels[i - 1]!)).toBeLessThanOrEqual(1));
    expect(root.querySelector(".gv-index > h2")?.textContent).toBe("Every app");
    const hint = root.querySelector(".gv-hint")!;
    expect(hint.tagName).toBe("SECTION");
    expect(hint.getAttribute("aria-label")).toBeTruthy();
  });
});

/*
 * THE PERSON'S INDICATOR, FREE-STANDING AT THE TOP RIGHT (Graview HQ
 * feature:f-one-menu-as-drawn): the same indicator (shape B's tile alone) every
 * app's bar opens its menu with, its tile holding the person the host names,
 * pressed as the host says; with no host, the tile empty.
 */
describe("the Graverse page stands the person's indicator at its top right", () => {
  it("draws the indicator alone, with an empty tile, on the local hub", async () => {
    const { client } = fakeHost([app(1)]);
    const root = await mount({ client });
    const indicator = root.querySelector<HTMLElement>("[data-testid=person-indicator]")!;
    expect(indicator.tagName).toBe("SPAN");
    expect(indicator.getAttribute("aria-label")).toBe("Graview");
    expect(indicator.querySelector("svg[data-graview-indicator]")).not.toBeNull();
    expect(indicator.querySelector("svg text, svg image")).toBeNull();
  });

  it("holds the host's person — their initials, or their picture — and opens what the host opens from it", async () => {
    const { client } = fakeHost([app(1)]);
    const opened: HTMLElement[] = [];
    const root = await mount({ client, person: { name: "Nora Quinn", onOpen: (at) => opened.push(at) } });
    const indicator = root.querySelector<HTMLButtonElement>("button[data-testid=person-indicator]")!;
    expect(indicator.getAttribute("aria-label")).toBe("Nora Quinn — menu");
    expect(indicator.querySelector("svg text")?.textContent).toBe("NQ"); // Both initials, as the bar's indicator holds them.
    indicator.click();
    expect(opened).toEqual([indicator]);
    mounted?.destroy();
    document.body.innerHTML = "";
    const pictured = await mount({ client, person: { name: "Nora", picture: "/me.png", href: "/account" } });
    const link = pictured.querySelector<HTMLAnchorElement>("a[data-testid=person-indicator]")!;
    expect(link.getAttribute("href")).toBe("/account");
    expect(link.querySelector("svg image")?.getAttribute("href")).toBe("/me.png");
    // The initials under the picture: where it loads it covers them, where it is refused they still say the person.
    expect(link.querySelector("svg text")?.textContent).toBe("N");
  });
});

describe("the Graverse page under a host's bar (Graview HQ feature:f-host-pages-wear-the-bar)", () => {
  it("hands the host the place at its top and draws no head or indicator of its own, the breadcrumb under it", async () => {
    const { client } = fakeHost([app(1), app(2)]);
    const taken = vi.fn();
    const root = await mount({
      client,
      person: { name: "Ada Lovelace" },
      bar: (at) => {
        at.innerHTML = `<header><h1>Graverse</h1></header>`;
        return { destroy: taken };
      },
    });
    const bar = root.querySelector<HTMLElement>(".gv-bar")!;
    expect(root.querySelectorAll("h1")).toHaveLength(1);
    expect(bar.querySelector("h1")!.textContent).toBe("Graverse");
    expect(root.querySelector(".gv-mark")).toBeNull();
    expect(root.querySelector("[data-testid=person-indicator]")).toBeNull();
    expect(root.querySelectorAll("header")).toHaveLength(1);
    expect(root.querySelector(".gv-crumbs li")).not.toBeNull();
    // Before the page's own controls, so the keyboard reaches it first.
    expect(bar.compareDocumentPosition(root.querySelector("#gv-q")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    mounted!.destroy();
    mounted = null;
    await Promise.resolve();
    expect(taken).toHaveBeenCalledOnce();
  });

  it("leaves Escape pressed in the bar to the bar, and answers it anywhere else", async () => {
    const { client } = fakeHost([app(1)]);
    const root = await mount({ client, bar: (at) => ((at.innerHTML = `<button>Menu</button>`), { destroy: () => undefined }) });
    root.querySelector<HTMLElement>("[data-key^='app:']")!.click();
    const steps = () => root.querySelectorAll(".gv-crumbs li").length;
    const atTheApp = steps();
    const escape = (at: Element) => at.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    escape(root.querySelector(".gv-bar button")!);
    expect(steps()).toBe(atTheApp);
    escape(document.body);
    expect(steps()).toBe(atTheApp - 1);
  });

  it("finds on / pressed in a bar that left it unanswered", async () => {
    const { client } = fakeHost([app(1)]);
    const root = await mount({ client, bar: (at) => ((at.innerHTML = `<button>Menu</button>`), { destroy: () => undefined }) });
    root.querySelector(".gv-bar button")!.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(root.querySelector("#gv-q"));
  });

  it.each([
    ["could not be fetched", () => Promise.reject(new Error("offline"))],
    ["threw as it was asked for", () => { throw new Error("no"); }],
  ])("stands whole, under its own head, where the bar %s", async (_, bar) => {
    const { client } = fakeHost([app(1)]);
    const root = await mount({ client, bar });
    expect([...root.querySelectorAll("h1")].map((one) => one.textContent)).toEqual(["Graverse"]);
    expect(root.querySelectorAll("[data-testid=person-indicator]")).toHaveLength(1);
    expect(root.querySelector(".gv")!.getAttribute("data-graverse")).toBe("ready");
    expect(root.querySelector("[data-key^='app:']")).not.toBeNull();
  });

  it("given none, draws the head and the indicator it drew", async () => {
    const { client } = fakeHost([app(1)]);
    const root = await mount({ client });
    expect(root.querySelector("header.gv-top h1.gv-mark")!.textContent).toBe("Graverse");
    expect(root.querySelector(".gv-you [data-testid=person-indicator]")).not.toBeNull();
    expect(root.querySelector(".gv-bar")).toBeNull();
    expect(root.querySelector(".gv")!.classList.contains("barred")).toBe(false);
  });
});
