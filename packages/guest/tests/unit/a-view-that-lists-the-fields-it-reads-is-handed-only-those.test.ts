// @vitest-environment jsdom
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { erin, lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { createKindReads, type KindAnswer } from "../../src/host/kind-reads.js";
import { checkFrameView, checkManifest, handedAs, workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import { viewerOf } from "../../src/host/mine.js";
import { judgePress, prefillOf } from "../../src/host/press.js";
import { ECONOMICS_MANIFEST, kit, placementApp, placementSeed } from "../../../../scripts/fixtures/placement-app.js";
import { createGuestHost } from "../../src/host/session.js";
import type { GuestKindPage, GuestNode, GuestProps, HostMessage } from "../../src/protocol.js";

/**
 * A VIEW THAT LISTS THE FIELDS IT READS IS HANDED ONLY THOSE (Graview HQ
 * feature:f-view-declares-what-it-reads). A manifest's `reads.fields` says,
 * of a kind it is handed, which fields it reads: `{ offer: ["label",
 * "stage"] }`. A record of that kind is then handed with its id, its kind,
 * its name and those fields, and nothing else it holds — in its props, a
 * page of its kind, a frame's push, a field the host fills — and the view
 * may not look by or put in order by a field it does not read. A kind it
 * lists nothing for is handed as before. The list never widens what the
 * seat sees.
 */
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: offersSeed as never });
const listing: WorkerViewManifest = { name: "front", attach: "home", cardinality: "many", reads: { kinds: ["offer", "package"], edges: ["includes"], fields: { offer: ["label", "stage"] } } };
const offersIn = (props: { readonly nodes?: readonly GuestNode[] }) => (props.nodes ?? []).filter((node) => node.kind === "offer");
const page = (answer: KindAnswer): GuestKindPage => {
  if (!answer.ok) throw new Error(answer.sentence);
  return answer.page;
};
const keysOf = (node: GuestNode) => Object.keys(node).filter((key) => !key.startsWith("$")).sort();

describe("a worker view that lists an offer's fields", () => {
  it("is handed each offer with its id, kind, name and those fields alone", () => {
    const props = workerViewProps(store() as never, erin, { manifest: listing });
    const offers = offersIn(props);
    expect(offers.length).toBe(4);
    for (const offer of offers) expect(keysOf(offer)).toEqual(["id", "kind", "label", "stage"]);
    const wire = JSON.stringify(offers);
    for (const word of ['"list"', '"units"', '"cost"']) expect(wire).not.toContain(word);
  });

  it("is handed a kind it lists no fields of as before, whole", () => {
    const props = workerViewProps(store() as never, erin, { manifest: listing });
    const pkg = (props.nodes ?? []).find((node) => node.kind === "package")!;
    expect(pkg).toHaveProperty("summary");
    expect(pkg).toHaveProperty("standing");
  });

  it("is never handed more than its seat sees, whatever it lists", () => {
    const greedy: WorkerViewManifest = { ...listing, reads: { ...listing.reads, fields: { offer: ["label", "list", "units", "cost", "stage"] } } };
    const ids = offersIn(workerViewProps(store() as never, lin, { manifest: greedy })).map((one) => one.id);
    expect(ids).not.toContain("offer:margin");
    expect(JSON.stringify(workerViewProps(store() as never, lin, { manifest: greedy }))).not.toContain("Internal margin review");
  });

  it("reads a page of offers with those fields alone, and is refused a look or an order by any other", () => {
    const on = store() as never as Store<AnySchema>;
    const seat = () => erin;
    const reads = createKindReads({ store: on, principal: seat, seat: () => viewerOf(seat()), manifest: listing, plain: () => handedAs(on, seat(), {}, undefined, listing.reads) });
    for (const offer of page(reads.kind("offer")).nodes) expect(keysOf(offer)).toEqual(["id", "kind", "label", "stage"]);
    expect(page(reads.kind("offer", { where: { stage: "start" }, order: "label" })).nodes.length).toBeGreaterThan(0);
    // Looking by a field it does not read would tell it what that field holds, record by record.
    const byUnits = reads.kind("offer", { where: { units: 1 } });
    expect(byUnits.ok).toBe(false);
    if (!byUnits.ok) expect(byUnits.sentence).toContain('does not read "units"');
    expect(reads.kind("offer", { order: "-list" }).ok).toBe(false);
    expect(reads.count("offer", { where: { cost: 0 } }).ok).toBe(false);
    expect(reads.kind("offer", { order: "createdAt" }).ok).toBe(false);
  });

  it("hands nothing of a kind's records but what they are where its list is not a list of names", () => {
    const odd = { ...listing, reads: { ...listing.reads, fields: { offer: "label" } } } as unknown as WorkerViewManifest;
    for (const offer of offersIn(workerViewProps(store() as never, erin, { manifest: odd }))) expect(keysOf(offer)).toEqual(["id", "kind", "label"]);
    expect(checkManifest(odd, store() as never).join(" ")).toContain("each a list of names");
  });

  it("is judged when it is registered: a kind it is not handed, a field the kind does not have, a file or a picture it does not list", () => {
    const at = store() as never;
    const problems = (reads: WorkerViewManifest["reads"], more: Partial<WorkerViewManifest> = {}) => checkManifest({ ...listing, reads, ...more } as WorkerViewManifest, at).join(" ");
    expect(problems(listing.reads)).toBe("");
    expect(problems({ kinds: ["package"], fields: { offer: ["label"] } })).toContain('add "offer" to its reads.kinds');
    expect(problems({ kinds: ["offer"], fields: { offer: ["label", "price"] } })).toContain('"price" of offer, which is no field of it');
    expect(problems({ kinds: ["offer"], fields: { nope: ["label"] } })).toContain('"nope", which is no kind of this app');
    expect(checkFrameView({ name: "frame", attach: "home", cardinality: "many", reads: { kinds: ["offer"], fields: { offer: ["label"] } }, files: ["offer.cost"] } as never, at).join(" ")).toContain("does not list");
  });
});

describe("a frame that lists an offer's fields", () => {
  const pushed = (seat: Principal, reads: { readonly kinds: readonly string[]; readonly fields?: Readonly<Record<string, readonly string[]>> }): GuestProps => {
    const said: HostMessage[] = [];
    const host = createGuestHost({ store: store() as unknown as Store<AnySchema>, principal: seat, view: "offers", nonce: "n", send: (message) => said.push(message), input: () => ({ nodes: [{ id: "package:full" }] }), reads });
    host.push();
    host.dispose();
    return (said[0] as { props: GuestProps }).props;
  };

  it("is pushed each offer with those fields alone", () => {
    const offers = offersIn(pushed(erin, { kinds: ["offer"], fields: { offer: ["label"] } }));
    expect(offers.length).toBeGreaterThan(0);
    for (const offer of offers) expect(keysOf(offer)).toEqual(["id", "kind", "label"]);
    for (const offer of offersIn(pushed(erin, { kinds: ["offer"] }))) expect(offer).toHaveProperty("list");
  });

  it("is pushed every record cut to what it is where its list names no kind of the app, or is no plain object", () => {
    for (const fields of [{ Offer: ["label", "list"] }, new Map([["offer", ["list"]]]) as never, { offer: "list" } as never]) {
      const offers = offersIn(pushed(erin, { kinds: ["offer"], fields }));
      expect(offers.length).toBeGreaterThan(0);
      for (const offer of offers) expect(keysOf(offer)).toEqual(["id", "kind", "label"]);
    }
  });
});

describe("a field the host fills in a view", () => {
  const note = defineNode("note", { fields: z.object({ label: z.string(), secret: z.string().optional(), text: z.string().optional() }) });
  const schema = createSchema([note]);
  const { defineMutation } = bindSchema(schema);
  const save = defineMutation("save-note", {
    title: "Save a note",
    subject: { kinds: ["note"], arg: "id" },
    writes: ["secret", "text"],
    input: z.object({ id: nodeRef(["note"]), secret: z.string().optional(), text: z.string().optional() }),
    apply(ctx: { patchNode(id: string, patch: Record<string, unknown>): void }, args: { id: string; secret?: string; text?: string }) {
      ctx.patchNode(args.id, { ...(args.secret !== undefined ? { secret: args.secret } : {}), ...(args.text !== undefined ? { text: args.text } : {}) });
    },
  } as never);
  const app = defineApp({ name: "Notes", schema, mutations: [save] });
  const notes = new Store({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [{ id: "note:a", kind: "note", label: "A", secret: "hush", text: "hello" }] as never, edges: [] } });
  const seat: Principal = { kind: "human", id: "ann", roles: [] };
  const manifest: WorkerViewManifest = { name: "note", attach: "note", cardinality: "one", acts: ["save-note"], reads: { fields: { note: ["label", "text"] } } };

  it("is filled only with a field the view reads", () => {
    const shown = new Set(["note:a"]);
    expect(prefillOf(notes as never, seat, manifest, shown, { record: "note:a", field: "text", acts: ["save-note"] })).toBe("hello");
    expect(prefillOf(notes as never, seat, manifest, shown, { record: "note:a", field: "secret", acts: ["save-note"] })).toBeUndefined();
    const whole = { ...manifest, reads: {} };
    expect(prefillOf(notes as never, seat, whole, shown, { record: "note:a", field: "secret", acts: ["save-note"] })).toBe("hush");
  });
});

describe("a value a view writes into a field it does not read", () => {
  const placements = () => new Store({ schema: placementApp.schema, mutations: placementApp.mutations ?? [], policy: placementApp.policy!, snapshot: structuredClone(placementSeed) as never }) as unknown as Store<AnySchema>;
  const shown = new Set(["placement:rhea", "placement:omar"]);
  const reading = (fields: readonly string[]) => ({ ...(ECONOMICS_MANIFEST as unknown as WorkerViewManifest), reads: { ...(ECONOMICS_MANIFEST as unknown as WorkerViewManifest).reads, fields: { placement: fields } } }) as WorkerViewManifest;
  const press = (manifest: WorkerViewManifest) => judgePress(placements(), kit, manifest, shown, { as: "set-economics", record: "placement:omar", fields: [{ name: "fixedFee", value: 4000, typed: false, empty: false }] });

  it("is sent as what the record holds only where the view reads that field, so a press tells it nothing it does not read", () => {
    expect(press(reading(["fixedFee"]))).toMatchObject({ ok: true });
    expect(press(reading(["rate"]))).toMatchObject({ ok: false, reason: "untyped" });
  });
});
