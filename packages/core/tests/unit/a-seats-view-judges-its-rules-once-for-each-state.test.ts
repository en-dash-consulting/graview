import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, nodeRef, Store, z, type Principal } from "../../src/index.js";

/*
 * A SEAT'S VIEW JUDGES ITS RULES ONCE FOR EACH STATE, AS THE STORE DOES
 * (HQ feature:f-static-pages-judge-rules-once).
 *
 * A store keeps what its rules judged over its own graph while nothing it
 * reads has moved. A seat's view (`seenBy`) judges over the graph that seat
 * is served, not the store's, so under a sight it judged afresh every time
 * it was asked: an export of a large app as one seat judged every rule over
 * every record once for each record's page. Its answer is kept as the
 * store's is, one for each seat, and judged again once anything it reads
 * moves — and each seat is still told only the problems of what it sees.
 */
const film = defineNode("film", { fields: z.object({ label: z.string(), status: z.enum(["selected", "declined"]), secret: z.boolean() }), plural: "Films" });
const schema = createSchema([film]);
const { defineMutation, defineInvariant } = bindSchema(schema);
const select = defineMutation("select-film", { title: "Select a film", input: z.object({ filmId: nodeRef(["film"]) }), apply: (ctx, args) => ctx.patchNode(args.filmId, { status: "selected" }) });
const reveal = defineMutation("reveal-film", { title: "Reveal a film", input: z.object({ filmId: nodeRef(["film"]) }), apply: (ctx, args) => ctx.patchNode(args.filmId, { secret: false }) });

const FILMS = Array.from({ length: 20 }, (_, at) => ({ id: `f${at}`, kind: "film", label: `Film ${at}`, status: at < 2 ? "selected" : "declined", secret: at === 1 }));
const keeper: Principal = { kind: "human", id: "u-keeper", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "u-reader", roles: ["reader"] };

function counted() {
  const judged = { count: 0 };
  const unscreened = defineInvariant("unscreened", {
    label: "A selected film is not screened",
    scope: { kind: "film" },
    evaluate({ subject }) {
      judged.count += 1;
      return subject.status === "selected" ? [{ invariant: "unscreened", subjectId: subject.id, label: subject.label, message: `${subject.label} is not screened`, nodeIds: [subject.id], repairs: [] }] : [];
    },
  });
  const store = new Store({
    schema,
    mutations: [select, reveal],
    invariants: [unscreened],
    policy: {
      grants: [{ roles: ["keeper"], mutations: "*" as const }],
      sees: [
        { roles: ["keeper"], kinds: ["film"] },
        { roles: ["reader"], kinds: ["film"], where: { field: "secret", is: [false] } },
      ],
    },
    snapshot: { nodes: structuredClone(FILMS) as never, edges: [] },
  });
  return { store, judged };
}

const subjects = (store: Store<never>, seat: Principal) => store.seenBy(seat).violations().map((violation) => violation.subjectId);

describe("a seat's view judges its rules once for each state", () => {
  it("judges once for each seat, however many times that seat asks with nothing changed", () => {
    const { store, judged } = counted();
    const seen = store.seenBy(reader);
    seen.violations();
    const once = judged.count;
    expect(once).toBeGreaterThan(0);
    for (let ask = 0; ask < 10; ask++) seen.violations();
    expect(judged.count).toBe(once);
  });

  it("tells each seat only the problems of what it sees, from its own judgment", () => {
    const { store } = counted();
    expect(subjects(store as never, keeper)).toEqual(["f0", "f1"]);
    expect(subjects(store as never, reader)).toEqual(["f0"]);
    // Asked again, each keeps to its own.
    expect(subjects(store as never, keeper)).toEqual(["f0", "f1"]);
    expect(subjects(store as never, reader)).toEqual(["f0"]);
  });

  it("judges again once a record is written, or what the seat may see moves", () => {
    const { store, judged } = counted();
    expect(subjects(store as never, reader)).toEqual(["f0"]);
    store.apply({ name: "select-film", args: { filmId: "f5" } }, { author: keeper });
    expect(subjects(store as never, reader)).toEqual(["f0", "f5"]);
    // A record the reader could not see comes into its sight: its problem with it.
    store.apply({ name: "reveal-film", args: { filmId: "f1" } }, { author: keeper });
    expect(subjects(store as never, reader)).toEqual(["f0", "f1", "f5"]);
    const after = judged.count;
    subjects(store as never, reader);
    expect(judged.count).toBe(after);
  });

  it("hands each caller an array of its own", () => {
    const { store } = counted();
    const first = store.seenBy(reader).violations();
    first.length = 0;
    expect(subjects(store as never, reader)).toEqual(["f0"]);
  });
});
