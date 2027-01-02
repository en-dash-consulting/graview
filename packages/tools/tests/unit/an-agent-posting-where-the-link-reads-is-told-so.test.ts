import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { READ_BY_LINK } from "@graview/core/rooms";
import { createToolRuntime } from "../../src/index.js";

/*
 * AN AGENT POSTING WHERE THE LINK READS IS TOLD SO (Graview HQ
 * feature:f-chat-rooms). A message posted for a member into a room people
 * who open the app's link read is shown to them with the member's name; the
 * tool's answer says so in one line (`readers`), as the member's own
 * composer does, and says nothing where only members read.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({
  name: "household",
  schema: createSchema([task]),
  mutations: [],
  rooms: { household: { title: "Household" }, staff: { title: "Staff", read: ["member"] } },
  policy: { grants: [{ roles: ["member"], mutations: "*" }] },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: [], edges: [] } as never });
const posted = async (room: string, linkSeat?: Principal | null) => {
  const tools = createToolRuntime(open(), { author: sam, ...(linkSeat !== undefined ? { linkSeat } : {}) });
  const name = tools.definitions.find((one) => one.act === "post-message")!.name;
  return tools.call(name, { room, body: "The van is booked." });
};

describe("an agent posting where the link reads", () => {
  it("is told so in the answer where the room names no readers", async () => {
    const answer = await posted("household");
    expect(answer.ok).toBe(true);
    if (answer.ok) expect((answer.data as { readers?: string }).readers).toBe(READ_BY_LINK);
  });

  it("is told nothing where only members read, or the host says nobody comes by the link", async () => {
    const staff = await posted("staff");
    expect(staff.ok).toBe(true);
    if (staff.ok) expect((staff.data as { readers?: string }).readers).toBeUndefined();
    const shut = await posted("household", null);
    expect(shut.ok).toBe(true);
    if (shut.ok) expect((shut.data as { readers?: string }).readers).toBeUndefined();
  });
});
