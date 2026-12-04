// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z } from "@graview/core";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { mount, preload, type EmbedHandle, type EmbedOptions } from "../../src/index.js";
import { mount as mountPages, type PagesEmbedHandle, type PagesEmbedOptions } from "../../src/pages.js";
import { hashHref, openedInHash, pathInHash, standsAgainstWindow } from "../../src/routing.js";

(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};

/**
 * A PAGE THAT IS ONE FILE KEEPS THE ROUTE IN THE FRAGMENT (Graview HQ
 * feature:f-embed-hash-routing). Graview Cloud ships an app as one HTML
 * file, opened from disk or any static host, which answers one address
 * only. Memory routing boxed the one face (a 40 px margin where the hosted
 * page has 60 at 1280) and a reload lost the page. `routing: "hash"` stands
 * against the window as address routing does, and keeps the routed face's
 * path after the `#`: a link inside the app is `#/…`, each page is a step
 * Back undoes, a reload opens where the reader was, and nothing of the
 * address outside the fragment is touched.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "Errands", schema: createSchema([task]), mutations: [] });
const seed = { nodes: [{ id: "t1", kind: "task", label: "Buy stamps" }, { id: "t2", kind: "task", label: "Post the letter" }], edges: [] };

beforeAll(() => preload());

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const done of mounted.splice(0)) await done();
  window.history.replaceState(null, "", "/");
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

async function at(address: string, options: Partial<EmbedOptions> = {}) {
  window.history.replaceState(null, "", address);
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: EmbedHandle | undefined;
  await act(async () => {
    handle = mount(host, { app, seed, fonts: false, studio: false, routing: "hash", ...options } as EmbedOptions);
  });
  await act(async () => handle!.drawn());
  await settle();
  const done = async () => {
    await act(async () => handle!.unmount());
    host.remove();
  };
  mounted.push(done);
  return { host, handle: handle!, done };
}

const heading = (host: HTMLElement) => host.querySelector("[data-graview-page-title]")?.textContent?.trim();
const click = (element: Element | null) => act(async () => (element as HTMLElement).click());
async function back() {
  await act(async () => {
    const popped = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    window.history.back();
    await popped;
  });
  await settle();
}

describe("the route in the fragment", () => {
  it("is read and written as `#/path`, and only a fragment that is a path is one", () => {
    expect(hashHref("/tasks/t1")).toBe("#/tasks/t1");
    expect(hashHref("tasks")).toBe("#/tasks");
    window.history.replaceState(null, "", "/app.html#/tasks?filter=open");
    expect(pathInHash()).toBe("/tasks?filter=open");
    window.history.replaceState(null, "", "/app.html#overview=1");
    expect(pathInHash()).toBeUndefined();
  });

  it("opens where the fragment says, else writes the first page there in place", () => {
    window.history.replaceState(null, "", "/app.html#/tasks/t2");
    expect(openedInHash("/tasks")).toBe("/tasks/t2");
    window.history.replaceState(null, "", "/app.html");
    const length = window.history.length;
    expect(openedInHash("/tasks")).toBe("/tasks");
    expect(window.location.hash).toBe("#/tasks");
    expect(window.history.length).toBe(length);
    // A fragment that is no path is not left for the router to read as one.
    window.history.replaceState(null, "", "/app.html#overview=1");
    expect(openedInHash(undefined)).toBe("/");
    expect(window.location.hash).toBe("#/");
  });

  it("stands against the window as address routing does, and memory routing does not", () => {
    expect(standsAgainstWindow("hash")).toBe(true);
    expect(standsAgainstWindow("address")).toBe(true);
    expect(standsAgainstWindow("memory")).toBe(false);
    expect(standsAgainstWindow(undefined)).toBe(false);
  });
});

describe("a mount with routing: \"hash\"", () => {
  it("draws the one face against the window, not held to a box, as memory routing holds it", async () => {
    const hashed = await at("/app.html", { path: "/tasks" });
    const root = hashed.host.querySelector("[data-graview-embed]")!;
    expect(root.getAttribute("data-graview-embed")).toBe("pages");
    expect(root.hasAttribute("data-graview-one-face-box")).toBe(false);
    await hashed.done();
    mounted.splice(0);
    const boxed = await at("/app.html", { routing: "memory", path: "/tasks" });
    expect(boxed.host.querySelector("[data-graview-embed]")!.hasAttribute("data-graview-one-face-box")).toBe(true);
  });

  it("writes the host's first page into the fragment and touches nothing else of the address", async () => {
    const { host } = await at("/exports/errands.html?v=2", { path: "/tasks" });
    expect(heading(host)).toBe("Tasks");
    expect(window.location.hash).toBe("#/tasks");
    expect(window.location.pathname).toBe("/exports/errands.html");
    expect(window.location.search).toBe("?v=2");
  });

  it("draws every link in the app as `#/…`: a record's, and the bar's places and home", async () => {
    const { host } = await at("/app.html", { path: "/tasks" });
    expect(host.querySelector('a[href="#/tasks/t1"]')).not.toBeNull();
    const hrefs = [...host.querySelectorAll("a[href]")].map((link) => link.getAttribute("href")!);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href.startsWith("#/")).toBe(true);
  });

  it("pushes each page into the fragment, Back returns, and the host is told the path", async () => {
    const told: string[] = [];
    const { host } = await at("/app.html", { path: "/tasks", onNavigate: (path) => told.push(path) });
    const length = window.history.length;
    await click(host.querySelector('a[href="#/tasks/t1"]'));
    expect(window.location.hash).toBe("#/tasks/t1");
    expect(window.location.pathname).toBe("/app.html");
    expect(window.history.length).toBe(length + 1);
    expect(heading(host)).toBe("Buy stamps");
    expect(told).toEqual(["/tasks/t1"]);
    await back();
    expect(window.location.hash).toBe("#/tasks");
    expect(heading(host)).toBe("Tasks");
  });

  it("opens where the fragment says on a reload, whatever path the host first asked for", async () => {
    const first = await at("/app.html", { path: "/tasks" });
    await click(first.host.querySelector('a[href="#/tasks/t2"]'));
    expect(window.location.hash).toBe("#/tasks/t2");
    await first.done();
    mounted.splice(0);
    const again = await at(`${window.location.pathname}${window.location.hash}`, { path: "/tasks" });
    expect(heading(again.host)).toBe("Post the letter");
    expect(window.location.hash).toBe("#/tasks/t2");
  });

  it("follows the host's setPath into the fragment", async () => {
    const { host, handle } = await at("/app.html", { path: "/tasks" });
    await act(async () => handle.setPath("/tasks/t2"));
    await settle();
    expect(heading(host)).toBe("Post the letter");
    expect(window.location.hash).toBe("#/tasks/t2");
  });

  it("goes Forward again to the page Back left", async () => {
    const { host } = await at("/app.html", { path: "/tasks" });
    await click(host.querySelector('a[href="#/tasks/t1"]'));
    await back();
    expect(heading(host)).toBe("Tasks");
    await act(async () => {
      const popped = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      window.history.forward();
      await popped;
    });
    await settle();
    expect(window.location.hash).toBe("#/tasks/t1");
    expect(heading(host)).toBe("Buy stamps");
  });

  it("with the scene a face of its own, draws the page asked for while the scene was drawn, not the fragment's last", async () => {
    const { host, handle } = await at("/app.html", { sceneUnderPages: false, face: "pages", path: "/tasks" });
    expect(heading(host)).toBe("Tasks");
    await act(async () => handle.setFace("scene"));
    await act(async () => handle.drawn());
    await act(async () => handle.setPath("/tasks/t2"));
    await act(async () => handle.setFace("pages"));
    await act(async () => handle.drawn());
    await settle();
    expect(heading(host)).toBe("Post the letter");
    expect(window.location.hash).toBe("#/tasks/t2");
  });
});

describe("the pages alone with routing: \"hash\"", () => {
  it("opens where the fragment says and draws its links as `#/…`", async () => {
    window.history.replaceState(null, "", "/app.html#/tasks/t1");
    const host = document.createElement("div");
    document.body.appendChild(host);
    let handle: PagesEmbedHandle | undefined;
    await act(async () => {
      handle = mountPages(host, { app, seed, fonts: false, routing: "hash", sceneUnderPages: true } as PagesEmbedOptions);
    });
    await settle();
    mounted.push(async () => {
      await act(async () => handle!.unmount());
      host.remove();
    });
    expect(heading(host)).toBe("Buy stamps");
    expect(host.querySelector("[data-graview-embed]")!.hasAttribute("data-graview-one-face-box")).toBe(false);
    for (const link of host.querySelectorAll("a[href]")) expect(link.getAttribute("href")!.startsWith("#/")).toBe(true);
  });
});
