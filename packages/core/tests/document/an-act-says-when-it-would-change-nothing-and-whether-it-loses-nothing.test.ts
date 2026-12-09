import { describe, expect, it } from "vitest";
import { checkApp, compileDocument, describeApp } from "../../src/check.js";
import { defineMutation, Store, z, type AnySchema } from "../../src/index.js";
import { mayRun, mayRunEach } from "../../src/seat.js";

/**
 * AN ACT'S CHECK SAYS WHEN IT WOULD CHANGE NOTHING, AND WHETHER IT LOSES
 * NOTHING (HQ feature:f-act-would-change-nothing): "Decline" on a vendor
 * already declined is answered `unchanged` with a sentence, not `allowed`;
 * and every act says `losesNothing`, worked out from what it does and
 * overridable in the declaration, which `graview check` holds to the act.
 */
const document = (acts: Record<string, unknown> = {}) => ({
  format: "graview-document",
  formatVersion: 1,
  name: "Wedding",
  kinds: {
    vendor: {
      fields: {
        name: { type: "string", required: true },
        status: { type: "enum", options: ["asked", "booked", "declined"], default: "asked" },
        notes: { type: "text" },
        decidedOn: { type: "date" },
      },
      edges: { backup: { to: ["vendor"] } },
    },
  },
  acts: {
    "add-vendor": { title: "Add a vendor", creates: "vendor", description: "Add one." },
    decline: { title: "Decline", on: "vendor", sets: { status: "declined", decidedOn: "$today" }, description: "Say no to it." },
    book: { title: "Book", on: "vendor", sets: { status: "booked" }, description: "Book it." },
    "write-notes": { title: "Write notes", on: "vendor", args: { words: { type: "string", required: true } }, sets: { notes: "$words" }, description: "Write over its notes." },
    "drop-vendor": { title: "Drop", on: "vendor", removes: true, description: "Take it out." },
    "unlink-backup": { title: "No backup", on: "vendor", args: { other: {} }, severs: "backup", description: "Unlink its backup." },
    ...acts,
  },
});

const compiled = (acts?: Record<string, unknown>) => {
  const made = compileDocument(document(acts) as never);
  if (!made.ok) throw new Error(JSON.stringify(made.findings.filter((f) => f.severity === "error")));
  return made;
};

const store = () => {
  const { app } = compiled();
  const s = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [] });
  s.apply({ name: "add-vendor", args: { id: "vendor:bloom", name: "Bloom & Co" } });
  return s;
};
const seat = { kind: "human" as const, id: "nick" };

describe("an act whose fixed values already hold would change nothing", () => {
  it("answers unchanged, in a sentence naming the record and what already holds, not allowed", () => {
    const s = store();
    expect(mayRun(s, seat, { act: "decline", record: "vendor:bloom" })).toEqual({ answer: "allowed" });
    s.apply({ name: "decline", args: { id: "vendor:bloom" } });
    const answer = mayRun(s, seat, { act: "decline", record: "vendor:bloom" });
    expect(answer.answer).toBe("unchanged");
    expect(answer.answer === "unchanged" && answer.message).toMatch(/^"Decline" would change nothing: Bloom & Co's status is already declined/);
    // Another act on the same record still changes it.
    expect(mayRun(s, seat, { act: "book", record: "vendor:bloom" })).toEqual({ answer: "allowed" });
  });

  it("is said act by act by mayRunEach", () => {
    const s = store();
    s.apply({ name: "book", args: { id: "vendor:bloom" } });
    expect(mayRunEach(s, seat, [{ act: "book", record: "vendor:bloom" }, { act: "decline", record: "vendor:bloom" }]).map((one) => one.answer)).toEqual(["unchanged", "allowed"]);
  });

  it("is distinct from a refusal: a seat refused is still told it is refused", () => {
    const { app } = compiled();
    const s = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: { roles: ["guest"], grants: [{ roles: ["guest"], mutations: ["add-vendor"] }] } as never });
    s.apply({ name: "add-vendor", args: { id: "vendor:bloom", name: "Bloom & Co" } }, { author: { kind: "human", id: "nick", roles: ["guest"] } } as never);
    expect(mayRun(s, { kind: "human", id: "nick", roles: ["guest"] }, { act: "book", record: "vendor:bloom" }).answer).toBe("refused");
  });

  it("a first stamp is a change: a record declined by another act, its day never set, is allowed", () => {
    const { app } = compiled({ "mark-declined": { title: "Mark declined", on: "vendor", sets: { status: "declined" }, description: "Declined, no day." } });
    const s = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [] });
    s.apply({ name: "add-vendor", args: { id: "vendor:bloom", name: "Bloom & Co" } });
    s.apply({ name: "mark-declined", args: { id: "vendor:bloom" } });
    expect(mayRun(s, seat, { act: "decline", record: "vendor:bloom" }).answer).toBe("allowed");
  });

  it("a refusal wins over changing nothing", () => {
    const { app } = compiled();
    const policy = { roles: ["guest", "planner"], grants: [{ roles: ["planner"], mutations: "*" }, { roles: ["guest"], mutations: ["add-vendor"] }] };
    const s = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: policy as never });
    const planner = { kind: "human" as const, id: "ann", roles: ["planner"] };
    s.apply({ name: "add-vendor", args: { id: "vendor:bloom", name: "Bloom & Co" } }, { author: planner } as never);
    s.apply({ name: "book", args: { id: "vendor:bloom" } }, { author: planner } as never);
    expect(mayRun(s, planner, { act: "book", record: "vendor:bloom" }).answer).toBe("unchanged");
    expect(mayRun(s, { kind: "human", id: "nick", roles: ["guest"] }, { act: "book", record: "vendor:bloom" }).answer).toBe("refused");
  });

  it("a derived act that would change nothing says so: archive on a record already archived", () => {
    const s = store();
    s.apply({ name: "archive-vendor", args: { id: "vendor:bloom" } });
    expect(mayRun(s, seat, { act: "archive-vendor", record: "vendor:bloom" }).answer).toBe("unchanged");
  });

  it("writing the value a field already holds is unchanged too, and another value is allowed", () => {
    const s = store();
    s.apply({ name: "write-notes", args: { id: "vendor:bloom", words: "Call back" } });
    expect(mayRun(s, seat, { act: "write-notes", record: "vendor:bloom", args: { words: "Call back" } }).answer).toBe("unchanged");
    expect(mayRun(s, seat, { act: "write-notes", record: "vendor:bloom", args: { words: "Call again" } }).answer).toBe("allowed");
  });
});

describe("each act says whether it loses nothing", () => {
  const acts = (made: ReturnType<typeof compiled>) => new Map((made.app.mutations ?? []).map((m) => [m.name, m]));

  it("is worked out: a fixed pick, a stamp and a new record lose nothing; a remove, a sever and writing over typed words do", () => {
    const by = acts(compiled());
    expect(by.get("decline")?.losesNothing).toBe(true);
    expect(by.get("book")?.losesNothing).toBe(true);
    expect(by.get("add-vendor")?.losesNothing).toBe(true);
    expect(by.get("write-notes")?.losesNothing).toBe(false);
    expect(by.get("drop-vendor")?.losesNothing).toBe(false);
    expect(by.get("unlink-backup")?.losesNothing).toBe(false);
  });

  it("is overridden by the declaration either way", () => {
    const by = acts(compiled({ book: { title: "Book", on: "vendor", sets: { status: "booked" }, losesNothing: false, description: "Book it." }, "write-notes": { title: "Write notes", on: "vendor", args: { words: { type: "string", required: true } }, sets: { notes: "$words" }, losesNothing: true, description: "Write over its notes." } }));
    expect(by.get("book")?.losesNothing).toBe(false);
    expect(by.get("write-notes")?.losesNothing).toBe(true);
  });

  it("graview check explains a declared losesNothing the act contradicts, and says nothing of one it keeps", () => {
    const made = compileDocument(document({ "drop-vendor": { title: "Drop", on: "vendor", removes: true, losesNothing: true, description: "Take it out." }, decline: { title: "Decline", on: "vendor", sets: { status: "declined" }, losesNothing: true, description: "Say no." } }) as never);
    const said = made.findings.filter((f) => f.code === "act-loses-nothing");
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ severity: "warning", path: "acts.drop-vendor.losesNothing" });
    expect(said[0]!.message).toMatch(/removes/);
  });

  it("graview check holds a code act's declared losesNothing to what it says it severs or loses", () => {
    const { app } = compiled();
    const careless = defineMutation("careless", { input: z.object({ id: z.string() }), title: "Careless", severs: ["backup"], losesNothing: true, apply() {} });
    const result = checkApp({ ...app, mutations: [...(app.mutations ?? []), careless] } as never);
    const said = result.findings.filter((f) => f.code === "act-loses-nothing");
    expect(said.map((f) => f.where)).toEqual([expect.stringContaining("careless")]);
  });

  it("the derived acts say it too: archive loses nothing, remove and edit do", () => {
    const { app } = compiled();
    const s = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [] });
    expect(s.mutation("archive-vendor").losesNothing).toBe(true);
    expect(s.mutation("remove-vendor").losesNothing).toBe(false);
    expect(s.mutation("edit-vendor").losesNothing).toBe(false);
  });

  it("describeApp names the acts that lose nothing", () => {
    expect(describeApp(compiled().app)).toMatch(/## What loses nothing\n.*"Decline".*"Book"/);
  });
});
