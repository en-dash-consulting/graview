import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { createGuestHost } from "../../src/host/frame.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import type { GuestNode, GuestProps } from "../../src/protocol.js";
import { inbox } from "./showroom.js";

/*
 * A VIEW IS TOLD A NAME, NEVER AN ACCOUNT ID. A view is somebody else's
 * code. Who made or last changed a record reaches it as the person's record
 * the account is bound to, or as a word ("someone"), with the maker's name
 * in `$by` where the seat is told it — never as the account itself, whether
 * the account is the viewer's own or another's.
 */
const participant = defineNode("participant", { people: true, label: (n: any) => n.name, fields: z.object({ name: z.string() }) } as never);
const gift = defineNode("gift", { label: (n: any) => n.title, fields: z.object({ title: z.string() }) } as never);
const schema = createSchema([participant, gift]);
const { defineMutation } = bindSchema(schema);
const addGift = defineMutation("add-gift", { title: "Add a gift", creates: ["gift"], input: z.object({ title: z.string() }), apply: (ctx: any, args: any) => ctx.addNode({ id: ctx.freshId(args.title, "gift"), kind: "gift", title: args.title }) } as never);
const policy: Policy = { grants: [{ roles: ["member"], mutations: ["add-gift"] }], sees: [{ roles: ["member"], kinds: ["participant", "gift"] }] };

const bud: Principal = { kind: "human", id: "bud@mail.example", name: "Bud", roles: ["member"] };
const ann: Principal = { kind: "human", id: "ann@mail.example", name: "Ann", roles: ["member"] };
const cy: Principal = { kind: "human", id: "cy@mail.example", name: "Cy", roles: ["member"] };
const ACCOUNTS = ["bud@mail.example", "ann@mail.example", "cy@mail.example"];

/** Bud is bound to his participant; Ann and Cy are bound to nobody. Each adds a gift. */
function family(): Store<AnySchema> {
  const store = new Store<AnySchema>({
    schema,
    mutations: [addGift] as never,
    policy,
    snapshot: { nodes: [{ id: "participant:bud", kind: "participant", name: "Bud" }], edges: [] },
  } as never);
  bindPerson(store, bud, "participant:bud", { author: hostSeat({ id: "host" }) });
  store.apply({ name: "add-gift", args: { title: "A kite" } }, { author: bud });
  store.apply({ name: "add-gift", args: { title: "A ball" } }, { author: ann });
  store.apply({ name: "add-gift", args: { title: "A book" } }, { author: cy });
  return store;
}

const manifest: WorkerViewManifest = { name: "gifts", attach: "gift", cardinality: "many" };
/** A value worked out from who made and touched a record, as an app's `computed` may say it. */
const computed = (_graph: unknown, one: unknown) => ({ maker: (one as Record<string, unknown>)["createdBy"], makers: [(one as Record<string, unknown>)["updatedBy"], "kept as it is"] });
const handed = (store: Store<AnySchema>, principal: Principal): GuestProps => workerViewProps(store as never, principal, { manifest, computed });
const pushed = (store: Store<AnySchema>, principal: Principal): GuestProps => {
  const { said, send } = inbox();
  createGuestHost({ store: store as never, principal, view: "gifts", nonce: "n", send, computed: () => computed, input: () => ({ nodes: store.graph.nodesOfKind("gift" as never).map((one: { readonly id: string }) => ({ id: one.id })) }) }).push();
  return (said[0] as { props: GuestProps }).props;
};
const byTitle = (props: GuestProps): Record<string, GuestNode> => Object.fromEntries((props.nodes ?? []).map((node) => [node["title"] as string, node]));

describe.each([
  ["a worker view", handed],
  ["a frame view", pushed],
])("%s", (_, viewOf) => {
  it("is handed no account id, the viewer's own or another's", () => {
    for (const viewer of [ann, cy, bud]) {
      const said = JSON.stringify(viewOf(family(), viewer));
      for (const account of ACCOUNTS) expect(said, `${viewer.id} handed ${account}`).not.toContain(account);
    }
  });

  it("says a bound maker by their record, and one bound to nobody as someone, with the name beside", () => {
    const gifts = byTitle(viewOf(family(), ann));
    expect(gifts["A kite"]?.["createdBy"]).toBe("participant:bud");
    expect(gifts["A ball"]?.["createdBy"]).toBe("someone");
    expect(gifts["A book"]?.["updatedBy"]).toBe("someone");
    expect(gifts["A book"]?.["$by"]).toEqual({ name: "Cy" });
    expect(gifts["A ball"]?.["$mine"]).toBe(true);
  });

  it("says a maker a value is worked out from as the field itself is said", () => {
    const gifts = byTitle(viewOf(family(), ann));
    expect(gifts["A kite"]?.["maker"]).toBe("participant:bud");
    expect(gifts["A ball"]?.["maker"]).toBe("someone");
    expect(gifts["A book"]?.["makers"]).toEqual(["someone", "kept as it is"]);
  });
});
