// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, declareInstallation, defineApp, defineNode, personaKind, Store, type AnySchema, type Person, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { mentionAt, mentionMatches } from "../../src/mention-picker.js";
import { agentWords } from "../../src/chat-message.js";
import { roomNotices } from "../../src/room-notices.js";
import { PagesApp } from "../../src/index.js";

/*
 * THE @ PICKER (Graview HQ feature:f-mention-any-marked-kind-and-act-as).
 * Typing `@` in a room's composer offers the people, the app's agents (its
 * personas) and each kind marked mentionable, grouped and badged by what
 * each is; the keyboard picks one and the field keeps it. An agent's post
 * is badged and says whose agent said it.
 */

const installation = declareInstallation({ roles: ["keeper"], admin: "keeper" });
const vendor = defineNode("vendor", { fields: z.object({ name: z.string().min(1) }), plural: "Vendors", mentionable: true, label: (node) => node.name });
const app = defineApp({ name: "household", schema: createSchema([vendor, personaKind(), ...installation.kinds]), mutations: [...installation.mutations] as never, rooms: { household: { title: "Household" } } });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["keeper"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora Park", roles: ["keeper"] };
const norasAgent: Principal = { kind: "agent", id: "agent:helper", name: "Claude Code", roles: ["keeper"], onBehalfOf: nora };

function open() {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    snapshot: {
      nodes: [
        { id: "user:sam", kind: "user", label: "Sam", email: "s@x.test", roles: ["keeper"], status: "active" },
        { id: "user:nora", kind: "user", label: "Nora Park", email: "n@x.test", roles: ["keeper"], status: "active" },
        { id: "persona:desk", kind: "persona", name: "Desk" },
        { id: "vendor:bloom", kind: "vendor", name: "Bloom & Co" },
      ] as never,
      edges: [{ id: "o", kind: "owner", from: "persona:desk", to: "user:nora" }] as never,
    },
  });
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
async function draw(store: Store<AnySchema>, who: Principal): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: who }} initialPath="/~rooms/household" />));
  for (let tries = 0; tries < 100 && !host.querySelector('[data-testid="composer-field"]'); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  return host;
}
async function type(field: HTMLTextAreaElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.setSelectionRange(text.length, text.length);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const key = (field: HTMLTextAreaElement, name: string) => act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
const offered = (page: HTMLElement) => [...page.querySelectorAll('[data-testid="mention-option"]')].map((one) => `${one.closest('[data-testid="mention-group"]')?.getAttribute("aria-label")}: ${one.firstElementChild?.textContent} (${one.querySelector('[data-testid="mention-badge"]')?.textContent})`);

describe("what an @ is", () => {
  it("is the @ just before the caret and the words after it, and matches a name by any of its words", () => {
    expect(mentionAt("hi @No", 6)).toEqual({ start: 3, query: "No" });
    expect(mentionAt("mail@sam", 8)).toBeUndefined();
    expect(mentionAt("@", 1)).toEqual({ start: 0, query: "" });
    const all = [{ id: "a", name: "Nora Park" }, { id: "b", name: "Sam" }];
    expect(mentionMatches(all, "pa").map((one) => one.id)).toEqual(["a"]);
  });
});

describe("the composer at an @", () => {
  it("offers the people and the agents and each marked kind, badged, and the keyboard names one", async () => {
    const page = await draw(open(), sam);
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    await type(field, "Ask @");
    expect(offered(page)).toEqual(["People: Sam (Person)", "People: Nora Park (Person)", "Agents: Desk (Agent)", "Vendors: Bloom & Co (Vendor)"]);
    expect(field.getAttribute("aria-activedescendant")).toBe(page.querySelector('[data-testid="mention-option"]')!.id);
    await type(field, "Ask @de");
    expect(offered(page)).toEqual(["Agents: Desk (Agent)"]);
    await key(field, "Enter");
    // The caret goes after the name on the next frame.
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect(field.value).toBe("Ask @Desk ");
    expect(field.selectionStart).toBe(10);
    expect(page.querySelector('[data-testid="mention-picker"]')).toBeNull();
    // Escape closes it, and Enter then sends rather than picks.
    await type(field, "Ask @Desk and @");
    await key(field, "Escape");
    expect(page.querySelector('[data-testid="mention-picker"]')).toBeNull();
    // A picked or closed @ shuts only that @: the next message beginning with one opens it again.
    await type(field, "");
    await type(field, "@");
    expect(offered(page)).toHaveLength(4);
    await key(field, "Enter");
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    await type(field, "");
    await type(field, "@");
    expect(offered(page)).toHaveLength(4);
    // An input method's Enter finishes its word and names no one.
    await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true })));
    expect(field.value).toBe("@");
  });

  it("badges an agent's post as an agent's, and says whose it is, as itself and as a persona", async () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "household", body: "On it." } }, { author: norasAgent });
    store.apply({ name: "graview:act-as", args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "post-message", args: { room: "household", body: "Soap is ordered.", as: "persona:desk" } }, { author: norasAgent });
    const page = await draw(store, sam);
    const heads = [...page.querySelectorAll('[data-testid="message"][data-first]')].map((one) => `${one.querySelector('[data-testid="message-author"]')?.textContent}${one.querySelector('[data-testid="message-agent-for"]')?.textContent} [${one.querySelector('[data-testid="message-agent-badge"]')?.textContent}]`);
    expect(heads).toEqual(["Claude Code, for Nora Park [Agent]", "Desk, for Nora Park [Agent]"]);
    expect(agentWords({ authorKind: "human" } as never)).toBeUndefined();
  });
});

/*
 * AN @ ALWAYS SAYS WHO CAN BE NAMED (Graview HQ
 * feature:f-at-offers-an-apps-members): in an app with no people kind, the
 * members its host names; with nobody, a line that says so; and an @ button
 * that opens the same list, in a room and in Talk.
 */
const job = defineNode("job", { fields: z.object({ label: z.string() }), plural: "Jobs", label: (node) => node.label });
const plain = defineApp({
  name: "jobs",
  schema: createSchema([job]),
  mutations: [],
  rooms: { household: { title: "Household" }, keepers: { title: "Keepers", read: ["keeper"] } },
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] },
});
const reader: Principal = { kind: "human", id: "acct-ida", name: "Ida", roles: ["member"] };
const keeper: Principal = { kind: "human", id: "acct-sam", name: "Sam", roles: ["keeper"] };
const members: readonly Person[] = [
  { id: "acct-sam", name: "Sam" },
  { id: "acct-nora", name: "Nora Park" },
  { id: "agent-desk", name: "Desk", kind: "agent", mentionable: true },
];
const FIELD = '[data-testid="composer-field"]';
const TALK_FIELD = '[data-testid="talk-field"]';
const plainStore = () => new Store<AnySchema>({ schema: plain.schema, mutations: plain.mutations as never, policy: plain.policy, snapshot: { nodes: [], edges: [] } });
async function drawPlain({ who = reader, people, path = "/~rooms/household", store = plainStore() }: { who?: Principal; people?: readonly Person[]; path?: string; store?: Store<AnySchema> } = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: who, ...(people ? { people } : {}) }} initialPath={path} />));
  if (path === "/jobs") await act(async () => host!.querySelector<HTMLElement>('[data-testid="talk-open"]')!.click());
  for (let tries = 0; tries < 100 && !host.querySelector(path === "/jobs" ? TALK_FIELD : FIELD); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  return { page: host, field: host.querySelector<HTMLTextAreaElement>(path === "/jobs" ? TALK_FIELD : FIELD)!, store };
}
const frame = () => act(async () => new Promise((done) => setTimeout(done, 50)));
const button = (page: HTMLElement) => page.querySelector<HTMLButtonElement>('[data-testid="composer-mention"]')!;
const pressIt = async (page: HTMLElement) => {
  await act(async () => button(page).click());
  await frame();
};
const line = (page: HTMLElement) => page.querySelector('[data-testid="mention-nobody"]')?.textContent;

describe("an app with no people kind", () => {
  it("offers the members its host names, in a room and in Talk, and the one named reads it as theirs", async () => {
    const said = await drawPlain({ people: members });
    await type(said.field, "@");
    expect(offered(said.page)).toEqual(["People: Sam (Person)", "People: Nora Park (Person)", "Agents: Desk (Agent)"]);
    await type(said.field, "@no");
    await key(said.field, "Enter");
    await frame();
    expect(said.field.value).toBe("@Nora Park ");
    await key(said.field, "Enter");
    expect(roomNotices(said.store, { kind: "human", id: "acct-nora", roles: ["member"] }, {}, members).map((one) => one.title)).toEqual(["Ida mentioned you in Household"]);
    await act(async () => root?.unmount());
    const talk = await drawPlain({ people: members, path: "/jobs" });
    await type(talk.field, "@");
    expect(offered(talk.page)).toEqual(["People: Sam (Person)", "People: Nora Park (Person)", "Agents: Desk (Agent)"]);
  });

  it("says who may read a room only some do, and which name is the reader's own", async () => {
    const { page, field } = await drawPlain({ who: keeper, people: members, path: "/~rooms/keepers" });
    await type(field, "@");
    expect(page.querySelector('[data-testid="mention-note"]')?.textContent).toBe("Only those who may read this room are told.");
    expect([...page.querySelectorAll('[data-testid="mention-tells"]')].map((one) => `${one.parentElement!.firstElementChild!.textContent}: ${one.textContent}`)).toEqual(["Sam: You"]);
  });
});

describe("a name whose mention tells nobody", () => {
  it("says so beside a marked record linked to nobody, and nothing beside one that reaches somebody", async () => {
    const page = await draw(open(), sam);
    await type(page.querySelector<HTMLTextAreaElement>(FIELD)!, "@");
    expect([...page.querySelectorAll('[data-testid="mention-tells"]')].map((one) => `${one.parentElement!.firstElementChild!.textContent}: ${one.textContent}`)).toEqual(["Sam: You", "Bloom & Co: Tells nobody you can see"]);
  });

  it("is said on the thread of a record only some may see", async () => {
    const guarded = defineApp({ name: "guarded", schema: createSchema([job]), mutations: [], rooms: { talk: { title: "Comments", about: "job" } }, policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["keeper"], kinds: ["job"] }] } });
    const store = new Store<AnySchema>({ schema: guarded.schema, mutations: guarded.mutations as never, policy: guarded.policy, snapshot: { nodes: [{ id: "j1", kind: "job", label: "Fix the gate" }] as never, edges: [] } });
    const { page, field } = await drawPlain({ who: keeper, people: members, store, path: "/jobs/j1" });
    await type(field, "@");
    expect(page.querySelector('[data-testid="mention-note"]')?.textContent).toBe("Only those who may see this record are told.");
    // Heard as well as seen: the region stood there before it had words.
    expect(page.querySelector('[data-testid="mention-says"]')?.textContent).toBe("Only those who may see this record are told.");
  });
});

describe("nobody to name", () => {
  it("is said at the @ alone, and how to have somebody only to whoever may change the app", async () => {
    const { page, field } = await drawPlain();
    await type(field, "@");
    expect(line(page)).toBe("Nobody to name here yet.");
    await type(field, "@5pm");
    expect(line(page)).toBeUndefined();
    await type(field, "mail me@");
    expect(line(page)).toBeUndefined();
    await act(async () => root?.unmount());
    const kept = await drawPlain({ who: keeper });
    await type(kept.field, "@");
    expect(line(kept.page)).toBe("Nobody to name here yet. Give this app a list of its people or its agents, and they show here.");
    await act(async () => root?.unmount());
    const alone = await drawPlain({ who: keeper, people: [members[0]!] });
    await type(alone.field, "@");
    expect(line(alone.page)).toBe("Nobody else to name here yet. Invite somebody to this app, or give it a list of its agents, and they show here.");
  });

  it("never holds back Enter, and a query that matches nobody says nothing", async () => {
    const { page, field, store } = await drawPlain({ people: members });
    await type(field, "@zebra");
    expect(page.querySelector('[data-testid="mention-picker"]')).toBeNull();
    await key(field, "Enter");
    expect((store.graph.nodesOfKind("message") as unknown as { body: string }[]).map((one) => one.body)).toEqual(["@zebra"]);
  });
});

describe("the @ button", () => {
  it("opens the same list at the caret, and pressed again takes back the @ it wrote", async () => {
    const { page, field } = await drawPlain({ people: members });
    expect(button(page).getAttribute("aria-label")).toBe("Mention somebody");
    await type(field, "Ask");
    await pressIt(page);
    expect(field.value).toBe("Ask @");
    expect(offered(page)).toHaveLength(3);
    expect(button(page).getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(field);
    await pressIt(page);
    expect(field.value).toBe("Ask");
    expect(offered(page)).toHaveLength(0);
    // Escape takes it back too; an @ the person typed stays, and the button opens its list again.
    await pressIt(page);
    await key(field, "Escape");
    await frame();
    expect(field.value).toBe("Ask");
    await type(field, "Ask @");
    await key(field, "Escape");
    expect(field.value).toBe("Ask @");
    await pressIt(page);
    expect(field.value).toBe("Ask @");
    expect(offered(page)).toHaveLength(3);
    await key(field, "ArrowDown");
    await key(field, "Enter");
    await frame();
    expect(field.value).toBe("Ask @Nora Park ");
  });

  it("opens a half-typed name again, takes back nothing the person typed, and leaves a name picked alone", async () => {
    const { page, field } = await drawPlain({ people: members });
    await type(field, "@no");
    await pressIt(page);
    expect(offered(page)).toHaveLength(0);
    await pressIt(page);
    expect(field.value).toBe("@no");
    expect(offered(page)).toEqual(["People: Nora Park (Person)"]);
    await key(field, "Enter");
    await frame();
    await pressIt(page);
    expect(field.value).toBe("@Nora Park @");
    await type(field, "Ask");
    await pressIt(page);
    await type(field, "Oh, @");
    await key(field, "Escape");
    await frame();
    expect(field.value).toBe("Oh, @");
  });

  it("keeps a picked name picked when the keyboard leaves and comes back, and Enter then sends", async () => {
    const { page, field, store } = await drawPlain({ people: members });
    await act(async () => field.focus());
    await type(field, "@no");
    await key(field, "Enter");
    await frame();
    await act(async () => field.blur());
    await act(async () => field.focus());
    await act(async () => void field.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true })));
    expect(offered(page)).toHaveLength(0);
    await key(field, "Enter");
    expect(store.graph.nodesOfKind("message")).toHaveLength(1);
  });

  it("puts the list away when the keyboard leaves the field, and back when it returns", async () => {
    const { page, field } = await drawPlain({ people: members });
    await act(async () => field.focus());
    await type(field, "@");
    expect(offered(page)).toHaveLength(3);
    await act(async () => field.blur());
    expect(offered(page)).toHaveLength(0);
    await act(async () => field.focus());
    expect(offered(page)).toHaveLength(3);
  });

  it("says there is nobody where there is nobody", async () => {
    const { page } = await drawPlain();
    await pressIt(page);
    expect(line(page)).toBe("Nobody to name here yet.");
  });
});
