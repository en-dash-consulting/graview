import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { createToolRuntime, toolDefinitions } from "../../src/index.js";

/*
 * AN AGENT IS OFFERED RESOLVE ONLY WHERE ITS SEAT MAY (Graview HQ
 * feature:f-resolve-a-chat-thread): `graview:resolve-thread` and
 * `graview:reopen-thread` are tools for a seat that may use a room where a
 * thread is resolved, and not for a seat that may use none — nor where the
 * only room it may use is one to the owners, whose requests keep their
 * status. The act holds whose thread it is.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const make = (rooms: Record<string, { title: string; read?: string[]; to?: "owners"; moderate?: string[] }>) =>
  defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms }) as GraviewApp<AnySchema>;

const member: Principal = { kind: "agent", id: "agent:helper", name: "Helper", onBehalfOf: { kind: "human", id: "user:sam", roles: ["member"] } };
const keeper: Principal = { kind: "human", id: "user:nora", roles: ["keeper"] };

const acts = (definitions: readonly { readonly act?: string }[]) => definitions.map((one) => one.act).filter((one) => one?.endsWith("-thread"));

describe("resolve and reopen as an agent's tools", () => {
  it("are offered to a seat that may use a room", () => {
    const app = make({ household: { title: "Household", moderate: ["keeper"] } });
    expect(acts(toolDefinitions(app as never, member).definitions)).toEqual(["graview:resolve-thread", "graview:reopen-thread", "graview:archive-thread", "graview:unarchive-thread"]);
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy });
    expect(acts(createToolRuntime(store, { author: keeper }).definitions)).toEqual(["graview:resolve-thread", "graview:reopen-thread", "graview:archive-thread", "graview:unarchive-thread"]);
  });

  it("are not offered to a seat that may use no room, nor only a room to the owners", () => {
    const keepers = make({ keepers: { title: "Keepers", read: ["keeper"] } });
    expect(acts(toolDefinitions(keepers as never, member).definitions)).toEqual([]);
    expect(acts(toolDefinitions(keepers as never, keeper).definitions)).toEqual(["graview:resolve-thread", "graview:reopen-thread", "graview:archive-thread", "graview:unarchive-thread"]);
    const owners = make({ owners: { title: "To the owners", to: "owners" } });
    expect(acts(toolDefinitions(owners as never, member).definitions)).toEqual([]);
  });
});
