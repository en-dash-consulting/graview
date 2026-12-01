import { chatOn, createSchema, defineApp, defineNode, talkOn, z } from "@graview/core";
import { describe, expect, it } from "vitest";
import { storeOf } from "../../src/frame-light.js";

/*
 * A HOST PASSES CHAT OFF, AND THE STORE A FACE MAKES HAS NONE (Graview HQ
 * feature:f-host-turns-chat-off). `mount`, `<Embed>` and the pages mount
 * make their store from the app unless handed one; `chat: false` makes it
 * with chat off, so it has no act that posts, edits or removes
 * a message, and every face over it reads chat as off (`chatOn`).
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });

describe("the store a face makes from the app", () => {
  it("has chat on, unless the host says otherwise", () => {
    const store = storeOf(app, undefined);
    expect(chatOn(store)).toBe(true);
    expect(store.allMutations().map((act) => act.name)).toContain("post-message");
  });

  it("with chat: false, has no message act, and no talk to offer", () => {
    const store = storeOf(app, undefined, { chat: false });
    expect(chatOn(store)).toBe(false);
    expect(talkOn(store)).toBe(false);
    expect(store.allMutations().map((act) => act.name).filter((name) => name.endsWith("-message"))).toEqual([]);
    expect(() => store.apply({ name: "post-message", args: { room: "household", body: "Hello" } })).toThrow();
  });
});
