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

  it("a members-only room's composer carries no notice", async () => {
    const page = await draw({ store: open(), principal: sam, linkSeat: visitor }, "/~rooms/staff");
    expect(page.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(notice(page)).toBeNull();
  });

  it("a room the link's role reads carries it, though only members are named", async () => {
    const page = await draw({ store: open(), principal: sam, linkSeat: { ...visitor, roles: ["member"] } }, "/~rooms/staff");
    expect(notice(page)).toBe(READ);
  });

  it("an app whose link lets nobody in carries no notice, and neither does one that says nothing of visitors", async () => {
    expect(notice(await draw({ store: open(), principal: sam, linkSeat: null }, "/~rooms/household"))).toBeNull();
    await act(async () => root?.unmount());
    host?.remove();
    expect(notice(await draw({ store: open(), principal: sam }, "/~rooms/household"))).toBeNull();
  });

  it("the notice follows a change that opens or closes the app", async () => {
    const store = open();
    const page = await draw({ store, principal: sam, linkSeat: null }, "/~rooms/household");
    expect(notice(page)).toBeNull();
    await redraw({ store, principal: sam, linkSeat: visitor }, "/~rooms/household");
    expect(notice(page)).toBe(READ);
    await redraw({ store, principal: sam, linkSeat: null }, "/~rooms/household");
    expect(notice(page)).toBeNull();
  });

  it("where the host says nothing, the declaration's word lets them in: talk open to visitors", async () => {
    const page = await draw({ store: open({ visitors: "limited" }), principal: sam }, "/~rooms/household");
    expect(notice(page)).toBe(READ);
  });

  it("a grant that lets the link's people act opens the app; the framework's own grant to post does not", async () => {
    const opened = defineApp({ name: "opened", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } }, policy: { grants: [{ roles: ["member"], mutations: "*" }, { roles: "*", mutations: "*", visitors: true }] } });
    const store = new Store<AnySchema>({ schema: opened.schema, mutations: opened.mutations as never, policy: opened.policy, snapshot: { nodes: [], edges: [] } as never });
    expect(notice(await draw({ store, principal: sam }, "/~rooms/household"))).toBe(READ);
    await act(async () => root?.unmount());
    host?.remove();
    // The framework's grant to post says visitors too, and copied with its acting-as acts as a served page hands it on.
    const copied = { grants: (app.policy!.grants as unknown as readonly Record<string, unknown>[]).map((grant) => (grant.roles === "*" ? { ...grant, mutations: [...(grant.mutations as string[]), "graview:act-as"] } : grant)) };
    const served = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: copied as never, snapshot: { nodes: [], edges: [] } as never });
    expect(notice(await draw({ store: served, principal: sam }, "/~rooms/household"))).toBeNull();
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

  it("a member kept from posting is still told who may", async () => {
    const posters = defineApp({ name: "posters", schema: createSchema([task]), mutations: [], rooms: { news: { title: "News", post: ["editor"] } }, policy: { grants: [{ roles: ["member"], mutations: "*" }] } });
    const store = new Store<AnySchema>({ schema: posters.schema, mutations: posters.mutations as never, policy: posters.policy, snapshot: { nodes: [], edges: [] } as never });
    const page = await draw({ store, principal: sam }, "/~rooms/news");
    expect(page.querySelector('[data-testid="composer-closed"]')?.textContent).toBe("Only editor may post here.");
  });
});
