// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";
import { talkCountsOf, talkOffered } from "../../src/talk-door.js";
import { dockWidthFor, lightCss } from "../../src/talk-light.js";

/*
 * TALK, DOCKED BESIDE THE FACE (Graview HQ feature:f-talk-to-the-app).
 * Offered where chat is on and the app has a room — its own or its host's
 * (`talk`); opened from the bar as a complementary landmark that lists
 * every conversation the seat may read; a conversation chosen lights the
 * records it touched; a record's page lists the threads elsewhere that
 * named it; the one composer guesses where words go. Never offered with
 * chat off, or with no room and no talk.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const roomy = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { household: { title: "Household" }, "task-talk": { title: "Comments", about: "task" }, keepers: { title: "Keepers", read: ["keeper"] } },
  // Keepers may do everything: the app's owners, who answer what is said to them.
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] },
});
const bare = defineApp({ name: "bare", schema: createSchema([task, person]), mutations: [] });
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora", roles: ["member", "keeper"] };
const SNAPSHOT = {
  nodes: [
    { id: "t-van", kind: "task", label: "Book the van" },
    { id: "t-deposit", kind: "task", label: "Pay the deposit" },
    { id: "t-keys", kind: "task", label: "Hand back the keys" },
    { id: "t-paint", kind: "task", label: "Touch up the paint" },
    { id: "p-sam", kind: "person", label: "Sam" },
    { id: "p-nora", kind: "person", label: "Nora" },
  ],
  edges: [],
};

function open(app: typeof roomy | typeof bare, options: { readonly chat?: boolean; readonly talk?: boolean } = {}) {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    ...(app.policy ? { policy: app.policy } : {}),
    now: () => `2026-11-26T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: SNAPSHOT as never,
    ...(options.chat === false ? { chat: false } : {}),
    ...(options.talk ? { talk: true } : {}),
  });
  return store;
}

/** Nora's words: on the van, naming the deposit and the keys; in the household; and in a room Sam may not read, naming the paint. */
function said(store: Store<AnySchema>) {
  store.apply({ name: "post-message", args: { room: "task-talk", about: "t-van", body: "Booked. Then @Pay the deposit and @Hand back the keys." } }, { author: nora });
  store.apply({ name: "post-message", args: { room: "household", body: "Bins go out tonight." } }, { author: nora });
  store.apply({ name: "post-message", args: { room: "keepers", body: "Only keepers: @Touch up the paint first." } }, { author: nora });
  return store;
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
};
async function draw(store: Store<AnySchema>, path: string, principal: Principal = sam): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal }} initialPath={path} />));
  await settle();
  return host;
}
const press = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => (el as HTMLElement).click());
  await settle();
};

describe("whether Talk is offered", () => {
  it("is offered where chat is on and the app has a room, its own or its host's", () => {
    expect(talkOffered(open(roomy))).toBe(true);
    expect(talkOffered(open(roomy, { chat: false }))).toBe(false);
    expect(talkOffered(open(bare))).toBe(false);
    expect(talkOffered(open(bare, { talk: true }))).toBe(true);
    expect(talkOffered(open(bare, { talk: true, chat: false }))).toBe(false);
  });

  it("puts no Talk on the bar with chat off, nor where there is no room and no talk", async () => {
    expect((await draw(said(open(roomy)), "/tasks")).querySelector('[data-testid="talk-open"]')).not.toBeNull();
    await act(async () => root?.unmount());
    expect((await draw(open(roomy, { chat: false }), "/tasks")).querySelector('[data-testid="talk-open"]')).toBeNull();
    await act(async () => root?.unmount());
    expect((await draw(open(bare), "/tasks")).querySelector('[data-testid="talk-open"]')).toBeNull();
  });
});

describe("the panel", () => {
  it("is a complementary landmark that lists what the seat may read, and Escape closes it back to Talk", async () => {
    const face = await draw(said(open(roomy)), "/tasks");
    await press(face.querySelector('[data-testid="talk-open"]'));
    const panel = document.querySelector('[data-testid="talk-panel"]')!;
    expect(panel.tagName).toBe("ASIDE");
    expect(document.getElementById(panel.getAttribute("aria-labelledby")!)?.textContent).toBe("Talk");
    expect(panel.contains(document.activeElement)).toBe(true);
    const keys = [...panel.querySelectorAll('[data-testid="talk-conversation"]')].map((one) => one.getAttribute("data-key"));
    // Sam is no keeper: the keepers' room is not his to read.
    expect(keys.sort()).toEqual(["household", "task-talk@t-van"]);
    await act(async () => panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await settle();
    expect(document.querySelector('[data-testid="talk-panel"]')).toBeNull();
    expect(document.activeElement?.getAttribute("data-testid")).toBe("talk-open");
  });

  it("lights what a chosen conversation touched, and only that", async () => {
    const face = await draw(said(open(roomy)), "/tasks");
    await press(face.querySelector('[data-testid="talk-open"]'));
    await press(document.querySelector('[data-testid="talk-conversation"][data-key="task-talk@t-van"]'));
    const light = document.querySelector("[data-graview-talk-light]")!;
    expect(light.getAttribute("data-graview-talk-light")).toBe("3");
    for (const id of ["t-van", "t-deposit", "t-keys"]) expect(light.textContent).toContain(`[data-graview-building="${id}"]`);
    expect(light.textContent).not.toContain("t-paint");
    expect(document.querySelector('[data-testid="talk-touched"]')?.textContent).toMatch(/^Touches Book the van, Pay the deposit and 1 more/);
    await press(document.querySelector('[data-testid="talk-back"]'));
    expect(document.querySelector("[data-graview-talk-light]")?.getAttribute("data-graview-talk-light")).toBe("0");
  });

  it("guesses where words go, and grays a way the seat cannot use with why", async () => {
    const face = await draw(said(open(roomy, { talk: true })), "/tasks");
    await press(face.querySelector('[data-testid="talk-open"]'));
    const field = document.querySelector<HTMLTextAreaElement>('[data-testid="talk-field"]')!;
    const type = async (words: string) => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      await act(async () => {
        set.call(field, words);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    const pressed = () => document.querySelector('[data-testid^="talk-way-"][aria-pressed="true"]')?.getAttribute("data-testid");
    await type("This button does nothing");
    expect(pressed()).toBe("talk-way-owners");
    await type("@Nora did you see the van?");
    expect(pressed()).toBe("talk-way-people");
    // No AI is lent this page: asking it is grayed, and says why.
    expect(document.querySelector('[data-testid="talk-way-ai"]')?.getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector('[data-testid="talk-why-ai"]')?.textContent).toMatch(/no AI/);
    // One tap sends it to the owners instead.
    await press(document.querySelector('[data-testid="talk-way-owners"]'));
    expect(pressed()).toBe("talk-way-owners");
  });
});

describe("a conversation with the owners", () => {
  it("is answered from the panel's composer as a reply, so whoever asked sees the answer", async () => {
    const store = said(open(roomy, { talk: true }));
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a field for the van's plate.", intent: "request" } }, { author: sam });
    const face = await draw(store, "/tasks", nora);
    await press(face.querySelector('[data-testid="talk-open"]'));
    await press(document.querySelector('[data-testid="talk-conversation"][data-key="owners"]'));
    const field = document.querySelector<HTMLTextAreaElement>('[data-testid="talk-field"]')!;
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    await act(async () => {
      set.call(field, "Added it, see the task page.");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.querySelector('[data-testid="talk-way-owners"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await settle();
    expect(document.querySelector('[data-testid="talk-said"]')?.textContent).toMatch(/^Answered in /);
    const seenBySam = store.seenBy(sam).graph.nodesOfKind("message" as never) as unknown as readonly { readonly body: string; readonly replyTo?: string }[];
    expect(seenBySam.find((one) => one.body === "Added it, see the task page.")?.replyTo).toBeDefined();
  });
});

describe("a request the host marked", () => {
  it("draws where it stands to whoever asked and to the owners, and never a message the host held back", async () => {
    const store = said(open(roomy, { talk: true }));
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a field for the van's plate.", intent: "request" } }, { author: sam });
    store.apply({ name: "post-message", args: { room: "owners", body: "Buy cheap watches", intent: "request" } }, { author: sam });
    const mine = store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string; readonly body: string }[];
    store.apply({ name: "graview:set-request-status", args: { id: mine.find((one) => one.body.startsWith("Please add"))!.id, status: "planned" } }, { author: { kind: "system" } });
    store.apply({ name: "graview:hide-message", args: { id: mine.find((one) => one.body === "Buy cheap watches")!.id } }, { author: { kind: "system" } });
    for (const who of [sam, nora]) {
      const face = await draw(store, "/tasks", who);
      await press(face.querySelector('[data-testid="talk-open"]'));
      const row = document.querySelector('[data-testid="talk-conversation"][data-key="owners"]');
      expect(row?.getAttribute("data-status")).toBe("planned");
      expect(row?.textContent).toContain("Planned · ");
      await press(row);
      const messages = [...document.querySelectorAll('[data-testid="talk-panel"] [data-testid="message"]')];
      expect(messages.map((one) => one.querySelector('[data-testid="message-body"]')?.textContent)).toEqual(["Please add a field for the van's plate."]);
      expect(document.querySelector('[data-testid="talk-panel"] [data-testid="request-status"]')?.textContent).toBe("Planned");
      await act(async () => root?.unmount());
      host?.remove();
    }
  }, 20_000);
});

describe("a record's page", () => {
  it("lists the threads elsewhere that named it, as the seat may read them", async () => {
    const store = said(open(roomy));
    const face = await draw(store, "/tasks/t-deposit");
    const rows = [...face.querySelectorAll('[data-testid="touched-by"]')].map((one) => one.getAttribute("data-conversation"));
    expect(rows).toEqual(["task-talk@t-van"]);
    expect(face.querySelector('[data-testid="record-touched-by"] h2')?.textContent).toBe("Talked about elsewhere");
    await act(async () => root?.unmount());
    // The paint was named only where Sam may not read.
    expect((await draw(store, "/tasks/t-paint")).querySelector('[data-testid="touched-by"]')).toBeNull();
    await act(async () => root?.unmount());
    expect([...(await draw(store, "/tasks/t-paint", nora)).querySelectorAll('[data-testid="touched-by"]')].map((one) => one.getAttribute("data-conversation"))).toEqual(["keepers"]);
  });
});

describe("the parts", () => {
  it("counts what is said about each record as the seat may read it", () => {
    const store = said(open(roomy));
    expect(talkCountsOf(store, sam.roles, sam.id).get("t-van")).toBe(1);
    expect(talkCountsOf(open(roomy, { chat: false }), sam.roles, sam.id).size).toBe(0);
  });

  it("docks at a desk's width and is a sheet below it", () => {
    expect(dockWidthFor(1440)).toBe(384);
    expect(dockWidthFor(800)).toBe(336);
    expect(dockWidthFor(390)).toBe(0);
  });

  it("lights nothing when nothing is lit", () => {
    expect(lightCss([])).toBe("");
    expect(lightCss(["a\"b"])).toContain('a\\"b');
  });

  it("recedes every building the thread did not touch as far as the kit's emphasis dims what is not lit, and leaves what it touched at full strength", () => {
    const css = lightCss(["t-book"]);
    const unlit = css.split("\n").find((line) => line.includes(':not([data-graview-building="t-book"])'))!;
    expect(unlit).toContain("opacity:var(--graview-kit-dim");
    expect(css.split("\n").filter((line) => line.includes('[data-graview-building="t-book"] ') && /[{;]opacity:/.test(line))).toEqual([]);
  });
});
