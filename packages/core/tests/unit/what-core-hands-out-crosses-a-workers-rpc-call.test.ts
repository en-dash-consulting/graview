import { deserialize, serialize } from "node:v8";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/document/compile-checked.js";
import { compileDocumentWithoutCheck } from "../../src/document/compile.js";
import { readDocument } from "../../src/document/read.js";
import { appFrom, serializeCompiled } from "../../src/document/compiled.js";
import { editDocument } from "../../src/document/edit.js";
import { toDocument } from "../../src/document/to-document.js";
import { Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { unreadFor } from "../../src/rooms/read.js";
import { choiceWords } from "../../src/schema/choice-words.js";

/*
 * WHAT CORE HANDS A HOST IS PLAIN DATA (Graview HQ
 * feature:f-public-values-cross-workerd-rpc). Graview Cloud hands a
 * document, a compiled app and their parts across a Workers RPC call, which
 * copies only objects whose prototype is Object's. Node's `v8.serialize` is
 * the serializer workerd builds on; it copies an object with no prototype
 * into a plain one, so a value that had one does not come back equal to
 * itself. Names like `constructor` are where core keeps tables with no
 * prototype inside, so they are what this app is named with.
 */

const recordBook = {
  format: "graview-document",
  formatVersion: 2,
  name: "League record book",
  kinds: {
    constructor: { noun: "constructor", plural: "constructors", label: "{name}", fields: { name: { type: "string", required: true }, base: { type: "string" }, points: { type: "number" }, stage: { type: "enum", options: ["entered", "racing"] } }, edges: { rival: { to: ["constructor"], cardinality: "many" } } },
    season: { noun: "season", plural: "seasons", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-constructor": { title: "Add a constructor", creates: "constructor" } },
  views: { constructor: { card: [{ title: "{name}" }] } },
  roles: ["steward", "constructor"],
  policy: {
    grants: [{ roles: ["steward"], mutations: "*" }],
    sees: [
      { roles: ["steward"], kinds: ["constructor", "season"] },
      { roles: ["constructor"], kinds: ["constructor"], hide: ["points"] },
      { roles: "*", kinds: ["season"] },
    ],
  },
};

/** Every path in `value` to an object with no prototype. */
function prototypeless(value: unknown, path = "", seen = new Set<object>()): string[] {
  if (value === null || typeof value !== "object" || seen.has(value)) return [];
  seen.add(value);
  const here = Object.getPrototypeOf(value) === null ? [path || "(the value)"] : [];
  return [...here, ...Object.entries(value).flatMap(([key, item]) => prototypeless(item, `${path}.${key}`, seen))];
}

/** `value` as a Workers RPC call hands it on: serialized by V8 and read back. */
const acrossRpc = <T>(value: T): T => deserialize(serialize(value)) as T;

/**
 * Where `back` differs from `value`: a value, a prototype, a key. Said here
 * rather than by `toStrictEqual`, which compares two objects' `constructor`
 * members, and a kind named `constructor` is a different object once copied.
 */
function differences(value: unknown, back: unknown, path = ""): string[] {
  if (value === null || typeof value !== "object" || back === null || typeof back !== "object") return Object.is(value, back) ? [] : [`${path || "(the value)"}: ${String(value)} came back ${String(back)}`];
  const out: string[] = [];
  if (Object.getPrototypeOf(value) !== Object.getPrototypeOf(back)) out.push(`${path || "(the value)"}: its prototype changed`);
  if (Array.isArray(value) !== Array.isArray(back)) out.push(`${path || "(the value)"}: a list came back as no list, or the other way`);
  const keys = Reflect.ownKeys(value).map(String);
  const backKeys = Reflect.ownKeys(back).map(String);
  if (keys.join("\n") !== backKeys.join("\n")) out.push(`${path || "(the value)"}: its keys ${JSON.stringify(keys)} came back ${JSON.stringify(backKeys)}`);
  for (const key of keys) out.push(...differences((value as Record<string, unknown>)[key], (back as Record<string, unknown>)[key], `${path}.${key}`));
  return out;
}

function compiled() {
  const made = compileDocument(recordBook);
  if (!made.ok) throw new Error(JSON.stringify(made.findings.filter((f) => f.severity === "error")));
  return made;
}

describe("what core hands out crosses a Workers RPC call", () => {
  const handedOut = (): readonly (readonly [string, unknown])[] => {
    const made = compiled();
    const edited = editDocument(made.document, [{ op: "set-view", kind: "constructor", slot: "row", blocks: [{ title: "{name}" }] }, { op: "add-field", kind: "constructor", field: "founded", type: "date" }]);
    if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
    const unchecked = compileDocumentWithoutCheck(recordBook);
    if (!unchecked.ok) throw new Error("the document compiles");
    const serialized = serializeCompiled(made);
    const fromPlan = appFrom(JSON.parse(JSON.stringify(serialized)));
    if (!fromPlan.ok) throw new Error("the compiled app builds");
    const store = new Store<AnySchema>({ schema: made.app.schema, mutations: (made.app.mutations ?? []) as never, ...(made.app.policy ? { policy: made.app.policy } : {}) });
    return [
      ["compileDocument's document and findings", { document: made.document, findings: made.findings, sights: made.sights }],
      ["compileDocumentWithoutCheck's document", unchecked.document],
      ["readDocument's document", readDocument(recordBook).document],
      ["editDocument's document", edited.document],
      ["editDocument's whole outcome", edited],
      ["the compiled app's data (serializeCompiled)", serialized],
      ["appFrom's document", fromPlan.document],
      ["toDocument of a compiled app", toDocument(made.app as GraviewApp).document],
      ["choiceWords", choiceWords(store.schema as never, ["constructor"])],
      ["unreadFor", unreadFor("person:pat", { nodesOfKind: () => [] }, {})],
    ];
  };

  it("hands out no object without a prototype, for an app with a kind and a role named constructor", () => {
    for (const [name, value] of handedOut()) expect(prototypeless(value), name).toEqual([]);
  });

  it("hands out values that survive v8.serialize and v8.deserialize unchanged", () => {
    for (const [name, value] of handedOut()) expect(differences(value, acrossRpc(value)), name).toEqual([]);
  });

  it("hands out a document whose kind named constructor is its own, read back as it was", () => {
    const back = acrossRpc(compiled().document);
    expect(Object.hasOwn(back.kinds, "constructor")).toBe(true);
    expect(Object.keys(back.kinds)).toEqual(["constructor", "season"]);
    // Compiled again from what came back, it is the same app.
    const again = compileDocument(back);
    expect(again.ok).toBe(true);
    expect(again.ok && again.app.schema.kinds).toContain("constructor");
  });

  it("still refuses an edit naming a kind called constructor that a plain document does not declare", () => {
    const base = { format: "graview-document", formatVersion: 2, name: "x", kinds: { thing: { noun: "thing", plural: "things", label: "{name}", fields: { name: { type: "string", required: true } } } } };
    const made = compileDocument(base);
    if (!made.ok) throw new Error("the base compiles");
    expect(Object.getPrototypeOf(made.document.kinds)).toBe(Object.prototype);
    expect(editDocument(acrossRpc(made.document), [{ op: "set-label", kind: "constructor", label: "{name}" }]).ok).toBe(false);
    expect(editDocument(acrossRpc(made.document), [{ op: "add-field", kind: "toString", field: "size", type: "number" }]).ok).toBe(false);
  });

  it("judges what a document says it was renamed from against a previous version handed as plain data", () => {
    const thing = { noun: "thing", plural: "things", label: "{name}", fields: { name: { type: "string", required: true } } };
    const previous = acrossRpc(readDocument({ format: "graview-document", formatVersion: 2, name: "x", kinds: { thing } }).document!);
    // A kind named constructor, new in this version, says its field was another: there was no constructor before.
    const added = compileDocument({ format: "graview-document", formatVersion: 2, name: "x", kinds: { thing, constructor: { ...thing, fields: { title: { type: "string", required: true, renamedFrom: "name" } }, label: "{title}" } } }, { previous });
    expect(added.findings.map((f) => f.code)).toContain("renamed-from-nothing");
    // A kind that says it was constructor, which the previous version never had.
    const renamed = compileDocument({ format: "graview-document", formatVersion: 2, name: "x", kinds: { team: { ...thing, renamedFrom: "constructor" } } }, { previous });
    expect(renamed.ok).toBe(false);
    expect(renamed.findings.map((f) => f.path)).toContain("kinds.team.renamedFrom");
  });
});
