import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { createGuestHost } from "../../src/host/frame.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import type { GuestProps } from "../../src/protocol.js";
import { inbox } from "./showroom.js";

/*
 * A FRAME IS HANDED WHO IS LOOKING, AS A SCRIPT VIEW IS (Graview HQ
 * feature:f-frame-props-me). A worker view was handed `props.me`; a frame
 * never was, though the type said it was, so a frame's home could not greet
 * the person looking at it. Both are handed it by one rule now: a member by
 * their record of the people kind, someone with no such record by their own
 * name alone, a signed-out visitor nothing. Never the account a person is
 * bound to, nor a seat's id.
 */

const person = defineNode("person", { people: true, label: (node: { name: string }) => node.name, fields: z.object({ name: z.string() }) } as never);
const task = defineNode("task", { fields: z.object({ label: z.string() }) });
const withPeople = () =>
  new Store<AnySchema>({ schema: createSchema([person, task]), snapshot: { nodes: [{ id: "person:bud", kind: "person", name: "Bud", $seat: "acct-bud" }], edges: [] } } as never);
const withoutPeople = () => new Store<AnySchema>({ schema: createSchema([task]) });

const bud: Principal = { kind: "human", id: "acct-bud", name: "Bud Account", roles: [] };
const sam: Principal = { kind: "human", id: "acct-sam", name: "Sam Stone", roles: [] };
const visitor: Principal = { kind: "human", id: "anonymous", name: "Visitor", shared: true, roles: [] };

const framed = (store: Store<AnySchema>, principal: Principal): GuestProps => {
  const { said, send } = inbox();
  createGuestHost({ store, principal, view: "home", nonce: "n", send }).push();
  return (said[0] as { props: GuestProps }).props;
};
const manifest: WorkerViewManifest = { name: "home", attach: "home", cardinality: "one" };
const scripted = (store: Store<AnySchema>, principal: Principal): GuestProps => workerViewProps(store, principal, { manifest });

describe("a frame's home", () => {
  it("is handed the member looking at it by their record of the people kind, as a worker view is", () => {
    const store = withPeople();
    expect(framed(store, bud).me).toEqual({ id: "person:bud", name: "Bud" });
    expect(framed(store, bud).me).toEqual(scripted(store, bud).me);
  });

  it("is handed only the name of someone with no record of the people kind", () => {
    expect(framed(withoutPeople(), sam).me).toEqual({ name: "Sam Stone" });
    expect(framed(withPeople(), sam).me).toEqual({ name: "Sam Stone" });
    expect(scripted(withoutPeople(), sam).me).toEqual({ name: "Sam Stone" });
  });

  it("is handed a profile's person by the profile's name", () => {
    const mia: Principal = { ...sam, profile: { id: "prf_mia", name: "Mia" } };
    expect(framed(withoutPeople(), mia).me).toEqual({ name: "Mia" });
    expect(framed(withoutPeople(), mia).me).toEqual(scripted(withoutPeople(), mia).me);
    // A profile named as an email or the account's id is no name.
    expect(framed(withoutPeople(), { ...sam, profile: { id: "prf_sam", name: "sam@example.com" } })).not.toHaveProperty("me");
    expect(framed(withoutPeople(), { ...sam, profile: { id: "prf_sam", name: "acct-sam" } })).not.toHaveProperty("me");
  });

  it("is handed nobody for a signed-out visitor, a seat with no name or a system seat", () => {
    for (const store of [withPeople(), withoutPeople()]) {
      expect(framed(store, visitor)).not.toHaveProperty("me");
      expect(scripted(store, visitor)).not.toHaveProperty("me");
      expect(framed(store, { kind: "human", id: "acct-nameless", roles: [] })).not.toHaveProperty("me");
      expect(framed(store, { kind: "human", id: "acct-blank", name: " \u200b ", roles: [] })).not.toHaveProperty("me");
      expect(framed(store, { kind: "system", id: "system", name: "The host" })).not.toHaveProperty("me");
      // A host that says the account's id or an email as the name has said none a view is handed.
      expect(framed(store, { kind: "human", id: "acct-sam", name: "acct-sam", roles: [] })).not.toHaveProperty("me");
      expect(framed(store, { kind: "human", id: "acct-sam", name: "sam@example.com", roles: [] })).not.toHaveProperty("me");
      expect(scripted(store, { kind: "human", id: "acct-sam", name: "sam@example.com", roles: [] })).not.toHaveProperty("me");
      expect(framed(store, { kind: "agent", id: "agent-1", name: "Helper", onBehalfOf: visitor, roles: [] })).not.toHaveProperty("me");
    }
  });

  it("is handed the person an agent acts for, by their own name", () => {
    expect(framed(withoutPeople(), { kind: "agent", id: "agent-1", name: "Helper", onBehalfOf: sam, roles: [] }).me).toEqual({ name: "Sam Stone" });
  });

  it("carries no account or seat id in who is looking", () => {
    for (const [store, principal] of [[withPeople(), bud], [withoutPeople(), sam]] as const) {
      const me = JSON.stringify(framed(store, principal).me);
      expect(me).not.toContain(principal.id!);
      expect(me).not.toContain("acct-");
    }
  });
});
