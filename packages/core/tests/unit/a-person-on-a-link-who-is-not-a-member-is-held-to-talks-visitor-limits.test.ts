import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { isVisitorPrincipal, mayPostIn, messagesIn, talksAsVisitor, talkSeatOf } from "../../src/rooms.js";
import { actingSeat } from "../../src/permissions/policy.js";
import { OWNERS_ROOM, STANDARD_ROOMS } from "../../src/rooms/talk.js";

/*
 * A PERSON ON A LINK WHO IS NOT A MEMBER IS HELD TO TALK'S VISITOR LIMITS
 * (Graview HQ feature:f-talk-link-visitor-principal). Somebody signed in on
 * a shared link holds the link's role, but has not joined the app: the host
 * says so (`Principal.linkVisitor`), and Talk holds them to `talk.visitors`
 * as it holds a signed-out visitor. A member holding the same role is not
 * held to it, and the person on the link keeps their own requests under
 * their own account, as anybody signed in does.
 */

const installation = declareInstallation({ roles: ["keeper", "viewer"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const policy = installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] });
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy });

const member: Principal = { kind: "human", id: "user:ines", name: "Ines", roles: ["viewer"] };
const onTheLink: Principal = { kind: "human", id: "user:omar", name: "Omar", roles: ["viewer"], linkVisitor: true };
const agentForThem: Principal = { kind: "agent", id: "claude", roles: ["viewer"], onBehalfOf: onTheLink };

function open(visitors: "limited" | false) {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    talk: { visitors },
    now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z`,
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });

describe("a person on a link who is not a member", () => {
  it("may not post in the room for everybody, where a member of the same role may", () => {
    const store = open("limited");
    expect(() => post(store, onTheLink, { room: "everyone", body: "Hello all" })).toThrow(/only send the app's owners/);
    expect(() => post(store, agentForThem, { room: "everyone", body: "Hello all" })).toThrow(/only send the app's owners/);
    post(store, member, { room: "everyone", body: "Hello all" });
    expect(messagesIn(store.graph as never, "everyone").map((one) => one.body)).toEqual(["Hello all"]);
  });

  it("may send the owners a request where visitors are limited, kept under their own account", () => {
    const store = open("limited");
    post(store, onTheLink, { room: OWNERS_ROOM, body: "Please add a map" });
    const [message] = messagesIn(store.graph as never, OWNERS_ROOM);
    expect(message!.asker).toBe("user:omar");
    expect(message!.author).toBe("user:omar");
    store.apply({ name: "edit-message", args: { id: message!.id, body: "Please add a garden map" } }, { author: onTheLink });
    expect(messagesIn(store.seenBy(onTheLink).graph as never, OWNERS_ROOM).map((one) => one.body)).toEqual(["Please add a garden map"]);
  });

  it("may say nothing where visitors are kept out, where a member of the same role may", () => {
    const store = open(false);
    expect(() => post(store, onTheLink, { room: OWNERS_ROOM, body: "Please add a map" })).toThrow(/Visitors may not post here/);
    post(store, member, { room: OWNERS_ROOM, body: "Please add a map" });
    post(store, member, { room: "everyone", body: "Hello all" });
  });

  it("is a visitor to Talk's pages, and keeps their own account as who they are", () => {
    expect(actingSeat(onTheLink)).toMatchObject({ linkVisitor: true });
    expect(actingSeat(onTheLink).visitor).toBeUndefined();
    expect(actingSeat(member).linkVisitor).toBeUndefined();
    expect(talksAsVisitor(onTheLink)).toBe(true);
    expect(talksAsVisitor(agentForThem)).toBe(true);
    expect(talksAsVisitor(member)).toBe(false);
    expect(isVisitorPrincipal(onTheLink)).toBe(false);
    expect(talkSeatOf(onTheLink).visitor).toBeUndefined();
    expect(mayPostIn(STANDARD_ROOMS["everyone"]!, onTheLink.roles, { visitors: "limited" })).toBe(false);
  });
});
