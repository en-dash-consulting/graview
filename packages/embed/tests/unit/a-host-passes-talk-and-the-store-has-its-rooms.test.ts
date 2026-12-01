import { createSchema, defineApp, defineNode, roomsOn, z } from "@graview/core";
import { describe, expect, it } from "vitest";
import { storeOf, storeSwitches } from "../../src/frame-light.js";

/*
 * A HOST PASSES TALK, AND THE STORE A FACE MAKES HAS ITS ROOMS (Graview HQ
 * feature:f-talk-to-the-app). `mount`, `<Embed>` and the pages mount make
 * their store from the app unless handed one; `talk: true` makes it with
 * the host's standard rooms, though the app declares none, and `chat:
 * false` beside it still turns them off.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [] });

describe("the store a face makes from the app", () => {
  it("has no room of the host's unless it passes talk", () => {
    expect(roomsOn(storeOf(app, undefined))).toBeUndefined();
  });

  it("with talk: true, has the standard rooms and posts in them", () => {
    const store = storeOf(app, undefined, storeSwitches({ talk: true }));
    expect(Object.keys(roomsOn(store) ?? {})).toEqual(["everyone", "comments", "owners"]);
    store.apply({ name: "post-message", args: { room: "everyone", body: "Hello" } }, { author: { kind: "human", id: "user:sam", name: "Sam" } });
    expect(store.graph.nodesOfKind("message" as never)).toHaveLength(1);
  });

  it("with chat: false beside it, offers none of them", () => {
    expect(roomsOn(storeOf(app, undefined, storeSwitches({ talk: true, chat: false })))).toBeUndefined();
  });
});
