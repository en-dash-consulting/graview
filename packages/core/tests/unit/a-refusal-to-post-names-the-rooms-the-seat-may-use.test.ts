import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/*
 * A REFUSAL TO POST NAMES THE ROOMS THE SEAT MAY USE
 * (Graview HQ feature:f-room-refusal-names-only-seat-rooms): a seat that
 * names a room the app does not have is told the rooms it may read or post
 * in, and no other.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);

const app = defineApp({
  name: "household",
  schema,
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [] }),
  rooms: {
    household: { title: "Household" },
    keepers: { title: "Keepers", read: ["keeper"] },
    notices: { title: "Notices", post: ["keeper"] },
  },
}) as GraviewApp<AnySchema>;

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora Quinn", roles: ["keeper"] };

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora Quinn", email: "nora@home.test", roles: ["keeper"], status: "active" },
];

const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: people, edges: [] } as never });

/** What a post to a room is refused with, as the seat is told it. */
function refusal(who: Principal, room: string): string {
  try {
    open().apply({ name: "post-message", args: { room, body: "hello" } }, { author: who });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error(`posting in "${room}" was not refused`);
}

describe("a refusal to post in a room the app does not have", () => {
  it("names the rooms the seat may read or post in, and no room it may not", () => {
    const said = refusal(sam, "attic");
    expect(said).toMatch(/attic/);
    expect(said).toMatch(/household/);
    expect(said).toMatch(/notices/);
    expect(said).not.toMatch(/keepers/i);
  });

  it("is the same for a room the app has and the seat may not use, naming nothing of it", () => {
    const said = refusal(sam, "keepers");
    expect(said).toBe(refusal(sam, "attic").replace("attic", "keepers"));
    expect(said).not.toMatch(/Keepers|keeper\b/);
  });

  it("names every room to a seat that may use them all", () => {
    const said = refusal(nora, "attic");
    for (const room of ["household", "keepers", "notices"]) expect(said).toMatch(new RegExp(room));
  });

  it("names none to a seat no room admits", () => {
    const stranger: Principal = { kind: "human", id: "user:x", name: "X", roles: [] };
    const closed = defineApp({ name: "closed", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms: { keepers: { title: "Keepers", read: ["keeper"] } } }) as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: closed.schema, mutations: closed.mutations as never, policy: closed.policy, snapshot: { nodes: people, edges: [] } as never });
    let said = "";
    try {
      store.apply({ name: "post-message", args: { room: "attic", body: "hello" } }, { author: stranger });
    } catch (error) {
      said = error instanceof Error ? error.message : String(error);
    }
    expect(said).not.toBe("");
    expect(said).not.toMatch(/keepers/i);
  });
});
