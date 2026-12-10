import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { createToolRuntime, toolDefinitions } from "../../src/index.js";

/*
 * AN AGENT'S POST TOOL OFFERS THE ROOMS THE SEAT MAY USE
 * (Graview HQ feature:f-room-refusal-names-only-seat-rooms): `post-message`'s
 * `room` lists each room the seat may read or post in, the same rooms the
 * act names when it refuses one, and a seat that may use none is not
 * offered the act.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const rooms = { household: { title: "Household" }, keepers: { title: "Keepers", read: ["keeper"] }, notices: { title: "Notices", post: ["keeper"] } };
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms }) as GraviewApp<AnySchema>;

const member: Principal = { kind: "agent", id: "agent:helper", name: "Helper", onBehalfOf: { kind: "human", id: "user:sam", roles: ["member"] } };
const keeper: Principal = { kind: "human", id: "user:nora", roles: ["keeper"] };

/** The rooms a seat's post tool offers, or undefined where it is offered none. */
const offered = (definitions: readonly { readonly name: string; readonly inputSchema: unknown }[]): unknown => {
  const tool = definitions.find((one) => /post.message/.test(one.name));
  return tool ? ((tool.inputSchema as { properties: Record<string, { enum?: unknown }> }).properties["room"]?.enum) : undefined;
};

describe("post-message as an agent's tool", () => {
  it("offers the rooms the seat may read or post in, and no other", () => {
    expect(offered(toolDefinitions(app as never, member).definitions)).toEqual(["household", "notices"]);
    expect(offered(toolDefinitions(app as never, keeper).definitions)).toEqual(["household", "keepers", "notices"]);
  });

  it("offers the same from a store as from the declaration", () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy });
    expect(offered(createToolRuntime(store, { author: member }).definitions)).toEqual(["household", "notices"]);
  });

  it("is not offered to a seat that may use no room", () => {
    const closed = defineApp({ name: "closed", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms: { keepers: rooms.keepers } }) as GraviewApp<AnySchema>;
    expect(toolDefinitions(closed as never, member).definitions.some((one) => /post.message/.test(one.name))).toBe(false);
    expect(offered(toolDefinitions(closed as never, keeper).definitions)).toEqual(["keepers"]);
  });
});
