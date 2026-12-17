// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, z, type AnySchema } from "@graview/core";
import { registerDefaultViews } from "@graview/primitives";
import { createViews, useGoTo, ViewHereContext, type GoTo, type ViewComponent, type ViewHere } from "@graview/react/provider";
import { act, useContext } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PagesApp, useNavigate, VIEW_HERE, type NavigationHow, type PagesAppProps } from "../../src/index.js";

(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};

/**
 * THE ADDRESS KEEPS A VIEW'S OWN PLACE. The routed face lends the view
 * drawn as its page's own a string in the address (`?view.here=…`,
 * `ViewHereContext`): read on arrival, after Back and Forward and after a
 * reload, and written as a new entry or in place — under the route in the
 * fragment (`hash`), under the address bar, and in memory, where the host is
 * told. A view that writes on every keystroke is spaced, so no browser's
 * allowance of history writes is spent, and is still said what it asked at
 * once; what waits its turn is written before the face steps away and as
 * the page is hidden, and never onto an address it was not asked at. A page
 * that never asks has nothing written. What a worker view makes
 * of it is `@graview/guest`'s `a-worker-view-keeps-its-place-in-the-address`.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), stage: z.enum(["open", "done"]) }), plural: "Tasks" });
const app = defineApp({ name: "Errands", schema: createSchema([task]), mutations: [] });
const schema = app.schema as AnySchema;
const seed = { nodes: [{ id: "t1", kind: "task", label: "Buy stamps", stage: "open" }, { id: "t2", kind: "task", label: "Post the letter", stage: "done" }], edges: [] };

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const done of mounted.splice(0)) await done();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});
const settle = (ms = 20) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));

/** The face with a home of the app's own that reaches what the face lends its page's view. */
async function opened(given: Partial<PagesAppProps<AnySchema>> & { readonly at?: string; readonly first?: string } = {}) {
  const { at, first, ...props } = given;
  if (at !== undefined) window.history.replaceState(null, "", at);
  const lent: { here: ViewHere | null; go: GoTo | null; navigate: ReturnType<typeof useNavigate> | null } = { here: null, go: null, navigate: null };
  const views = registerDefaultViews(schema, createViews(schema));
  const Home: ViewComponent<AnySchema> = () => {
    lent.here = useContext(ViewHereContext);
    lent.go = useGoTo();
    lent.navigate = useNavigate();
    return <p data-testid="custom-home">{lent.here?.value ?? "nowhere"}</p>;
  };
  views.home?.(Home);
  if (first !== undefined) views.arrange?.({ first });
  const store = new Store<AnySchema>({ schema, mutations: [], snapshot: structuredClone(seed) as never });
  const told: [string, NavigationHow][] = [];
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const draw = (more: Partial<PagesAppProps<AnySchema>> = {}) =>
    act(async () => root.render(<PagesApp context={{ store, views }} onNavigate={(path, how) => told.push([path, how])} {...props} {...more} />));
  await draw();
  await settle();
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  mounted.push(done);
  const set = (value: string | undefined, how: "push" | "replace" = "push") => act(async () => lent.here!.set(value, how));
  return { host, lent, told, set, draw, done, home: () => host.querySelector('[data-testid="custom-home"]')?.textContent ?? null };
}

async function step(by: "back" | "forward") {
  await act(async () => {
    const popped = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    window.history[by]();
    await popped;
  });
  await settle();
}

/** The address's word for the view's place, under either routing. */
const inFragment = () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get(VIEW_HERE);
const inSearch = () => new URLSearchParams(window.location.search).get(VIEW_HERE);

describe.each([
  { routing: "the route in the fragment", props: { hash: true }, start: "/app.html", said: inFragment, link: "/app.html#/?view.here=members" },
  { routing: "the address bar", props: {}, start: "/", said: inSearch, link: "/?view.here=members" },
] as const)("a view's place under $routing", ({ props, start, said, link }) => {
  it("is none on arrival, and a page that never asks has nothing written", async () => {
    window.history.replaceState(null, "", start);
    const href = window.location.href;
    const entries = window.history.length;
    const { home } = await opened(props);
    expect(home()).toBe("nowhere");
    expect(window.location.href).toBe(href);
    expect(window.history.length).toBe(entries);
  });

  it("says what was set from the moment it is set, before the face has drawn again, and the address's once the page moves on", async () => {
    const { lent, home } = await opened({ ...props, at: start });
    const held = lent.here!;
    // Read at once, in the same turn, from what the view's host holds: not yet drawn, not yet what the address said a moment ago.
    await act(async () => {
      held.set("members", "push");
      expect(held.value).toBe("members");
      held.set("members|ada", "replace");
      expect(held.value).toBe("members|ada");
      held.set(undefined, "push");
      expect(held.value).toBeUndefined();
      held.set("fees", "push");
      expect(held.value).toBe("fees");
    });
    await settle();
    expect(said()).toBe("fees");
    expect(home()).toBe("fees");
    // And the address's once the page has moved on: after Back, what Back landed on.
    await step("back");
    expect(said()).toBeNull();
    expect(lent.here!.value).toBeUndefined();
    await step("forward");
    expect(lent.here!.value).toBe("fees");
  });

  it("is written as a new entry, and Back and Forward hand the earlier and the later one back", async () => {
    const { home, set } = await opened({ ...props, at: start });
    const entries = window.history.length;
    await set("members");
    expect(said()).toBe("members");
    expect(home()).toBe("members");
    expect(window.history.length).toBe(entries + 1);
    await set("detail:t1");
    expect(said()).toBe("detail:t1");
    expect(window.history.length).toBe(entries + 2);
    await step("back");
    expect(said()).toBe("members");
    expect(home()).toBe("members");
    await step("back");
    expect(said()).toBeNull();
    expect(home()).toBe("nowhere");
    await step("forward");
    expect(home()).toBe("members");
  });

  it("is written in place with no entry added", async () => {
    const { home, set } = await opened({ ...props, at: start });
    await set("members");
    const entries = window.history.length;
    await set("members q=st", "replace");
    await set("members q=stamps", "replace");
    expect(said()).toBe("members q=stamps");
    expect(home()).toBe("members q=stamps");
    expect(window.history.length).toBe(entries);
    // Back leaves the place written in place for the one before it.
    await step("back");
    expect(home()).toBe("nowhere");
  });

  it("asked for where the address stands already, adds no entry", async () => {
    const { set } = await opened({ ...props, at: start });
    await set("members");
    const entries = window.history.length;
    await set("members");
    expect(window.history.length).toBe(entries);
  });

  it("is taken out of the address by none", async () => {
    const { home, set } = await opened({ ...props, at: start });
    await set("members");
    await set(undefined);
    expect(said()).toBeNull();
    expect(window.location.href).not.toContain(VIEW_HERE);
    expect(home()).toBe("nowhere");
  });

  it("writes what waited before the page is left, by a link of the face's or the way a view goes, so Back finds what was last asked for", async () => {
    for (const leaves of ["by a link", "as a view goes"] as const) {
      const { host, lent, set, home, done } = await opened({ ...props, at: start });
      // More at once than the allowance: the last of it waits its turn.
      for (let typed = 1; typed <= 12; typed += 1) await set(`q=${"a".repeat(typed)}`, "replace");
      const last = `q=${"a".repeat(12)}`;
      expect(said()).not.toBe(last);
      if (leaves === "by a link") await act(async () => void (host.querySelector('a[href$="/tasks"]') as HTMLAnchorElement).click());
      else await act(async () => lent.go!.list("task"));
      await settle();
      expect(host.querySelector('[data-testid="custom-home"]')).toBeNull();
      await step("back");
      expect(said()).toBe(last);
      expect(home()).toBe(last);
      await done();
      mounted.length = 0;
    }
  });

  it.each(["by the host's bar", "by a path the host hands"] as const)("writes what waited before a host steers the face elsewhere %s, so Back finds what was last asked for", async (leaves) => {
    const steering = { go: { current: undefined as ((path: string) => void) | undefined }, at: () => {} };
    const { set, draw, home } = await opened({ ...props, at: start, steering });
    for (let typed = 1; typed <= 12; typed += 1) await set(`q=${"a".repeat(typed)}`, "replace");
    const last = `q=${"a".repeat(12)}`;
    expect(said()).not.toBe(last);
    if (leaves === "by the host's bar") await act(async () => steering.go.current!("/tasks"));
    else await draw({ path: "/tasks" });
    await settle();
    expect(home()).toBeNull();
    await step("back");
    expect(said()).toBe(last);
    expect(home()).toBe(last);
  });

  it("writes what waited as the page is hidden, so left for another site a moment after typing and gone back to, it opens on what was typed", async () => {
    const first = await opened({ ...props, at: start });
    for (let typed = 1; typed <= 12; typed += 1) await first.set(`q=${"a".repeat(typed)}`, "replace");
    const last = `q=${"a".repeat(12)}`;
    expect(said()).not.toBe(last);
    await act(async () => void window.dispatchEvent(new Event("pagehide")));
    expect(said()).toBe(last);
    await first.done();
    mounted.length = 0;
    const again = await opened(props);
    expect(again.home()).toBe(last);
  });

  it("comes back with a reload, and with a link somebody copied", async () => {
    const first = await opened({ ...props, at: start });
    await first.set("detail:t2");
    const address = window.location.href;
    // A reload: the page gone, and drawn again at the address it was at.
    await first.done();
    mounted.length = 0;
    const again = await opened(props);
    expect(window.location.href).toBe(address);
    expect(again.home()).toBe("detail:t2");
    await again.done();
    mounted.length = 0;
    const copied = await opened({ ...props, at: link });
    expect(copied.home()).toBe("members");
  });
});

describe("a view's place in the address", () => {
  it("is a word no field or relation of an app can be", () => {
    expect(VIEW_HERE).toBe("view.here");
    // Field and relation names are letters, digits and hyphens: a dot is in none.
    expect(/^[A-Za-z0-9-]+$/.test(VIEW_HERE)).toBe(false);
  });

  it("leaves the rest of the address's search as it was, and drops a section the view has moved on from", async () => {
    const { set, told } = await opened({ initialPath: "/?from=mail#top" });
    await set("members");
    expect(told.at(-1)).toEqual(["/?from=mail&view.here=members", "push"]);
    await set(undefined, "replace");
    expect(told.at(-1)).toEqual(["/?from=mail", "replace"]);
  });

  it("is still written after a Back that goes nowhere: a step that never moves the face leaves it free to write", async () => {
    const { lent, set, told } = await opened({ initialPath: "/" });
    // At the first entry there is nothing to go Back to: the router stays where it is.
    await act(async () => lent.navigate!(-1));
    await settle();
    await set("members");
    expect(told.at(-1)).toEqual(["/?view.here=members", "push"]);
  });

  it("tells a host that keeps its own history, and goes where the host's Back hands it", async () => {
    const { home, set, told, draw } = await opened({ initialPath: "/" });
    await set("members");
    expect(told).toEqual([["/?view.here=members", "push"]]);
    await set("members q=st", "replace");
    expect(told.at(-1)).toEqual(["/?view.here=members+q%3Dst", "replace"]);
    await draw({ path: "/" });
    await settle();
    expect(home()).toBe("nowhere");
    await draw({ path: "/?view.here=members" });
    await settle();
    expect(home()).toBe("members");
  });

  it("holds an arrival at the home where the app says it opens somewhere else", async () => {
    const plain = await opened({ initialPath: "/", first: "task" });
    // An app that opens on its tasks is taken there from the bare home…
    expect(plain.host.querySelector('[data-testid="custom-home"]')).toBeNull();
    await plain.done();
    mounted.length = 0;
    // …and stays on the home a link names a place in.
    const linked = await opened({ initialPath: "/?view.here=members", first: "task" });
    expect(linked.home()).toBe("members");
  });
});

describe("a view that writes its place on every keystroke", () => {
  const typed = (letters: number) => `q=${"a".repeat(letters)}`;

  it("is said what it asked at once, and its writes are spaced: a few at once, then one each half second", async () => {
    const { home, set } = await opened({ hash: true, at: "/app.html" });
    const written = vi.spyOn(window.history, "replaceState");
    const pushed = vi.spyOn(window.history, "pushState");
    const writes = () => written.mock.calls.length + pushed.mock.calls.length;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    for (let letters = 1; letters <= 40; letters += 1) await set(typed(letters), "replace");
    // What it asked for last is what it is drawn with, though the address is behind.
    expect(home()).toBe(typed(40));
    expect(writes()).toBe(8);
    expect(inFragment()).toBe(typed(8));
    // What waits has its turn half a second on, and not before.
    await act(async () => void vi.advanceTimersByTime(450));
    expect(writes()).toBe(8);
    await act(async () => void vi.advanceTimersByTime(100));
    expect(writes()).toBe(9);
    expect(inFragment()).toBe(typed(40));
    expect(home()).toBe(typed(40));
    // Half a minute of typing, a letter every tenth of a second: two writes a second, under Safari's hundred with room for the app's own steps.
    for (let letters = 1; letters <= 300; letters += 1) {
      await set(typed(letters % 30), "replace");
      await act(async () => void vi.advanceTimersByTime(100));
    }
    expect(writes()).toBeGreaterThanOrEqual(9 + 55);
    expect(writes()).toBeLessThanOrEqual(9 + 61);
    expect(pushed).not.toHaveBeenCalled();
  });

  it("written ahead of a step, spends past its allowance only so far: a view that goes somewhere on every write cannot spend a browser's count", async () => {
    const { set } = await opened({ hash: true, at: "/app.html" });
    const written = vi.spyOn(window.history, "replaceState");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    for (let round = 1; round <= 60; round += 1) {
      await set(typed(round), "replace");
      await act(async () => void window.dispatchEvent(new Event("pagehide")));
    }
    // The allowance, and as much again in debt: no more, however many steps were taken.
    expect(written.mock.calls.length).toBe(16);
    // And the debt is paid off before the next write has its turn.
    await act(async () => void vi.advanceTimersByTime(4_000));
    expect(written.mock.calls.length).toBe(16);
    await act(async () => void vi.advanceTimersByTime(600));
    expect(written.mock.calls.length).toBe(17);
    expect(inFragment()).toBe(typed(60));
  });

  it("writes nothing onto the entry Back lands on, with a write still waiting its turn", async () => {
    const { lent, set } = await opened({ hash: true, at: "/app.html" });
    await set("members");
    for (let letters = 1; letters <= 12; letters += 1) await set(`members ${typed(letters)}`, "replace");
    expect(inFragment()).not.toBe(`members ${typed(12)}`);
    await step("back");
    const landed = window.location.href;
    // Past the turn of what waited.
    await settle(700);
    expect(window.location.href).toBe(landed);
    expect(inFragment()).toBeNull();
    expect(lent.here?.value).toBeUndefined();
  });

  it.each([
    { routing: "the route in the fragment", props: { hash: true }, start: "/app.html", away: "/app.html#/tasks/t1" },
    { routing: "the address bar", props: {}, start: "/", away: "/tasks/t1" },
  ] as const)("asked at once while the face is still on its way to another page, writes nothing onto it, under $routing", async ({ props, start, away }) => {
    const { lent } = await opened({ ...props, at: start });
    const before = window.location.href;
    // A press that opens a record and asks for a place in the same breath: the step is taken, and the face is not drawn there yet.
    await act(async () => {
      lent.go!.record("t1");
      lent.here!.set("members", "push");
    });
    await settle();
    expect(window.location.pathname + window.location.hash).toBe(away);
    expect(new URLSearchParams(window.location.search).get(VIEW_HERE) ?? new URLSearchParams(window.location.hash.split("?")[1] ?? "").get(VIEW_HERE)).toBeNull();
    await step("back");
    // Back is the page the press was on, as it was.
    expect(window.location.href).toBe(before);
  });

  it("writes nothing onto an address it was not asked at: the window moved, and this face is not drawn there yet", async () => {
    const { set } = await opened({ hash: true, at: "/app.html" });
    for (let letters = 1; letters <= 12; letters += 1) await set(typed(letters), "replace");
    expect(inFragment()).not.toBe(typed(12));
    // Back or a host's own step moves the window before the router has drawn this face there; a write is still waiting.
    window.history.replaceState(window.history.state, "", "/app.html#/elsewhere");
    await settle(700);
    expect(window.location.hash).toBe("#/elsewhere");
  });
});
