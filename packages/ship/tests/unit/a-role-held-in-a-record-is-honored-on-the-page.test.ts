import { createMemoryAdapter, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { keptFrom } from "@graview/core/field-sight";
import { rolesHeld } from "@graview/core/seat";
import { describe, expect, it } from "vitest";
import { ADA, workspaces, workspacesApp, WORKSPACES } from "../../../core/tests/support/workspaces.js";
import { createStoreHandler, openRemote, seatHeaders } from "../../src/index.js";

/**
 * A ROLE HELD IN A RECORD IS HONORED ON THE PAGE (Graview HQ
 * feature:f-held-in-everywhere-it-is-judged). Ada owns North's apps and
 * only views South's. She sees her own account, but no app's members: the
 * records her roles are held in are the host's to read. The page the host
 * serves her draws what the host draws for her — every app she is in, the
 * notes of the ones she owns and of no other — and offers exactly the acts
 * the host would run for her: the edit of the app she owns, not the one she
 * only views. Nothing the host keeps from her is on the wire: no member
 * record, nor its id.
 */
const document = {
  ...WORKSPACES,
  kinds: { ...WORKSPACES.kinds, app: { ...WORKSPACES.kinds.app, fields: { ...WORKSPACES.kinds.app.fields, notes: { type: "string" } } } },
  policy: {
    ...WORKSPACES.policy,
    sees: [
      // No app's members are seen by a person: only the staff see them.
      ...WORKSPACES.policy.sees.filter((sight) => !(sight.kinds.includes("app-member") && sight.roles.includes("person"))).map((sight) => (sight.name === "live-apps" ? { ...sight, hide: ["notes"] } : sight)),
      { name: "owned-whole", roles: ["person"], kinds: ["app"], heldIn: { as: ["owner"] } },
    ],
  },
};

async function served(seat: Principal) {
  const app = workspacesApp(document) as GraviewApp<AnySchema>;
  const host = workspaces(app);
  host.apply({ name: "edit-app", args: { id: "app:north-live", notes: "North's plans" } }, { author: { kind: "system" } });
  host.apply({ name: "edit-app", args: { id: "app:south", notes: "South's plans" } }, { author: { kind: "system" } });
  const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), seed: host.graph.snapshot() as never, trustSeatHeaders: true });
  const fetcher = ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(seat) } }))) as typeof fetch;
  const wire = JSON.stringify(await (await fetcher("https://store.example/graview/state")).json());
  const remote = await openRemote({ app: app as never, url: "https://store.example", principal: seat, live: false, pollMs: 0, fetch: fetcher } as never);
  const page = (remote as unknown as { store: Store<AnySchema> }).store;
  return { host: handler.store as unknown as Store<AnySchema>, page, wire, close: async () => ((remote as unknown as { close?(): void }).close?.(), await handler.close()) };
}

const apps = (store: Store<AnySchema>, seat: Principal) =>
  store
    .seenBy(seat)
    .graph.allNodes()
    .filter((node) => node.kind === "app")
    .map((node) => node.id)
    .sort();

const edit = (id: string) => ({ name: "edit-app", args: { id, name: "Renamed" } });

describe("a role held in a record, on a page that sees its person and none of its memberships", () => {
  it("draws every record the host serves for the role, and the fields it serves", async () => {
    const { host, page, close } = await served(ADA);
    expect(apps(host, ADA)).toEqual(["app:north-live", "app:north-old", "app:south"]);
    expect(apps(page, ADA)).toEqual(apps(host, ADA));
    const kept = keptFrom(page, ADA);
    const notesKept = (id: string) => kept?.(page.graph.getNode(id)!)?.("notes") ?? false;
    expect(notesKept("app:north-live")).toBe(false);
    expect(notesKept("app:south")).toBe(true);
    expect((page.seenBy(ADA).graph.getNode("app:north-live") as { notes?: string } | undefined)?.notes).toBe("North's plans");
    await close();
  });

  it("offers exactly the acts the host runs for the role", async () => {
    const { host, page, close } = await served(ADA);
    for (const id of ["app:north-live", "app:north-old", "app:south"]) expect(page.permits(edit(id), ADA).ok, id).toBe(host.permits(edit(id), ADA).ok);
    expect(page.permits(edit("app:north-live"), ADA).ok).toBe(true);
    expect(page.permits(edit("app:south"), ADA).ok).toBe(false);
    expect(rolesHeld(page, ADA, "app:north-live")).toEqual(rolesHeld(host, ADA, "app:north-live"));
    await close();
  });

  it("puts no membership the host keeps from the seat on the wire", async () => {
    const { wire, close } = await served(ADA);
    for (const id of ["am:ada-north-live", "am:ada-north-old", "am:ada-south"]) expect(wire).not.toContain(id);
    await close();
  });

  it("is read only for the seat it was served to: another seat judged on the page holds nothing by it", async () => {
    const { page, close } = await served(ADA);
    const other: Principal = { kind: "human", id: "account:bo", roles: ["person"] };
    expect(apps(page, other)).toEqual([]);
    expect(page.permits(edit("app:north-live"), other).ok).toBe(false);
    await close();
  });
});
