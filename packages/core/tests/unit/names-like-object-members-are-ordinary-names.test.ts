import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { placesOf } from "../../src/app-places.js";
import { createViewRegistry } from "../../src/views/types.js";
import { checkApp } from "../../src/cli/check.js";
import { describeApp } from "../../src/cli/describe.js";
import { compileDocument } from "../../src/document/compile-checked.js";
import { editDocument } from "../../src/document/edit.js";
import { appFrom, serializeCompiled } from "../../src/document/compiled.js";
import { search } from "../../src/search.js";
import { seenBy } from "../../src/seen.js";

/*
 * A NAME LIKE AN OBJECT MEMBER IS AN ORDINARY NAME (Graview HQ
 * feature:f-hub-kinds-named-like-object-members). A kind, a field, a role or
 * a place may be called `constructor`, `toString`, `hasOwnProperty` or
 * `valueOf` — a real template keeps F1 constructors — and the store, what a
 * seat sees, search and describe answer for it as for any other name. Only
 * `__proto__` is refused, by name: an object cannot hold it as a key like
 * any other.
 */

const MEMBERS = ["constructor", "toString", "hasOwnProperty", "valueOf"] as const;
const UNDECLARED = ["hasOwnProperty", "__proto__", "isPrototypeOf", "propertyIsEnumerable", "auditor"] as const;
const seat = (...roles: string[]): Principal => ({ kind: "human", id: "person:pat", roles });
const SYSTEM: Principal = { kind: "system", id: "test" };

/* A document can name a kind, a role and a place `constructor`; its fields refuse every member already. */
const recordBook = {
  format: "graview-document",
  formatVersion: 2,
  name: "League record book",
  kinds: {
    constructor: { noun: "constructor", plural: "constructors", label: "{name}", fields: { name: { type: "string", required: true }, base: { type: "string" }, points: { type: "number" }, stage: { type: "enum", options: ["entered", "racing"] } } },
    season: { noun: "season", plural: "seasons", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-constructor": { title: "Add a constructor", creates: "constructor" } },
  views: { items: [{ id: "constructor", title: "Constructor", draws: "columns", bindings: { constructor: { column: "stage" } } }] },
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

/* Declared in TypeScript, every member is a kind and a role. */
const memberKind = (kind: string) =>
  defineNode(kind as "valueOf", {
    fields: z.object({ name: z.string().min(1), base: z.string().optional(), points: z.number().optional() }),
    describe: (node: { name: string }) => node.name,
  } as never);
const addToString = defineMutation("add-to-string", {
  title: "Add a toString",
  creates: ["toString"],
  input: z.object({ name: z.string().min(1), base: z.string().optional(), points: z.number().optional() }),
  apply(ctx: { addNode(node: unknown): void; freshId(name: string, kind: string): string }, args: { readonly name: string; readonly base?: string; readonly points?: number }) {
    ctx.addNode({ id: ctx.freshId(args.name, "toString"), kind: "toString", name: args.name, ...(args.base ? { base: args.base } : {}), ...(args.points !== undefined ? { points: args.points } : {}) } as never);
  },
} as never);
const members = defineApp({
  name: "Members",
  schema: createSchema(MEMBERS.map(memberKind) as never),
  mutations: [addToString],
  policy: {
    roles: ["toString", "valueOf"],
    grants: [{ roles: ["toString"], mutations: "*" }],
    sees: [
      { roles: ["toString"], kinds: [...MEMBERS], hide: ["points"] },
      { roles: ["valueOf"], kinds: ["valueOf"], hide: ["base"] },
      { roles: "*", kinds: ["hasOwnProperty"], hide: ["points"] },
    ],
  },
} as never) as GraviewApp;

const membersStore = () =>
  new Store<AnySchema>({
    schema: members.schema,
    mutations: members.mutations as never,
    ...(members.policy ? { policy: members.policy } : {}),
    snapshot: { nodes: MEMBERS.map((kind) => ({ id: `${kind}:one`, kind, name: `Named ${kind}`, base: "Maranello", points: 7 })) as never, edges: [] },
  });

function compiledBook() {
  const compiled = compileDocument(recordBook);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
  return compiled;
}
const bookStore = (app: GraviewApp) =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "constructor:ferrari", kind: "constructor", name: "Ferrari", base: "Maranello", points: 99, stage: "racing" },
        { id: "constructor:mclaren", kind: "constructor", name: "McLaren", base: "Woking", points: 42, stage: "entered" },
        { id: "season:2026", kind: "season", name: "Season 2026" },
      ] as never,
      edges: [],
    },
  });

/** What a seat is served, as its records' kinds and fields. */
const served = (store: Store<AnySchema>, principal: Principal) =>
  (seenBy(store, principal).graph.allNodes() as unknown as Record<string, unknown>[])
    .map((node) => `${String(node["id"])}: ${Object.keys(node).filter((key) => Object.hasOwn(node, key) && !["id", "kind"].includes(key) && !key.startsWith("_")).sort().join(",")}`)
    .sort();

describe("names like Object members are ordinary names", () => {
  it("compiles and checks a document with a kind, a role and a place named constructor, with no error", () => {
    const compiled = compiledBook();
    expect(compiled.findings.filter((f) => f.severity === "error")).toEqual([]);
    expect(compiled.app.schema.kinds).toContain("constructor");
    expect(placesOf(compiled.app).map((place) => place.slug)).toContain("constructor");
  });

  it("refuses a template or a rule naming a field like a member that the kind does not declare, as any unknown name", () => {
    for (const name of MEMBERS) {
      const compiled = compileDocument({ ...recordBook, kinds: { ...recordBook.kinds, season: { ...recordBook.kinds.season, label: `{${name}}` } } });
      expect(compiled.ok, name).toBe(false);
      expect(compiled.findings.map((f) => f.code), name).toContain("template-field");
    }
  });

  it("edits the views and the list of a kind named constructor, and nothing else", () => {
    const edited = editDocument(compiledBook().document, [{ op: "set-view", kind: "constructor", slot: "card", blocks: [{ title: "{name}" }] }]);
    expect(edited.ok, JSON.stringify(edited)).toBe(true);
    if (!edited.ok) return;
    expect((edited.document.views as Record<string, unknown>)["constructor"]).toEqual({ card: [{ title: "{name}" }] });
    expect(Object.hasOwn(Object, "card")).toBe(false);
    const back = editDocument(edited.document, [{ op: "set-view", kind: "constructor", slot: "card", blocks: null }]);
    // The kind's card goes again, and the app's views stay as they were.
    expect(back.ok && back.document.views).toEqual(recordBook.views);
  });

  it("refuses an edit naming a kind called constructor that the document does not declare, as any unknown kind", () => {
    const base = { format: "graview-document", formatVersion: 1, name: "x", kinds: { thing: { noun: "thing", plural: "things", label: "{name}", fields: { name: { type: "string", required: true } } } } };
    const document = compileDocument(base);
    if (!document.ok) throw new Error("the base compiles");
    for (const edit of [
      { op: "set-label", kind: "constructor", label: "{name}" },
      { op: "rename-kind", kind: "constructor", to: "zz" },
      { op: "add-field", kind: "constructor", field: "size", type: "number" },
      { op: "set-view", kind: "constructor", slot: "card", blocks: [{ title: "{name}" }] },
    ]) {
      const edited = editDocument(document.document, [edit]);
      expect(edited.ok, edit.op).toBe(false);
    }
    // After an edit that replaces the document's kinds, as before it.
    expect(editDocument(document.document, [{ op: "rename-kind", kind: "thing", to: "zz" }, { op: "set-label", kind: "constructor", label: "{name}" }]).ok).toBe(false);
    for (const key of ["label", "size", "card"]) expect(Object.hasOwn(Object, key), key).toBe(false);
  });

  it("refuses a compiled app whose document is torn, rather than throwing", () => {
    for (const document of [undefined, "nope", { name: "x" }]) {
      const read = appFrom({ ...JSON.parse(JSON.stringify(serializeCompiled(compiledBook()))), document });
      expect(read.ok).toBe(false);
    }
  });

  it("reads __proto__ said as words, in a description or an option, as words", () => {
    const words = { ...recordBook, description: "__proto__", kinds: { ...recordBook.kinds, season: { ...recordBook.kinds.season, fields: { ...recordBook.kinds.season.fields, era: { type: "enum", options: ["old", "__proto__"] } } } } };
    expect(compileDocument(words).findings.filter((f) => f.code === "proto-name")).toEqual([]);
  });

  it("checks an app whose kinds and roles are every member name, with no error that names one", () => {
    const errors = checkApp(members).findings.filter((f) => f.severity === "error");
    expect(errors.filter((f) => f.code === "inherited-name")).toEqual([]);
    expect(errors.filter((f) => /__proto__|function|\[object/.test(JSON.stringify(f)))).toEqual([]);
    expect(errors.filter((f) => f.code.includes("proto"))).toEqual([]);
  });

  it("keeps, applies and undoes records of kinds named like members", () => {
    const { app } = compiledBook();
    const store = bookStore(app);
    const added = store.apply({ name: "add-constructor", args: { name: "Williams", base: "Grove" } }, { author: seat("steward") });
    expect(added.ops, JSON.stringify(added)).toHaveLength(1);
    expect(store.graph.nodesOfKind("constructor" as never)).toHaveLength(3);
    expect(store.graph.count("constructor", { archived: "all" })).toBe(3);

    const kept = membersStore();
    // A field its sight keeps from the toString role is not its to write: the system writes every one.
    expect(() => kept.apply({ name: "add-to-string", args: { name: "Rosso", points: 3 } }, { author: seat("toString") })).toThrow(/Invalid arguments/);
    expect(kept.permittedMutations(seat("valueOf")).map((m) => m.name)).not.toContain("add-to-string");
    const made = kept.apply({ name: "add-to-string", args: { name: "Rosso", base: "Maranello", points: 3 } }, { author: SYSTEM });
    expect(made.ops, JSON.stringify(made)).toHaveLength(1);
    const rosso = (kept.graph.nodesOfKind("toString" as never) as unknown as Record<string, unknown>[]).find((node) => node["name"] === "Rosso")!;
    expect(rosso["points"]).toBe(3);
    // A record is written by an edit, whatever its kind is called.
    const edited = kept.apply({ name: "edit-toString", args: { id: rosso["id"], base: "Grove" } }, { author: seat("toString") });
    expect((kept.graph.getNode(String(rosso["id"])) as unknown as Record<string, unknown>)["base"]).toBe("Grove");
    for (const kind of MEMBERS) expect(kept.graph.count(kind, { archived: "all" }), kind).toBe(kind === "toString" ? 2 : 1);
    kept.undo(edited.batch, { author: SYSTEM });
    kept.undo(made.batch, { author: SYSTEM });
    expect(kept.graph.count("toString", { archived: "all" })).toBe(1);
  });

  it("serves each seat what its sight shows of kinds named like members, as declared by roles named like members", () => {
    const store = membersStore();
    expect(served(store, seat())).toEqual(["hasOwnProperty:one: base,name"]);
    expect(served(store, seat("toString"))).toEqual(MEMBERS.map((kind) => `${kind}:one: base,name`).sort());
    expect(served(store, seat("valueOf"))).toEqual(["hasOwnProperty:one: base,name", "valueOf:one: name,points"]);
    // Roles add up: what one keeps, the other shows.
    expect(served(store, seat("toString", "valueOf"))).toContain("valueOf:one: base,name,points");
    const { app } = compiledBook();
    const book = bookStore(app);
    expect(served(book, seat("constructor"))).toEqual(["constructor:ferrari: base,name,stage", "constructor:mclaren: base,name,stage", "season:2026: name"]);
    expect(served(book, seat("steward"))).toContain("constructor:ferrari: base,name,points,stage");
  });

  it("serves a role no sight declares, a member name among them, as the least sight", () => {
    for (const store of [membersStore(), bookStore(compiledBook().app)]) {
      const none = served(store, seat());
      expect(store.kindsKeptFrom(seat())).toEqual(store.kindsKeptFrom(seat()));
      for (const role of UNDECLARED) {
        expect(served(store, seat(role)), role).toEqual(none);
        expect([...store.kindsKeptFrom(seat(role))].sort(), role).toEqual([...store.kindsKeptFrom(seat())].sort());
        expect(store.permittedMutations(seat(role)).map((m) => m.name), role).toEqual(store.permittedMutations(seat()).map((m) => m.name));
        expect(served(store, seat("toString", role)), `toString+${role}`).toEqual(served(store, seat("toString")));
      }
    }
  });

  it("searches kinds named like members, counting each as a number, and a condition on a field named like one matches nothing", () => {
    const store = membersStore();
    // A condition on a field named like a member is one on a field no kind has.
    for (const query of ["Named", "Maranello", "constructor:Maranello", "toString:x", "valueOf>1", "hasOwnProperty:undefined", "points>1", "kind:constructor", "kind:toString", "toString", ""]) {
      for (const principal of [SYSTEM, seat("toString"), seat("valueOf"), seat(), ...UNDECLARED.map((role) => seat(role))]) {
        const found = search(store, query, { principal, archived: "all" });
        expect(typeof found.total, query).toBe("number");
        for (const [kind, count] of Object.entries(found.byKind)) expect(typeof count, `${query} ${kind}`).toBe("number");
        expect(JSON.stringify(found), query).not.toMatch(/function|\[object/);
      }
    }
    expect(search(store, "Named", { principal: SYSTEM, archived: "all" }).byKind).toEqual({ constructor: 1, toString: 1, hasOwnProperty: 1, valueOf: 1 });
    expect(search(store, "Named", { principal: SYSTEM, archived: "all" }).total).toBe(4);
    for (const query of ["constructor:Maranello", "toString:Named", "valueOf>1", "hasOwnProperty:Garage"]) expect(search(store, query, { principal: SYSTEM, archived: "all" }).total, query).toBe(0);
    expect(search(store, "base:Maranello", { principal: SYSTEM, archived: "all" }).total).toBe(4);
    const book = bookStore(compiledBook().app);
    const ferrari = search(book, "Ferrari", { principal: seat("steward") });
    expect(ferrari.byKind).toEqual({ constructor: 1 });
    expect(ferrari.total).toBe(1);
    // A field kept from a seat is no field to it: a constructor finds nothing by points.
    expect(search(book, "points>10", { principal: seat("constructor") }).total).toBe(0);
    expect(search(book, "points>10", { principal: seat("steward") }).total).toBe(2);
  });

  it("describes an app with kinds, roles and places named like members in words", () => {
    for (const app of [members, compiledBook().app]) {
      const said = describeApp(app);
      expect(said).not.toMatch(/function |\[object|native code/);
      for (const principal of [seat("toString"), seat("constructor"), seat("hasOwnProperty")]) expect(describeApp(app, { as: principal as { readonly kind: "human"; readonly roles: readonly string[] } })).not.toMatch(/function |\[object|native code/);
    }
    expect(describeApp(compiledBook().app)).toMatch(/constructor/);
  });
});

describe("graview check refuses __proto__ as a name", () => {
  const protoKind = defineNode("__proto__" as "x", { fields: z.object({ name: z.string() }) } as never);
  const ordinary = defineNode("thing", { fields: z.object({ name: z.string() }) } as never);
  const codes = (app: GraviewApp) => checkApp(app).findings.filter((f) => f.severity === "error" && f.code === "proto-name");

  it("refuses a kind named __proto__", () => {
    const refused = codes(defineApp({ name: "x", schema: createSchema([protoKind, ordinary] as never), mutations: [] } as never) as GraviewApp);
    expect(refused.map((f) => f.message)).toEqual([expect.stringContaining("__proto__")]);
  });

  it("refuses a field named like what every object has, as a document's is", () => {
    const thing = defineNode("thing", { fields: z.object({ name: z.string(), toString: z.string().optional(), constructor: z.string().optional() }) } as never);
    const refused = checkApp(defineApp({ name: "x", schema: createSchema([thing] as never), mutations: [] } as never) as GraviewApp).findings.filter((f) => f.code === "inherited-name");
    expect(refused.map((f) => f.where)).toEqual(['defineNode("thing").fields.toString', 'defineNode("thing").fields.constructor']);
    expect(refused.every((f) => f.severity === "error")).toBe(true);
  });

  it("refuses a field named __proto__", () => {
    const shape = z.object({ name: z.string() });
    Object.defineProperty(shape.shape, "__proto__", { value: z.string().optional(), enumerable: true, configurable: true, writable: true });
    const proto = defineNode("thing", { fields: shape } as never);
    const refused = codes(defineApp({ name: "x", schema: createSchema([proto] as never), mutations: [] } as never) as GraviewApp);
    expect(refused).toHaveLength(1);
    expect(refused[0]!.message).toContain("__proto__");
  });

  it("refuses a role named __proto__", () => {
    const refused = codes(defineApp({ name: "x", schema: createSchema([ordinary] as never), mutations: [], policy: { roles: ["__proto__"], grants: [{ roles: ["__proto__"], mutations: "*" }] } } as never) as GraviewApp);
    expect(refused.length).toBeGreaterThan(0);
    expect(refused[0]!.message).toContain("__proto__");
  });

  it("refuses a place named __proto__", () => {
    const schema = createSchema([ordinary] as never);
    // A place's name is its title's slug, which is never "__proto__"; a host's own registry may still say one.
    const views = { ...createViewRegistry(schema), places: () => [{ kind: "thing", title: "Proto", as: "__proto__" }] };
    const app = defineApp({ name: "x", schema, mutations: [], views } as never) as GraviewApp;
    const refused = codes(app);
    expect(refused.length).toBeGreaterThan(0);
    expect(refused[0]!.message).toContain("__proto__");
  });

  it("refuses __proto__ in a document, by name, as a kind, a field, a role and a place", () => {
    const refusedAt = (document: Record<string, unknown>) => {
      const compiled = compileDocument(JSON.parse(JSON.stringify(document).replace(/"PROTO"/g, '"__proto__"')));
      expect(compiled.ok).toBe(false);
      return compiled.findings.filter((f) => f.code === "proto-name").map((f) => f.path);
    };
    const base = { format: "graview-document", formatVersion: 1, name: "x", kinds: { thing: { noun: "thing", plural: "things", label: "{name}", fields: { name: { type: "string", required: true } } } } };
    expect(refusedAt({ ...base, kinds: { ...base.kinds, PROTO: base.kinds.thing } })).toEqual(["kinds.__proto__"]);
    expect(refusedAt({ ...base, kinds: { thing: { ...base.kinds.thing, fields: { name: { type: "string" }, PROTO: { type: "string" } } } } })).toEqual(["kinds.thing.fields.__proto__"]);
    expect(refusedAt({ ...base, roles: ["PROTO"] })).toEqual(["roles.0"]);
    expect(refusedAt({ ...base, views: { PROTO: {} } })).toEqual(["views.__proto__"]);
  });
});
