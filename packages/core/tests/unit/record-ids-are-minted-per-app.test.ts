import { afterEach, describe, expect, it, vi } from "vitest";
import { bindSchema, createSchema, defineNode, seatMark, Store, z, type Policy, type Principal } from "../../src/index.js";

/**
 * RECORD IDS ARE MINTED PER APP. A seat that does not see every record of a
 * kind mints ids of its own, `<kind>:<name>.<mark>`; the mark is keyed by a
 * secret of the app's own (`StoreOptions.seatMarks`), so one seat's mark in
 * one app is not its mark in another, and is the same within an app.
 */
const note = defineNode("note", { fields: z.object({ label: z.string().min(1) }) });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label });
  },
});
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["writer"], kinds: ["note"], own: true }] };
const ada: Principal = { kind: "human", id: "person:ada", roles: ["writer"] };
const bo: Principal = { kind: "human", id: "person:bo", roles: ["writer"] };

const app = (secret?: string) => new Store({ schema, mutations: [jot], policy, ...(secret ? { seatMarks: (me: string) => seatMark(me, secret) } : {}) });
const minted = (store: Store<typeof schema>, by: Principal, label: string) => store.apply({ name: "jot", args: { label } }, { author: by }).minted![0]!;
const markOf = (id: string) => id.slice(id.lastIndexOf(".") + 1);

describe("record ids are minted per app", () => {
  it("marks one seat's ids alike within an app, and differently in another", () => {
    const one = app("first app's own");
    const other = app("second app's own");
    const here = minted(one, ada, "Cake");
    expect(here).toMatch(/^note:cake\.[0-9a-z]{7}$/);
    expect(markOf(minted(one, ada, "Band"))).toBe(markOf(here));
    expect(markOf(minted(other, ada, "Cake"))).not.toBe(markOf(here));
    expect(markOf(minted(one, bo, "Cake"))).not.toBe(markOf(here));
  });

  it("marks with the secret the host keeps, and the store says the mark it mints with", () => {
    const store = app("the app's own");
    const id = minted(store, ada, "Cake");
    expect(markOf(id)).toBe(seatMark("person:ada", "the app's own"));
    expect(store.seatMarkOf(ada)).toBe(markOf(id));
    expect(store.seatMarkOf("person:ada")).toBe(markOf(id));
  });

  it("is not the same mark under any other secret, or under none said", () => {
    const mark = seatMark("person:ada", "the app's own");
    for (const other of ["the app's own ", "another", "person:ada"]) expect(seatMark("person:ada", other)).not.toBe(mark);
    // Two stores no host gave a secret mark the same seat apart.
    expect(markOf(minted(app(), ada, "Cake"))).not.toBe(markOf(minted(app(), ada, "Cake")));
  });

  it("lets a seat ask for an id of its own by its mark here, and no other", () => {
    const store = app("the app's own");
    const own = `note:milk.${store.seatMarkOf(ada)}`;
    store.apply({ name: "jot", args: { id: own, label: "Milk" } }, { author: ada });
    expect(store.graph.getNode(own)).toBeDefined();
    expect(() => store.apply({ name: "jot", args: { id: `note:bread.${seatMark("person:ada", "another")}`, label: "Bread" } }, { author: ada })).toThrow(/makes its own id here/);
  });

  it("refuses to mark without the app's secret, so a host still calling it with one argument is told", () => {
    expect(() => (seatMark as (me: string) => string)("person:ada")).toThrow(/takes the app's own secret/);
    expect(() => seatMark("person:ada", "")).toThrow(/takes the app's own secret/);
  });
});

describe("a store that marks with a secret of its own says so in development", () => {
  const was = process.env["NODE_ENV"];
  afterEach(() => {
    process.env["NODE_ENV"] = was;
    vi.restoreAllMocks();
  });
  const warnings = (env: string, store: () => Store<typeof schema>) => {
    process.env["NODE_ENV"] = env;
    vi.restoreAllMocks();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const opened = store();
    minted(opened, ada, "Cake");
    minted(opened, bo, "Band");
    return warn.mock.calls.map((call) => String(call[0]));
  };

  it("once per store, naming StoreOptions.seatMarks, where no host handed it one", () => {
    const said = warnings("development", () => app());
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/StoreOptions\.seatMarks/);
    expect(warnings("development", () => app())).toHaveLength(1);
  });

  it("not where the host hands one, in production, or in a store whose seats see every record", () => {
    expect(warnings("development", () => app("the app's own"))).toEqual([]);
    expect(warnings("production", () => app())).toEqual([]);
    expect(warnings("development", () => new Store({ schema, mutations: [jot], policy: { grants: policy.grants } }))).toEqual([]);
  });
});
