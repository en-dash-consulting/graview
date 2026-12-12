import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { createGuestHost } from "../../src/host/frame.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import type { GuestProps } from "../../src/protocol.js";
import { inbox } from "./showroom.js";

/*
 * A VIEW IS TOLD ROOM ACTS ONLY WHERE A ROOM ADMITS ITS SEAT (Graview HQ
 * feature:f-acts-listed-only-where-a-seat-may-run-them): a view's `acts`,
 * pushed to a frame or handed to a worker view, listed `post-message` to a
 * seat a grant gave it but no room admits, so the view drew a button the
 * store would refuse. The room acts are listed to a seat a room is open to,
 * and to no other; its other acts are listed as before.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({
  name: "household",
  schema: createSchema([task, ...installation.kinds]),
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }),
  rooms: { keepers: { title: "Keepers", read: ["keeper"] } },
}) as GraviewApp<AnySchema>;
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy });

const member: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const keeper: Principal = { kind: "human", id: "user:nora", roles: ["keeper"] };
const ROOM_ACTS: readonly string[] = ["post-message", "edit-message", "remove-message"];

const pushed = (principal: Principal): readonly string[] => {
  const { said, send } = inbox();
  createGuestHost({ store: open(), principal, view: "home", nonce: "n", send }).push();
  return (said[0] as { props: GuestProps }).props.acts.map((act) => act.name);
};

const manifest: WorkerViewManifest = { name: "home", attach: "home", cardinality: "one", acts: ["invite", ...ROOM_ACTS] };
const handed = (principal: Principal): readonly string[] => workerViewProps(open(), principal, { manifest }).acts.map((act) => act.name);

describe("the acts a frame view is pushed", () => {
  it("list post-message to a seat a room admits", () => {
    expect(pushed(keeper)).toContain("post-message");
  });

  it("list no room act to a seat no room admits, and its other acts as before", () => {
    const acts = pushed(member);
    for (const act of ROOM_ACTS) expect(acts).not.toContain(act);
    expect(acts).toContain("invite");
  });
});

describe("the acts a worker view is handed", () => {
  it("list post-message to a seat a room admits, where its manifest names it", () => {
    expect(handed(keeper)).toContain("post-message");
  });

  it("list no room act to a seat no room admits, though its manifest names them", () => {
    expect(handed(member)).toEqual(["invite"]);
  });
});
