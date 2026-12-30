import { createSchema, defineMutation, defineNode, nodeRef, Store, TOUCHED_FIELDS, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { frameViewCheck } from "../../src/frame-check.js";
import { computedOn } from "../../src/host/computed.js";
import { workerViewProps as handed, type FrameViewManifest, type WorkerViewManifest, type WorkerViewPropsInput } from "../../src/host/manifest.js";
import { createGuestHost } from "../../src/host/session.js";
import type { HostMessage } from "../../src/protocol.js";

/**
 * A VIEW THAT LISTS A COMPUTED VALUE IS HANDED IT ONLY WITH WHAT IT IS
 * WORKED OUT FROM. A view's `reads.fields` lists the fields it reads of a
 * kind, and a computed value is one to list. A value worked out from a
 * field the view does not list would say that field all the same, so it is
 * handed only where the view lists every field it is worked out from — on
 * its own kind, and on any kind whose fields the view lists — and the
 * check warns of one it lists that it will not be handed. What an act says
 * it did is said to such a view as the act's title alone.
 */
const roster = {
  format: "graview-document",
  formatVersion: 2,
  name: "Roster",
  kinds: {
    team: {
      noun: "team",
      plural: "teams",
      label: "{name}",
      fields: { name: { type: "string", required: true } },
      edges: { has: { to: ["player"] } },
      computed: { captain: { expr: "first(sort(out('has'), [name]))", label: "Captain" }, firstPhone: { expr: "first(out('has')).phone", label: "A number" } },
    },
    player: {
      noun: "player",
      plural: "players",
      label: "{name}",
      fields: { name: { type: "string", required: true }, phone: { type: "string" } },
      computed: { reach: { expr: "either(phone, 'no number')", label: "How to reach them" }, reachAgain: { expr: "reach", label: "Again" } },
    },
  },
  acts: {
    "add-player": { title: "Add a player", creates: "player" },
    "set-phone": { title: "Change the number", on: "player", sets: { phone: "$arg.phone" }, args: { phone: { type: "string" } } },
  },
  policy: { grants: [{ roles: "*", mutations: "*" }] },
} as unknown as GraviewDocument;

const coach: Principal = { kind: "human", id: "person:cora", roles: [] };

function opened(): Store<AnySchema> {
  const compiled = compileDocument(roster);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "team:owls", kind: "team", name: "Owls" },
        { id: "player:ann", kind: "player", name: "Ann", phone: "555 0101" },
      ] as never,
      edges: [{ kind: "has", from: "team:owls", to: "player:ann" }] as never,
    },
  });
}

const workerViewProps = (store: Store<AnySchema>, given: WorkerViewPropsInput) => handed(store, coach, { ...given, computed: computedOn(store.schema) });
const players = (fields: readonly string[]): WorkerViewManifest => ({ name: "players", attach: "player", cardinality: "many", reads: { fields: { player: fields } } });
const ann = (manifest: WorkerViewManifest) => workerViewProps(opened(), { manifest }).nodes!.find((one) => one.id === "player:ann")!;

describe("a computed value a view lists", () => {
  it("is handed where the view lists every field it is worked out from", () => {
    expect(ann(players(["name", "phone", "reach"]))).toMatchObject({ reach: "555 0101" });
    expect(ann(players(["name", "phone", "reach", "reachAgain"]))).toMatchObject({ reach: "555 0101", reachAgain: "555 0101" });
  });

  it("is not handed where it is worked out from a field the view does not list, nor is one worked out from it", () => {
    const one = ann(players(["name", "reach", "reachAgain"]));
    expect(one).not.toHaveProperty("reach");
    expect(one).not.toHaveProperty("reachAgain");
    expect(JSON.stringify(one)).not.toContain("555 0101");
  });

  it("is held to the fields the view lists of another kind it walks to", () => {
    const sheet = (fields: Record<string, readonly string[]>) => workerViewProps(opened(), { manifest: { name: "team", attach: "team", cardinality: "one", reads: { kinds: ["player"], edges: ["has"], fields } }, input: { node: { id: "team:owls" } } }).node!;
    expect(sheet({ team: ["name", "captain", "firstPhone"], player: ["name"] })).toHaveProperty("captain");
    expect(sheet({ team: ["name", "captain", "firstPhone"], player: ["name"] })).not.toHaveProperty("firstPhone");
    expect(sheet({ team: ["name", "firstPhone"], player: ["name", "phone"] })).toMatchObject({ firstPhone: "555 0101" });
  });

  it("of a kind the view lists nothing for is not handed where it says a field of a kind it lists and does not read", () => {
    const sheet = (fields: Record<string, readonly string[]>) => workerViewProps(opened(), { manifest: { name: "team", attach: "team", cardinality: "one", reads: { kinds: ["player"], edges: ["has"], fields } }, input: { node: { id: "team:owls" } } }).node!;
    expect(sheet({ player: ["name"] })).not.toHaveProperty("firstPhone");
    expect(sheet({ player: ["name"] })).toHaveProperty("captain");
    expect(sheet({ player: ["name", "phone"] })).toMatchObject({ firstPhone: "555 0101" });
  });

  it("is pushed to a frame only with what it is worked out from", () => {
    const store = opened();
    const pushed = (fields: readonly string[]) => {
      const sent: HostMessage[] = [];
      const host = createGuestHost({ store, principal: coach, view: "players", nonce: "n", send: (message) => sent.push(message), input: () => ({ nodes: [{ id: "player:ann" }] }), reads: { kinds: ["player"], fields: { player: fields } }, computed: () => computedOn(store.schema) });
      host.push();
      host.dispose();
      return JSON.stringify(sent);
    };
    expect(pushed(["name", "phone", "reach"])).toContain('"reach":"555 0101"');
    expect(pushed(["name", "reach"])).not.toContain("555 0101");
  });

  it("the check warns of, saying what it is worked out from", () => {
    const store = opened();
    const manifest = { name: "players", attach: "player", cardinality: "many", reads: { fields: { player: ["name", "reach"] } } } as unknown as FrameViewManifest;
    const checked = frameViewCheck(manifest, { schema: store.schema }, undefined);
    const warned = checked.warnings.filter((one) => one.code === "frame-reads-computed-unread");
    expect(warned).toHaveLength(1);
    expect(warned[0]!.message).toContain('"reach"');
    expect(warned[0]!.message).toContain('"phone"');
    expect(frameViewCheck({ ...manifest, reads: { fields: { player: ["name", "phone", "reach"] } } } as FrameViewManifest, { schema: store.schema }, undefined).warnings.filter((one) => one.code === "frame-reads-computed-unread")).toEqual([]);
  });
});

describe("a computed value worked out from another kind's value", () => {
  const league = {
    format: "graview-document",
    formatVersion: 2,
    name: "League",
    kinds: {
      team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } }, edges: { in: { to: ["club"] } }, computed: { clubPhone: { expr: "first(out('in')).phoneOf", label: "The club's number" }, clubName: { expr: "first(out('in')).name", label: "Club" } } },
      club: { noun: "club", plural: "clubs", label: "{name}", fields: { name: { type: "string", required: true } }, edges: { has: { to: ["player"] } }, computed: { phoneOf: { expr: "first(out('has')).phone", label: "A number" } } },
      player: { noun: "player", plural: "players", label: "{name}", fields: { name: { type: "string", required: true }, phone: { type: "string" } } },
    },
    policy: { grants: [{ roles: "*", mutations: "*" }] },
  } as unknown as GraviewDocument;
  const sheet = (fields: Record<string, readonly string[]>) => {
    const compiled = compileDocument(league);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      ...(app.policy ? { policy: app.policy } : {}),
      snapshot: {
        nodes: [{ id: "team:owls", kind: "team", name: "Owls" }, { id: "club:north", kind: "club", name: "North" }, { id: "player:ann", kind: "player", name: "Ann", phone: "555 0101" }] as never,
        edges: [{ kind: "in", from: "team:owls", to: "club:north" }, { kind: "has", from: "club:north", to: "player:ann" }] as never,
      },
    });
    return workerViewProps(store, { manifest: { name: "team", attach: "team", cardinality: "one", reads: { kinds: ["player"], edges: ["has"], fields } }, input: { node: { id: "team:owls" } } }).node!;
  };

  it("of a kind the view lists nothing for is left out with it", () => {
    expect(sheet({ player: ["name", "phone"] })).toMatchObject({ clubPhone: "555 0101" });
    const cut = sheet({ player: ["name"] });
    expect(cut).not.toHaveProperty("clubPhone");
    expect(cut).toMatchObject({ clubName: "North" });
    expect(JSON.stringify(cut)).not.toContain("555 0101");
  });
});

describe("what an act says it did, to a view that lists a kind's fields", () => {
  const memo = defineNode("memo", { fields: z.object({ label: z.string(), code: z.string() }), plural: "Memos" });
  const schema = createSchema([memo]);
  const rename = defineMutation("rename-memo", {
    title: "Rename the memo",
    subject: { kinds: ["memo"], arg: "memoId" },
    writes: ["label"],
    input: z.object({ memoId: nodeRef(["memo"]), label: z.string() }),
    describe: (args, graph) => `Rename the memo coded ${(graph.getNode(args.memoId) as { code?: string } | undefined)?.code ?? ""} to ${args.label}`,
    apply(ctx, args) {
      ctx.patchNode(args.memoId, { label: args.label });
    },
  });
  const said = (fields: readonly string[] | undefined) => {
    const store = new Store<AnySchema>({ schema: schema as AnySchema, mutations: [rename] as never, snapshot: { nodes: [{ id: "memo:gate", kind: "memo", label: "Gate", code: "7731" }] as never, edges: [] } });
    const host = createGuestHost({ store, principal: coach, view: "memo", nonce: "n", send: () => {}, ...(fields ? { reads: { kinds: ["memo"], fields: { memo: fields } } } : {}) });
    const outcome = host.pressed({ ok: true, name: "rename-memo", args: { memoId: "memo:gate", label: "Front gate" } });
    host.dispose();
    return outcome;
  };

  it("is the act's own sentence where it lists every field, or none", () => {
    expect(said(undefined)).toMatchObject({ ok: true, intent: "Rename the memo coded 7731 to Front gate" });
    expect(said(["label", "code", ...TOUCHED_FIELDS])).toMatchObject({ ok: true, intent: "Rename the memo coded 7731 to Front gate" });
  });

  it("is the act's title where the view lists every field it holds but who made or last changed it", () => {
    expect(said(["label", "code"])).toEqual({ ok: true, intent: "Rename the memo" });
    expect(said(["label", "code", "createdAt", "createdBy", "updatedAt"])).toEqual({ ok: true, intent: "Rename the memo" });
  });

  it("is the act's title where its sentence read a record whose fields the view lists", () => {
    expect(said(["label"])).toEqual({ ok: true, intent: "Rename the memo" });
  });
});
