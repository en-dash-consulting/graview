import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import "../../src/field-sight.js";
import { archivedSeenBy } from "../../src/archived-seen.js";
import { pastOf } from "../../src/past.js";
import { declineSuggestion, suggest } from "../../src/tidying.js";
import { bindSchema, createSchema, defineNode, isWithheld, logSeenBy, nodeRef, redact, seatLens, Store, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";

/**
 * A SEAT IS SERVED A RECORD'S CHANGES AS IT MAY SEE THE RECORD, and a seat
 * that came by the app's link is served the app as it is now (`servesPast`):
 * every surface a seat reads the log through — the changes a page opens
 * with, what the log answers, the archive — serves it the same.
 */
const note = defineNode("note", {
  fields: z.object({ label: z.string(), status: z.enum(["open", "private"]), secret: z.string().optional() }),
  plural: "Notes",
});
const schema = createSchema([note]);
const define = bindSchema(schema).defineMutation;
const addNote = define("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string(), status: z.enum(["open", "private"]), secret: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "n"), kind: "note", label: args.label, status: args.status, ...(args.secret ? { secret: args.secret } : {}) } as never);
  },
});
const editNote = define("edit-note", {
  title: "Edit a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string().optional(), secret: z.string().optional() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { ...(args.label !== undefined ? { label: args.label } : {}), ...(args.secret !== undefined ? { secret: args.secret } : {}) });
  },
});
const removeNote = define("remove-note", {
  title: "Remove a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});

const pat: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "acct-rae", name: "Rae", roles: ["reader"] };
const signedOut: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: ["reader"] };
const byLinkOnly: Principal = { kind: "human", id: "acct-lee", name: "Lee", linkVisitor: true, roles: ["reader"] };
const visitors = [
  ["signed out", signedOut],
  ["signed in by link only", byLinkOnly],
] as const;

const grants = [{ roles: ["editor"], mutations: "*" as const }];
const POLICIES: Record<string, Policy | undefined> = {
  "no sights": undefined,
  "an unconditional sight": { grants, sees: [{ roles: "*", kinds: ["note"] }] },
  "a conditional sight": { grants, sees: [{ roles: ["editor"], kinds: ["note"] }, { roles: ["reader"], kinds: ["note"], where: { field: "status", is: ["open"] } }] },
  "a field-hidden seat": { grants, sees: [{ roles: ["editor"], kinds: ["note"] }, { roles: ["reader"], kinds: ["note"], hide: ["secret"] }] },
};

function clock() {
  let tick = 0;
  return { now: () => new Date(Date.UTC(2026, 11, 1) + tick++ * 60_000).toISOString() };
}

/** An app where Pat adds two notes, replaces a value in the one that stays, writes into the other and removes it. */
function history(policy: Policy | undefined) {
  const store = new Store<AnySchema>({ schema: schema as never, mutations: [addNote, editNote, removeNote] as never, ...(policy ? { policy } : {}), snapshot: { nodes: [], edges: [] }, ...clock() });
  const act = (name: string, args: Record<string, unknown>) => store.apply({ name, args }, { author: pat });
  act("add-note", { label: "Kept", status: "open" });
  const kept = notesIn(store)[0]!.id;
  act("edit-note", { id: kept, label: "OLD-VALUE" });
  act("edit-note", { id: kept, label: "Kept" });
  act("add-note", { label: "Zebra", status: "open", secret: "SECRET-ONE" });
  const gone = notesIn(store).find((one) => one.id !== kept)!.id;
  act("edit-note", { id: gone, secret: "SECRET-TWO" });
  const removal = act("remove-note", { id: gone });
  return { store, kept, gone, removal };
}

/** A note as the graph holds it. */
type Note = { readonly id: string; readonly label: string };
const notesIn = (store: Pick<Store<AnySchema>, "graph">): Note[] => store.graph.nodesOfKind("note" as never) as unknown as Note[];

/** Everything of a removed record that could be read in what a seat is served. */
const ofTheRemoved = /zebra|SECRET-ONE|SECRET-TWO/i;

/** What a seat is served of the log, every way core serves it. */
function servedLog(store: Store<AnySchema>, seat: Principal): string {
  return JSON.stringify({ log: logSeenBy(store, seat), view: store.seenBy(seat).log.all(), snapshot: store.seenBy(seat).snapshot() });
}

describe("a seat is served a record's changes as it may see the record", () => {
  for (const [policyName, policy] of Object.entries(POLICIES)) {
    for (const [name, visitor] of visitors) {
      it(`serves a visitor ${name} the app as it is now, with ${policyName}`, () => {
        const { store } = history(policy);
        const served = servedLog(store, visitor);
        expect(served).not.toMatch(ofTheRemoved);
        expect(served).not.toContain("OLD-VALUE");
        expect(served).not.toContain("acct-pat");
        expect(served).not.toContain("Pat");
        // The change stays in its place, saying nothing.
        const log = logSeenBy(store, visitor);
        expect(log).toHaveLength(store.log.all().length);
        expect(log.every((op) => isWithheld(op))).toBe(true);
        // What the app says now is still served.
        expect(notesIn(store.seenBy(visitor)).map((one) => one.label)).toEqual(["Kept"]);
      });

      it(`serves a visitor ${name} a change made after it opened, with ${policyName}`, () => {
        const { store, kept } = history(policy);
        const before = store.log.length;
        store.apply({ name: "edit-note", args: { id: kept, label: "Fresh" } }, { author: pat });
        const fresh = logSeenBy(store, visitor).slice(before);
        expect(fresh).toHaveLength(1);
        expect(fresh[0]!.primitives).toEqual([{ op: "patch-node", id: kept, before: {}, after: { label: "Fresh" } }]);
        expect(JSON.stringify(fresh)).not.toContain("acct-pat");
      });
    }

    it(`serves a member the app's past, with ${policyName}`, () => {
      const { store } = history(policy);
      const served = servedLog(store, pat);
      expect(served).toContain("OLD-VALUE");
      expect(served).toContain("SECRET-TWO");
      expect(served).toContain("acct-pat");
    });
  }

  it("serves a member a record's changes as its sight shows the record as it last stood", () => {
    const { store } = history(POLICIES["a conditional sight"]);
    // The removed note was open: the reader would have seen it, and is served its changes.
    const served = JSON.stringify(logSeenBy(store, reader));
    expect(served).toContain("SECRET-TWO");
    const remove = logSeenBy(store, reader).at(-1)!;
    expect(isWithheld(remove)).toBe(false);
  });

  it("serves a member none of a record's changes its sight does not show the record by as it last stood", () => {
    const store = new Store<AnySchema>({ schema: schema as never, mutations: [addNote, editNote, removeNote] as never, policy: POLICIES["a conditional sight"], snapshot: { nodes: [], edges: [] }, ...clock() });
    store.apply({ name: "add-note", args: { label: "Zebra", status: "private", secret: "SECRET-ONE" } }, { author: pat });
    const gone = notesIn(store)[0]!.id;
    store.apply({ name: "remove-note", args: { id: gone } }, { author: pat });
    expect(JSON.stringify(logSeenBy(store, reader))).not.toMatch(ofTheRemoved);
  });

  it("serves a member a record's changes without the fields its sight hides", () => {
    const { store } = history(POLICIES["a field-hidden seat"]);
    const served = JSON.stringify(logSeenBy(store, reader));
    expect(served).toContain("Zebra");
    expect(served).not.toMatch(/SECRET-ONE|SECRET-TWO/);
  });

  it("brings a record back whole when a member undoes its removal", () => {
    for (const policy of Object.values(POLICIES)) {
      const { store, gone, removal } = history(policy);
      store.undo(removal.batch, { author: pat });
      expect(store.seenBy(pat).graph.getNode(gone)).toMatchObject({ label: "Zebra", secret: "SECRET-TWO" });
      // A visitor is served it as the app now says it, and its fields as its sight shows them.
      const seen = store.seenBy(signedOut).graph.getNode(gone) as Record<string, unknown> | undefined;
      if (policy?.sees?.some((one) => one.hide)) expect(seen).toEqual({ id: gone, kind: "note", label: "Zebra", status: "open" });
      else expect(seen).toMatchObject({ label: "Zebra", status: "open", secret: "SECRET-TWO" });
    }
  });

  it("serves the same of an app compacted, and of its archive", () => {
    for (const policy of Object.values(POLICIES)) {
      const { store } = history(policy);
      const checkpoint = store.checkpoint({ seq: store.log.length - 1 })!;
      const archive = store.compact(checkpoint);
      for (const [, visitor] of visitors) {
        const served = servedLog(store, visitor);
        expect(served).not.toMatch(ofTheRemoved);
        const archived = archivedSeenBy(store, archive, visitor, { from: 0, to: store.log.length });
        expect(JSON.stringify(archived)).not.toMatch(ofTheRemoved);
        expect(JSON.stringify(archived)).not.toContain("OLD-VALUE");
        expect(JSON.stringify(archived)).not.toContain("acct-pat");
        expect(archived.epochs).toEqual([]);
      }
      expect(JSON.stringify(archivedSeenBy(store, archive, pat, { from: 0, to: store.log.length }))).toContain("OLD-VALUE");
    }
  });

  it("serves a visitor the host says sees the past the app's past as its sight shows it", () => {
    for (const policy of Object.values(POLICIES)) {
      const { store } = history(policy);
      const shown = servedLog(store, { ...signedOut, seesPast: true });
      expect(shown).toContain("OLD-VALUE");
      expect(shown).not.toMatch(ofTheRemoved);
    }
  });

  it("serves a member the host says sees the present the app as it is now", () => {
    for (const policy of Object.values(POLICIES)) {
      const { store } = history(policy);
      const served = servedLog(store, { ...pat, id: "acct-sam", name: "Sam", seesPast: false });
      expect(served).not.toContain("OLD-VALUE");
      expect(served).not.toMatch(ofTheRemoved);
      expect(served).not.toContain("acct-pat");
    }
  });

  it("tells a visitor who made and changed a record only where the app shows it, and a member as before", () => {
    const { store, kept } = history(POLICIES["an unconditional sight"]);
    expect(JSON.stringify(store.seenBy(pat).graph.getNode(kept))).toContain("acct-pat");
    for (const [, visitor] of visitors) {
      const node = store.seenBy(visitor).graph.getNode(kept) as Record<string, unknown>;
      expect(node).toEqual({ id: kept, kind: "note", label: "Kept", status: "open" });
    }
  });

  it("serves a visitor no moment before now, and says so", () => {
    const { store } = history(POLICIES["an unconditional sight"]);
    for (const [, visitor] of visitors) expect(() => pastOf(store.seenBy(visitor), 2)).toThrow(/how it is now/);
    expect(notesIn(pastOf(store.seenBy(pat), 2)).map((one) => one.label)).toEqual(["OLD-VALUE"]);
  });

  it("serves a visitor a checkpoint's records as they are now", () => {
    const { store } = history(POLICIES["an unconditional sight"]);
    store.compact(store.checkpoint({ seq: 2 })!);
    const served = JSON.stringify(store.seenBy(byLinkOnly).log.epochs());
    expect(served).not.toContain("OLD-VALUE");
    expect(served).not.toContain("acct-pat");
    expect(JSON.stringify(store.seenBy(pat).log.epochs())).toContain("OLD-VALUE");
  });

  it("never serves a visitor what was served the same account as a member", () => {
    const { store } = history(POLICIES["an unconditional sight"]);
    const member: Principal = { kind: "human", id: "acct-lee", name: "Lee", roles: ["reader"] };
    expect(servedLog(store, member)).toContain("OLD-VALUE");
    expect(servedLog(store, byLinkOnly)).not.toContain("OLD-VALUE");
    expect(servedLog(store, member)).toContain("OLD-VALUE");
  });

  it("serves a visitor its own change whole while the app still holds it", () => {
    const policy: Policy = { grants: [{ roles: ["editor"], mutations: "*" }, { roles: "*", visitors: true, mutations: ["edit-note"] }], sees: [{ roles: "*", kinds: ["note"] }] };
    const { store, kept } = history(policy);
    const mine = store.apply({ name: "edit-note", args: { id: kept, label: "Mine" } }, { author: signedOut });
    const own = (): Operation => logSeenBy(store, signedOut).find((op) => op.batch === mine.batch)!;
    expect(isWithheld(own())).toBe(false);
    expect(own().primitives).toEqual([{ op: "patch-node", id: kept, before: { label: "Kept" }, after: { label: "Mine" } }]);
    // Another visitor on the same seat is not served it as theirs.
    expect(isWithheld(logSeenBy(store, { ...signedOut, visitorKey: "cookie-2" }).find((op) => op.seq === own().seq)!)).toBe(true);
    store.apply({ name: "edit-note", args: { id: kept, label: "Theirs" } }, { author: pat });
    expect(isWithheld(own())).toBe(true);
    expect(own().primitives).toEqual([]);
  });

  it("serves a visitor a suggestion only while it waits, and nothing of one answered", () => {
    const { store, kept } = history(POLICIES["an unconditional sight"]);
    store.apply({ name: "edit-note", args: { id: kept, label: "OLD-LABEL" } }, { author: pat });
    const asked = suggest(store, [{ name: "edit-note", args: { id: kept, label: "PROPOSED-NEVER" } }], { author: pat, lineage: { basis: "Pat thinks OLD-LABEL should go" } })!;
    const waiting = () => logSeenBy(store, signedOut).find((op) => op.seq === asked.seq)!;
    expect(isWithheld(waiting())).toBe(false);
    expect(JSON.stringify(waiting())).not.toContain("acct-pat");
    store.apply({ name: "edit-note", args: { id: kept, label: "Now" } }, { author: pat });
    declineSuggestion(store, asked.id, { author: pat });
    for (const [, visitor] of visitors) {
      const served = JSON.stringify(logSeenBy(store, visitor));
      expect(served).not.toContain("PROPOSED-NEVER");
      expect(served).not.toContain("OLD-LABEL");
      expect(served).not.toContain("acct-pat");
    }
  });

  it("serves a visitor a value written often only on the change that wrote it last", () => {
    const { store, kept } = history(undefined);
    for (let at = 0; at < 30; at++) store.apply({ name: "edit-note", args: { id: kept, secret: `draft ${at} `.repeat(50) } }, { author: pat });
    const served = logSeenBy(store, signedOut);
    expect(served.filter((op) => JSON.stringify(op).includes("draft 29"))).toHaveLength(1);
    expect(JSON.stringify(served)).not.toContain("draft 28");
    // Served as it grows, the same as served fresh.
    expect(JSON.stringify(served)).toBe(JSON.stringify(redact(store.log.all(), seatLens(store, signedOut))));
  });

  it("serves a visitor nothing of a link taken away, and a removal does not serve every visitor the whole log again", () => {
    const { store, kept } = history(undefined);
    logSeenBy(store, signedOut);
    const before = logSeenBy(store, signedOut);
    store.apply({ name: "add-note", args: { label: "Another", status: "open" } }, { author: pat });
    const other = notesIn(store).find((one) => one.label === "Another")!.id;
    store.apply({ name: "remove-note", args: { id: other } }, { author: pat });
    const after = logSeenBy(store, signedOut);
    // The ops served before are the same objects: only what the removal touched is served again.
    expect(after.slice(0, before.length).every((op, at) => op === before[at] || op.seq !== before[at]!.seq || JSON.stringify(op) === JSON.stringify(before[at]))).toBe(true);
    expect(JSON.stringify(after)).not.toContain("Another");
    expect(notesIn(store.seenBy(signedOut)).map((one) => one.id)).toEqual([kept]);
  });
});
