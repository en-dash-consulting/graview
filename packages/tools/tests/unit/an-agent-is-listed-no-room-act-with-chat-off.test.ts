import { createSchema, defineApp, defineNode, z } from "@graview/core";
import { describe, expect, it } from "vitest";
import { toolDefinitions } from "../../src/index.js";

/*
 * AN AGENT IS LISTED NO ROOM ACT WITH CHAT OFF (Graview HQ
 * feature:f-host-turns-chat-off). A stateless host lists an agent's tools
 * from the app alone; told chat is off, it lists none of the acts of the
 * app's rooms, as the store with chat off has none to run.
 */

const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });

describe("an agent's tools, listed from the app", () => {
  it("leave out the acts of the app's rooms where chat is off, and keep them where it is on", () => {
    const listed = (options: { chat?: boolean }) => toolDefinitions(app as never, { kind: "agent" }, options).definitions.map((one) => one.name).filter((name) => /(post|edit|remove)[-_]message/.test(name));
    expect(listed({}).length).toBe(3);
    expect(listed({ chat: false })).toEqual([]);
  });
});
