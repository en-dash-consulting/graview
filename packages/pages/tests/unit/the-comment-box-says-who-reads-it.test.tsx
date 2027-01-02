// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";

/*
 * THE COMMENT BOX SAYS WHO READS IT (Graview HQ feature:f-chat-rooms). In
 * an app people open by its link, a room they may read shows them each
 * comment with its author's name; the member writing is told so before
 * the first post, and only where it is so. A visitor is never told a
 * room's roles, and never an empty list of them.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({
  name: "household",
  schema: createSchema([task]),
  mutations: [],
  rooms: {
    household: { title: "Household" },
    staff: { title: "Staff", read: ["member"] },
    news: { title: "News", post: ["editor"] },
    "task-talk": { title: "Comments", about: "task" },
  },
  policy: { grants: [{ roles: ["member"], mutations: "*" }] },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
/** The seat the host serves everybody signed out as. */
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };

const open = (talk?: { readonly visitors: false | "limited" }) =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }], edges: [] } as never,
    ...(talk ? { talk } : {}),
  });

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
const settle = async () => {
  for (let tries = 0; tries < 30; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
};
async function draw(context: PageContext<AnySchema>, path: string): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={context} initialPath={path} />));
  await settle();
  return host;
}
const redraw = async (context: PageContext<AnySchema>, path: string) => {
  await act(async () => root!.render(<PagesApp context={context} initialPath={path} />));
  await settle();
};
const notice = (page: HTMLElement) => page.querySelector('[data-testid="composer"] [data-testid="composer-readers"]')?.textContent ?? null;
const READ = "People who open this app's link can read this, with your name.";

describe("the comment box says who reads it", () => {
  it("a reader-visible room's composer carries the notice for a member, before the first post", async () => {
    const page = await draw({ store: open(), principal: sam, linkSeat: visitor }, "/~rooms/household");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(page.querySelectorAll('[data-testid="message-body"]').length).toBe(0);
    expect(notice(page)).toBe(READ);
    // A screen reader hears it with the field.
    const described = page.querySelector('[data-testid="composer-field"]')!.getAttribute("aria-describedby")!.split(" ");
    expect(described).toContain(page.querySelector('[data-testid="composer-readers"]')!.id);
  });

  it("a record's thread says so too", async () => {
    const page = await draw({ store: open(), principal: sam, linkSeat: visitor }, "/tasks/t-van");
    expect(notice(page)).toBe(READ);
  });

  it("a reply's composer carries it too, wired to its field: on a phone it is the one box a person sees", async () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "household", body: "Who has the van keys?" } }, { author: sam });
    const first = (store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string }[])[0]!.id;
    const page = await draw({ store, principal: sam, linkSeat: visitor }, "/~rooms/household");
    await act(async () => page.querySelector<HTMLButtonElement>(`[data-message-id="${first}"] [data-testid="message-reply"]`)!.click());
    await settle();
    const reply = page.querySelector('[data-testid="reply-composer"]')!;
    expect(reply).not.toBeNull();
    const readers = reply.querySelector('[data-testid="composer-readers"]');
    expect(readers?.textContent).toBe(READ);
    expect(reply.querySelector('[data-testid="composer-field"]')!.getAttribute("aria-describedby")!.split(" ")).toContain(readers!.id);
    // Its id is its own, not the room composer's.
    expect(page.querySelectorAll(`[id="${readers!.id}"]`)).toHaveLength(1);
  });

  it("a reply's composer in a room only members read carries none", async () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "staff", body: "Rota is up." } }, { author: sam });
    const first = (store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string }[])[0]!.id;
    const page = await draw({ store, principal: sam, linkSeat: visitor }, "/~rooms/staff");
    await act(async () => page.querySelector<HTMLButtonElement>(`[data-message-id="${first}"] [data-testid="message-reply"]`)!.click());
    await settle();
    const reply = page.querySelector('[data-testid="reply-composer"]')!;
    expect(reply).not.toBeNull();
    expect(reply.querySelector('[data-testid="composer-readers"]')).toBeNull();
    expect(reply.querySelector('[data-testid="composer-field"]')!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("a members-only room's composer carries no notice", async () => {
    const page = await draw({ store: open(), principal: sam, linkSeat: visitor }, "/~rooms/staff");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(notice(page)).toBeNull();
  });

  it("a room the link's role reads carries it, though only members are named", async () => {
    const page = await draw({ store: open(), principal: sam, linkSeat: { ...visitor, roles: ["member"] } }, "/~rooms/staff");
    expect(notice(page)).toBe(READ);
  });

  it("an app whose link lets nobody in carries no notice", async () => {
    expect(notice(await draw({ store: open(), principal: sam, linkSeat: null }, "/~rooms/household"))).toBeNull();
  });

  it("where the host says nothing, whoever comes by the link reads a room that names no readers, and not one that does", async () => {
    expect(notice(await draw({ store: open(), principal: sam }, "/~rooms/household"))).toBe(READ);
    await act(async () => root?.unmount());
    host?.remove();
    expect(notice(await draw({ store: open(), principal: sam }, "/~rooms/staff"))).toBeNull();
  });

  it("an app that declares no policy carries it where the host says nothing", async () => {
    const plain = defineApp({ name: "plain", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });
    const store = new Store<AnySchema>({ schema: plain.schema, mutations: plain.mutations as never, snapshot: { nodes: [], edges: [] } as never });
    expect(notice(await draw({ store, principal: sam }, "/~rooms/household"))).toBe(READ);
  });

  it("the link's seats are judged each: a signed-in link visitor holding a role reads a room only members are named for", async () => {
    const seats = [visitor, { kind: "human" as const, roles: ["member"], linkVisitor: true as const }];
    expect(notice(await draw({ store: open(), principal: sam, linkSeat: seats }, "/~rooms/staff"))).toBe(READ);
    await act(async () => root?.unmount());
    host?.remove();
    expect(notice(await draw({ store: open(), principal: sam, linkSeat: [visitor] }, "/~rooms/staff"))).toBeNull();
  });

  it("a room to the owners carries no notice, though the link's seats read every other room", async () => {
    const asking = defineApp({ name: "asking", schema: createSchema([task]), mutations: [], rooms: { owners: { title: "To the owners", to: "owners" } }, policy: { grants: [{ roles: ["member"], mutations: "*" }] } });
    const store = new Store<AnySchema>({ schema: asking.schema, mutations: asking.mutations as never, policy: asking.policy, snapshot: { nodes: [], edges: [] } as never });
    const page = await draw({ store, principal: sam, linkSeat: visitor }, "/~rooms/owners");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(notice(page)).toBeNull();
  });

  it("the notice follows a live change to the declaration that closes a room to its members and opens it again", async () => {
    const closing = (read?: readonly string[]) => {
      const one = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household", ...(read ? { read } : {}) } }, policy: { grants: [{ roles: ["member"], mutations: "*" }] } });
      return new Store<AnySchema>({ schema: one.schema, mutations: one.mutations as never, policy: one.policy, snapshot: { nodes: [], edges: [] } as never });
    };
    const page = await draw({ store: closing(), principal: sam, linkSeat: visitor }, "/~rooms/household");
    expect(notice(page)).toBe(READ);
    await redraw({ store: closing(["member"]), principal: sam, linkSeat: visitor }, "/~rooms/household");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(notice(page)).toBeNull();
    await redraw({ store: closing(), principal: sam, linkSeat: visitor }, "/~rooms/household");
    expect(notice(page)).toBe(READ);
  });

  it("the framework's own grant to post, copied as a served page hands it on, is no word on the link: the host's is", async () => {
    const copied = { grants: (app.policy!.grants as unknown as readonly Record<string, unknown>[]).map((grant) => (grant.roles === "*" ? { ...grant, mutations: [...(grant.mutations as string[]), "graview:act-as"] } : grant)) };
    const served = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: copied as never, snapshot: { nodes: [], edges: [] } as never });
    expect(notice(await draw({ store: served, principal: sam }, "/~rooms/household"))).toBe(READ);
    await act(async () => root?.unmount());
    host?.remove();
    expect(notice(await draw({ store: served, principal: sam, linkSeat: null }, "/~rooms/household"))).toBeNull();
  });

  it("a thread on a kind whose sight follows a relation is read as reaching the link's seats: it errs toward telling", async () => {
    const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
    const owned = defineNode("task", { fields: z.object({ label: z.string().min(1) }), edges: { owner: { to: ["person"] } }, plural: "Tasks" } as never);
    const related = defineApp({ name: "related", schema: createSchema([owned, person]), mutations: [], rooms: { "task-talk": { title: "Comments", about: "task" } }, policy: { grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["task", "person"] }, { roles: "*", kinds: ["task"], via: "owner" }] } });
    const store = new Store<AnySchema>({ schema: related.schema, mutations: related.mutations as never, policy: related.policy, snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }], edges: [] } as never });
    const page = await draw({ store, principal: sam, linkSeat: visitor }, "/tasks/t-van");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(notice(page)).toBe(READ);
  });

  it("a thread on a kind no sight shows the link's seat carries no notice", async () => {
    const kept = defineApp({ name: "kept", schema: createSchema([task]), mutations: [], rooms: { "task-talk": { title: "Comments", about: "task" } }, policy: { grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["task"] }] } });
    const store = new Store<AnySchema>({ schema: kept.schema, mutations: kept.mutations as never, policy: kept.policy, snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }], edges: [] } as never });
    const page = await draw({ store, principal: sam, linkSeat: visitor }, "/tasks/t-van");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(notice(page)).toBeNull();
  });

  it("a visitor's closed line never reads \"Only  may post\", and names no role", async () => {
    const store = open({ visitors: false });
    const room = await draw({ store, principal: visitor }, "/~rooms/household");
    const closed = room.querySelector('[data-testid="composer-closed"]')?.textContent ?? "";
    expect(closed).toBe("Only the app's members may post here.");
    expect(closed).not.toMatch(/Only\s+may/);
    await act(async () => root?.unmount());
    host?.remove();
    // A room that names its readers names them to nobody who came by the link, whatever the link's role.
    const staff = await draw({ store, principal: { ...visitor, roles: ["member"] } }, "/~rooms/staff");
    expect(staff.querySelector('[data-testid="composer-closed"]')?.textContent).toBe("Only the app's members may post here.");
  });

  it("a person on the link who is not a member is told no role, whatever role the link gives", async () => {
    const store = open({ visitors: false });
    const page = await draw({ store, principal: { kind: "human", id: "p-lee", roles: ["member"], linkVisitor: true } }, "/~rooms/staff");
    expect(page.querySelector('[data-testid="composer-closed"]')?.textContent).toBe("Only the app's members may post here.");
  });

  it("a page handed only its seat's view judges that seat, and names no role to a link visitor", async () => {
    const onTheLink: Principal = { kind: "human", id: "p-lee", roles: ["member"], linkVisitor: true };
    // Everybody reads the news and only editors post it: the page's own seat is not handed, only the view it is served.
    const page = await draw({ store: open({ visitors: false }).seenBy(onTheLink) }, "/~rooms/news");
    expect(page.querySelector('[data-testid="composer-closed"]')?.textContent).toBe("Only the app's members may post here.");
  });

  it("a member kept from posting is still told who may", async () => {
    const posters = defineApp({ name: "posters", schema: createSchema([task]), mutations: [], rooms: { news: { title: "News", post: ["editor"] } }, policy: { grants: [{ roles: ["member"], mutations: "*" }] } });
    const store = new Store<AnySchema>({ schema: posters.schema, mutations: posters.mutations as never, policy: posters.policy, snapshot: { nodes: [], edges: [] } as never });
    const page = await draw({ store, principal: sam }, "/~rooms/news");
    expect(page.querySelector('[data-testid="composer-closed"]')?.textContent).toBe("Only editor may post here.");
  });
});
