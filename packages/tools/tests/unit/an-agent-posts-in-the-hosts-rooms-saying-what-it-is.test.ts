import { beforeAll, describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, z, type Principal } from "@graview/core";
import { readTalk } from "@graview/core/rooms";
import { toolDefinitions } from "../../src/index.js";

// A message's readers are fetched as somebody says one (`readTalk`): here, before the agent says the first.
beforeAll(() => readTalk());

/*
 * AN AGENT POSTS IN THE HOST'S ROOMS, SAYING WHAT IT IS (Graview HQ
 * feature:f-talk-to-the-app). Where the host supplies talk, an agent's
 * tools carry `post-message` — with the message's intent among its
 * arguments — as the store opened with the same switch has it; switching a
 * message's intent is the page's control, never a tool.
 */

const creature = defineNode("creature", { fields: z.object({ name: z.string().min(1) }), plural: "Creatures" });
const markSeen = defineMutation("mark-seen", { title: "Mark it as seen", subject: { kinds: ["creature"], arg: "id" }, input: z.object({ id: z.string() }), apply() {} });
const app = defineApp({ name: "dinos", schema: createSchema([creature]), mutations: [markSeen] as never });
const bot: Principal = { kind: "agent", id: "agent:helper", name: "Helper" };

describe("an agent's tools where the host supplies talk", () => {
  it("carry post-message with the message's intent, and nothing to switch it", () => {
    const { definitions } = toolDefinitions(app as never, bot, { talk: true });
    const tool = definitions.find((one) => /post.message/.test(one.name));
    expect(tool).toBeDefined();
    expect(JSON.stringify(tool)).toContain('"intent"');
    expect(definitions.some((one) => /set.message.intent/.test(one.name))).toBe(false);
  });

  it("carry no room's acts where it supplies none, or turns chat off", () => {
    expect(toolDefinitions(app as never, bot).definitions.some((one) => /post.message/.test(one.name))).toBe(false);
    expect(toolDefinitions(app as never, bot, { talk: true, chat: false }).definitions.some((one) => /post.message/.test(one.name))).toBe(false);
  });
});

describe("an app with rooms of its own", () => {
  it("lists them beside the host's in post-message", () => {
    const own = defineApp({ name: "dinos", schema: createSchema([creature]), mutations: [markSeen] as never, rooms: { dig: { title: "Dig site" } } });
    const tool = toolDefinitions(own as never, bot, { talk: true }).definitions.find((one) => /post.message/.test(one.name));
    expect(JSON.stringify(tool)).toContain('"dig"');
    expect(JSON.stringify(tool)).toContain('"owners"');
  });
});
