// @vitest-environment jsdom
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import "@graview/core/field-sight";
import { describe, expect, it } from "vitest";
import { frameViewCheck } from "../../src/frame-check.js";
import { createKindReads, type KindAnswer } from "../../src/host/kind-reads.js";
import { handedAs, workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import { viewerOf } from "../../src/host/mine.js";
import { createGuestHost } from "../../src/host/session.js";
import { computedOn } from "../../src/host/computed.js";
import { createSchema, defineNode, z } from "@graview/core";
import type { GuestNode, GuestProps, HostMessage } from "../../src/protocol.js";
import { coach, parent, world } from "../../../core/tests/support/hidden-phones.js";

/**
 * A RECORD'S NAME IS WORKED OUT FROM THE FIELDS ITS VIEW READS. A view that
 * lists the fields it reads of a kind (`reads.fields`) is handed each of its
 * records named by the kind's own label from those fields alone, as a seat
 * is named a record from the fields it is served: in its props, a page of
 * its kind, a frame's push, the records a select is filled with and who is
 * looking. A view that lists none of a kind's fields is handed the name as
 * before. Read by three seats: one that sees every field, one whose sight
 * keeps some, and an agent acting for the first.
 */
const agent: Principal = { kind: "agent", id: "agent:helper", onBehalfOf: coach } as Principal;
const SEATS = [coach, parent, agent] as const;
const NUMBERS = /555|0101|777/;
const names: WorkerViewManifest = { name: "contacts", attach: "home", cardinality: "many", reads: { kinds: ["contact"], fields: { contact: ["name"] } } };
const whole: WorkerViewManifest = { name: "contacts", attach: "home", cardinality: "many", reads: { kinds: ["contact"] } };
const contacts = (props: { readonly nodes?: readonly GuestNode[] }) => (props.nodes ?? []).filter((node) => node.kind === "contact");
/** What a contact holding no phone number is named: what a name worked out without one says. */
const unheld = () => contacts(workerViewProps(roster() as never, coach, { manifest: whole }))[0]!.label;

/** A roster whose contacts are named with their phone number, from a declaration: `{name} {phone}`. */
function roster(phone?: string): Store<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Roster",
    kinds: {
      person: { noun: "person", plural: "people", people: true, label: "{name} {phone}", fields: { name: { type: "string", required: true }, phone: { type: "string" } } },
      contact: { noun: "contact", plural: "contacts", label: "{name} {phone}", fields: { name: { type: "string", required: true }, phone: { type: "string" } } },
      task: { noun: "task", plural: "tasks", label: "{title}", fields: { title: { type: "string", required: true } }, edges: { owner: { to: ["contact"] } }, computed: { who: { expr: "first(out('owner'))", label: "Who" }, everyone: { expr: "out('owner')", label: "Everyone" } } },
    },
    acts: { "add-contact": { title: "Add a contact", creates: "contact" } },
    roles: ["coach", "parent"],
    policy: {
      grants: [{ roles: "*", mutations: "*" }],
      sees: [
        { roles: ["coach"], kinds: ["contact", "person", "task"] },
        { roles: ["parent"], kinds: ["contact", "person"], hide: ["phone"] },
        { roles: ["parent"], kinds: ["task"] },
      ],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "contact:doc", kind: "contact", name: "Doc", ...(phone !== undefined ? { phone } : {}) },
        { id: "task:call", kind: "task", title: "Call" },
        { id: "person:cora", kind: "person", name: "Cora", ...(phone !== undefined ? { phone } : {}) },
        { id: "person:pat", kind: "person", name: "Pat", ...(phone !== undefined ? { phone } : {}) },
      ] as never,
      edges: [{ kind: "owner", from: "task:call", to: "contact:doc" }] as never,
    },
  });
}

describe("a record's name, handed to a view that lists the fields it reads", () => {
  it("is worked out from the fields it lists alone, for every seat, by a label written in code", () => {
    for (const seat of SEATS) {
      const handed = contacts(workerViewProps(world("555 0101") as never, seat, { manifest: names }));
      expect(handed.map((one) => one.label)).toEqual(["Doc"]);
      expect(JSON.stringify(handed)).not.toMatch(NUMBERS);
    }
  });

  it("is worked out from the fields it lists alone, for every seat, by a label a declaration writes", () => {
    for (const seat of SEATS) {
      const handed = contacts(workerViewProps(roster("555 0101") as never, seat, { manifest: names }));
      expect(handed).toHaveLength(1);
      expect(handed[0]!.label).toBe(unheld());
      expect(JSON.stringify(handed)).not.toMatch(NUMBERS);
    }
  });

  it("is the same whatever the fields it does not list hold, and the same as a seat that may not see them is named", () => {
    for (const seat of SEATS) {
      const one = JSON.stringify(contacts(workerViewProps(roster("555 0101") as never, seat, { manifest: names })));
      expect(one).toBe(JSON.stringify(contacts(workerViewProps(roster("777 0202") as never, seat, { manifest: names }))));
      expect(one).toBe(JSON.stringify(contacts(workerViewProps(roster("555 0101") as never, parent, { manifest: whole }))));
    }
  });

  it("is the name as before where the view lists none of the kind's fields: whole for a seat that sees them, without them for one that may not", () => {
    expect(contacts(workerViewProps(roster("555 0101") as never, coach, { manifest: whole }))[0]!.label).toContain("555 0101");
    expect(contacts(workerViewProps(roster("555 0101") as never, parent, { manifest: whole }))[0]!.label).not.toMatch(NUMBERS);
  });

  it("is worked out from those fields in a page of the kind, and its order by name is the name it is handed", () => {
    const store = roster("555 0101");
    for (const seat of SEATS) {
      const reads = createKindReads({ store, principal: () => seat, seat: () => viewerOf(seat), manifest: names, plain: () => handedAs(store, seat, {}, undefined, names.reads) });
      const answer: KindAnswer = reads.kind("contact", { order: "label" });
      if (!answer.ok) throw new Error(answer.sentence);
      expect(JSON.stringify(answer.page.nodes)).not.toMatch(NUMBERS);
      expect(answer.page.nodes.map((one) => one.label)).toEqual([unheld()]);
    }
  });

  it("is worked out from those fields in a frame's push", () => {
    for (const seat of SEATS) {
      const said: HostMessage[] = [];
      const host = createGuestHost({ store: roster("555 0101"), principal: seat, view: "contacts", nonce: "n", send: (message) => said.push(message), input: () => ({ nodes: [{ id: "contact:doc" }] }), reads: { kinds: ["contact"], fields: { contact: ["name"] } } });
      host.push();
      host.dispose();
      const props = (said[0] as { props: GuestProps }).props;
      expect(contacts(props).map((one) => one.label)).toEqual([unheld()]);
      // Who is looking is named as the people kind is read, which this frame lists no fields of.
      expect(JSON.stringify(props.nodes)).not.toMatch(NUMBERS);
    }
  });

  it("names who is looking from the fields it lists of the people kind", () => {
    const seat: Principal = { kind: "human", id: "person:cora", roles: ["coach"] };
    const people: WorkerViewManifest = { name: "people", attach: "home", cardinality: "many", reads: { kinds: ["person"], fields: { person: ["name"] } } };
    const props = workerViewProps(roster("555 0101") as never, seat, { manifest: people });
    expect(JSON.stringify(props)).not.toMatch(NUMBERS);
    expect(JSON.stringify(workerViewProps(roster("555 0101") as never, seat, { manifest: { ...people, reads: { kinds: ["person"] } } }))).toMatch(NUMBERS);
  });
});

describe("a record a computed value names, handed to a view that lists the fields of its kind", () => {
  it("is named from those fields, alone and in a set, for every seat", () => {
    const manifest: WorkerViewManifest = { name: "task", attach: "task", cardinality: "one", reads: { kinds: ["contact"], edges: ["owner"], fields: { task: ["title", "who", "everyone"], contact: ["name"] } } };
    for (const seat of SEATS) {
      const store = roster("555 0101");
      const task = workerViewProps(store as never, seat, { manifest, input: { node: { id: "task:call" } }, computed: computedOn(store.schema) }).node!;
      expect(JSON.stringify(task)).not.toMatch(NUMBERS);
      expect(task).toMatchObject({ who: { id: "contact:doc", kind: "contact", label: unheld() }, everyone: [{ id: "contact:doc", kind: "contact", label: unheld() }] });
    }
  });
});

describe("a stored value shaped like a named record", () => {
  it("is handed as the record holds it, never named again by the host", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string(), held: z.unknown().optional() }), label: (node) => (node as { title: string }).title });
    const stored = { id: "note:b", kind: "note", label: "Whatever was written" };
    const store = new Store<AnySchema>({ schema: createSchema([note]) as unknown as AnySchema, snapshot: { nodes: [{ id: "note:a", kind: "note", title: "A", held: stored }, { id: "note:b", kind: "note", title: "B" }] as never, edges: [] } });
    const handed = workerViewProps(store as never, coach, { manifest: { name: "notes", attach: "home", cardinality: "many", reads: { kinds: ["note"], fields: { note: ["title", "held"] } } } }).nodes!;
    expect(handed.find((one) => one.id === "note:a")).toMatchObject({ held: stored });
  });
});

describe("a label written in code that reads a field the view does not list", () => {
  it("names the record by its id where it cannot name it without that field, and hands the rest as before", () => {
    const task = defineNode("task", { fields: z.object({ title: z.string(), status: z.string() }), label: (node) => (node as { title: string }).title.slice(0, 60) });
    const store = new Store<AnySchema>({ schema: createSchema([task]) as unknown as AnySchema, snapshot: { nodes: [{ id: "task:a", kind: "task", title: "Ring the plumber", status: "open" }] as never, edges: [] } });
    const handed = workerViewProps(store as never, coach, { manifest: { name: "tasks", attach: "home", cardinality: "many", reads: { kinds: ["task"], fields: { task: ["status"] } } } }).nodes!;
    expect(handed).toEqual([{ id: "task:a", kind: "task", label: "task:a", status: "open" }].map((one) => expect.objectContaining(one)));
  });
});

describe("a frame view whose kind is named from a field it does not list", () => {
  it("is warned that its records are named without it, and a view that lists it is not", () => {
    const store = roster("555 0101");
    const warned = frameViewCheck({ name: "contacts", attach: "home", cardinality: "many", reads: { kinds: ["contact"], fields: { contact: ["name"] } } } as never, store as never, undefined);
    const said = warned.warnings.filter((one) => one.code === "frame-reads-label-unread");
    expect(said).toHaveLength(1);
    expect(said[0]!.message).toContain('"phone"');
    const listed = frameViewCheck({ name: "contacts", attach: "home", cardinality: "many", reads: { kinds: ["contact"], fields: { contact: ["name", "phone"] } } } as never, store as never, undefined);
    expect(listed.warnings.some((one) => one.code === "frame-reads-label-unread")).toBe(false);
    const none = frameViewCheck({ name: "contacts", attach: "home", cardinality: "many", reads: { kinds: ["contact"] } } as never, store as never, undefined);
    expect(none.warnings.some((one) => one.code === "frame-reads-label-unread")).toBe(false);
  });
});
