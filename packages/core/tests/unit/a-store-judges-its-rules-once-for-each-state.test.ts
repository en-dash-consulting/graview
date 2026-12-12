import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, isoToday, nodeRef, sayingIn, Store, z } from "../../src/index.js";

/*
 * A STORE JUDGES ITS RULES ONCE FOR EACH STATE (HQ feature:f-hq-feels-laggy).
 *
 * On a large app — some 2,000 records, seventeen rules — every keystroke in
 * a field and every lease another session renewed had an open page judge
 * every rule over every record several times over: before and after the
 * apply, for the page's standing, a record's facts and the bar's count.
 * Asked again with nothing moved, the store hands back what it judged;
 * anything that moves the answer — a record written, a change put back,
 * the day turning — has it judged again; and a rule that reads the time of
 * day is judged fresh every time, since the clock moves it with nothing
 * else moved.
 */
const film = defineNode("film", { fields: z.object({ label: z.string(), status: z.enum(["selected", "declined"]), until: z.string().optional() }), plural: "Films" });
const screening = defineNode("screening", { fields: z.object({ label: z.string() }), edges: { shows: { to: ["film"], description: "the film it shows" } }, plural: "Screenings" });
const schema = createSchema([film, screening]);
const { defineMutation, defineInvariant } = bindSchema(schema);
const select = defineMutation("select-film", { title: "Select a film", input: z.object({ filmId: nodeRef(["film"]) }), apply: (ctx, args) => ctx.patchNode(args.filmId, { status: "selected" }) });
const schedule = defineMutation("schedule", {
  title: "Schedule a screening",
  creates: ["screening"],
  input: z.object({ filmId: nodeRef(["film"]) }),
  apply(ctx, args) {
    const id = ctx.freshId("screening", "screening");
    ctx.addNode({ id, kind: "screening", label: "A screening" });
    ctx.addEdge({ kind: "shows", from: id, to: args.filmId });
  },
});
const failing = defineMutation("select-then-fail", {
  title: "Select, then fail",
  input: z.object({ filmId: nodeRef(["film"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.filmId, { status: "selected" });
    ctx.patchNode("no-such-film", { status: "selected" });
  },
});

const FILMS = Array.from({ length: 20 }, (_, at) => ({ id: `f${at}`, kind: "film", label: `Film ${at}`, status: "declined" }));

/** A store whose rule counts the records it judges, and whose clock rule (when asked for) says it reads the clock. */
function counted(options: { readonly clock?: boolean } = {}) {
  const judged = { count: 0 };
  const screened = defineInvariant("screened", {
    label: "Every selected film is screened",
    scope: { kind: "film" },
    repairs: ["schedule"],
    ...(options.clock ? { readsTheClock: true } : {}),
    evaluate({ graph, subject }) {
      judged.count += 1;
      if (subject.status !== "selected" || graph.in(subject.id, "shows").length > 0) return [];
      return [{ invariant: "screened", subjectId: subject.id, label: subject.label, message: `"${subject.label}" is selected and not screened since 2026-08-28`, nodeIds: [subject.id], repairs: [{ mutation: "schedule", args: { filmId: subject.id }, label: "Schedule it" }] }];
    },
  });
  const store = new Store({ schema, mutations: [select, schedule, failing], invariants: [screened], snapshot: { nodes: structuredClone(FILMS) as never, edges: [] } });
  return { store, judged };
}

describe("a store judges its rules once for each state", () => {
  it("judges every record once, however many times it is asked with nothing changed", () => {
    const { store, judged } = counted();
    store.violations();
    expect(judged.count).toBe(FILMS.length);
    for (let ask = 0; ask < 10; ask++) store.violations();
    expect(judged.count).toBe(FILMS.length);
  });

  it("judges again once a record is written, and answers what holds after it", () => {
    const { store, judged } = counted();
    expect(store.violations()).toEqual([]);
    store.apply({ name: "select-film", args: { filmId: "f3" } });
    expect(store.violations().map((violation) => violation.subjectId)).toEqual(["f3"]);
    const after = judged.count;
    store.violations();
    expect(judged.count).toBe(after);
    store.apply({ name: "schedule", args: { filmId: "f3" } });
    expect(store.violations()).toEqual([]);
  });

  it("asks an apply's 'before' of what it already judged", () => {
    const { store, judged } = counted();
    store.violations();
    const once = judged.count;
    store.apply({ name: "select-film", args: { filmId: "f1" } });
    // The apply judges once, after the change: what stood before was already judged.
    expect(judged.count - once).toBe(FILMS.length);
    store.violations();
    expect(judged.count - once).toBe(FILMS.length);
  });

  it("judges again after a change refused part way is put back, and answers what stands", () => {
    const { store } = counted();
    store.apply({ name: "select-film", args: { filmId: "f2" } });
    expect(store.violations().map((violation) => violation.subjectId)).toEqual(["f2"]);
    expect(() => store.apply({ name: "select-then-fail", args: { filmId: "f5" } })).toThrow();
    expect(store.violations().map((violation) => violation.subjectId)).toEqual(["f2"]);
  });

  it("says its problems again in the locale a page reads them in", () => {
    const { store } = counted();
    store.apply({ name: "select-film", args: { filmId: "f6" } });
    const inEnglish = store.violations()[0]!.message;
    const inGerman = sayingIn({ reader: "de-DE" }, () => store.violations()[0]!.message);
    expect(inGerman).not.toBe(inEnglish);
    expect(store.violations()[0]!.message).toBe(inEnglish);
  });

  it("hands each caller an array of its own", () => {
    const { store } = counted();
    store.apply({ name: "select-film", args: { filmId: "f4" } });
    const first = store.violations();
    first.length = 0;
    expect(store.violations().map((violation) => violation.subjectId)).toEqual(["f4"]);
  });

  it("judges a rule that reads the clock fresh every time", () => {
    const { store, judged } = counted({ clock: true });
    store.violations();
    store.violations();
    expect(judged.count).toBe(FILMS.length * 2);
  });

  it("judges a rule in the rule language that calls now() fresh every time, and one that reads today() once a day", () => {
    const rule = (require: string) => ({ name: "r", scope: { kind: "film" }, shape: { over: "film", require: { t: "call", fn: require, args: [] } }, evaluate: () => [] });
    let calls = 0;
    const store = (fn: string) =>
      new Store({ schema, mutations: [select], invariants: [{ ...rule(fn), evaluate: () => (calls++, []) } as never], snapshot: { nodes: structuredClone(FILMS) as never, edges: [] } });
    const now = store("now");
    now.violations();
    now.violations();
    expect(calls).toBe(FILMS.length * 2);
    calls = 0;
    const today = store("today");
    today.violations();
    today.violations();
    expect(calls).toBe(FILMS.length);
  });

  it("says the day in a zone as it turns, though it is asked once a minute", () => {
    const NY = "America/New_York";
    expect(isoToday(NY, Date.parse("2026-10-17T03:59:00Z"))).toBe("2026-10-16");
    expect(isoToday(NY, Date.parse("2026-10-17T03:59:59Z"))).toBe("2026-10-16");
    expect(isoToday(NY, Date.parse("2026-10-17T04:00:00Z"))).toBe("2026-10-17");
    expect(isoToday("Asia/Kolkata", Date.parse("2026-10-17T18:29:00Z"))).toBe("2026-10-17");
    expect(isoToday("Asia/Kolkata", Date.parse("2026-10-17T18:30:00Z"))).toBe("2026-10-18");
    expect(isoToday(NY, Date.parse("2026-10-17T03:59:30Z"))).toBe("2026-10-16");
  });
});
