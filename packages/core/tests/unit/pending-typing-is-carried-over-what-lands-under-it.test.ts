import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, TYPE_TEXT, z, type Operation } from "../../src/index.js";
import "../../src/typing.js";

/**
 * A CLIENT'S PENDING TYPING IS CARRIED OVER WHAT LANDS UNDER IT (Roadmap
 * f-collab-text, phase 3). A page's keystrokes are shown and pending while
 * the server is asked; when the server's ops land under them
 * (`Store.rebase`), each is carried over the splices those ops took on its
 * field, so the page reaches the text the server will — and the server's
 * own op for one of the page's batches is that batch, not a second copy.
 */
const note = defineNode("note", { fields: z.object({ body: z.string().max(5000).optional() }) });
const schema = createSchema([note]);
const seeded = () => new Store({ schema, snapshot: { nodes: [{ id: "n1", kind: "note", body: "Hello world" }], edges: [] } as never });
const type = (store: Store<typeof schema>, at: number, insert: string, remove = 0, batch?: string) =>
  store.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at, remove, insert } }], batch ? { batch } : {});
const body = (store: Store<typeof schema>) => (store.graph.getNode("n1") as { body: string }).body;

describe("pending typing is carried over what lands under it", () => {
  it("carries two pending runs over somebody else's splice, as the server will", () => {
    const server = seeded();
    const page = seeded();
    const first = type(page, 11, "!", 0, "batch:page:1");
    const second = type(page, 0, "Oh. ", 0, "batch:page:2");
    // Somebody else typed into the middle first, on the server.
    const theirs = type(server, 5, ", dear").ops;
    page.rebase({ confirmed: theirs, pending: [first.batch, second.batch] });
    expect(body(page)).toBe("Oh. Hello, dear world!");
    // The server takes the first run with the revision it was typed at, then the second past it.
    const landed = server.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at: 11, remove: 0, insert: "!", rev: -1 } }], { batch: first.batch }).ops;
    page.rebase({ confirmed: landed, pending: [second.batch], drop: [first.batch] });
    expect(body(page)).toBe("Oh. Hello, dear world!");
    const sent = page.log.all().filter((op: Operation) => op.batch === second.batch)[0]!.mutation!.args as { at: number; insert: string };
    server.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at: sent.at, remove: 0, insert: sent.insert, rev: server.log.length - 1 } }], { batch: second.batch });
    expect(body(server)).toBe(body(page));
  });

  it("reads a first text into an empty field as the insert it is, on the server and under pending typing", () => {
    const empty = () => new Store({ schema, snapshot: { nodes: [{ id: "n1", kind: "note" }], edges: [] } as never });
    const server = empty();
    const page = empty();
    const mine = type(page, 0, "Yo", 0, "batch:page:1");
    const theirs = type(server, 0, "Hi").ops;
    expect(theirs[0]!.primitives[0]!.op).toBe("patch-node");
    page.rebase({ confirmed: theirs, pending: [mine.batch] });
    expect(body(page)).toBe("HiYo");
    // The server carries the page's keystroke, made against the empty text, over the first text rather than refusing it.
    server.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at: 0, remove: 0, insert: "Yo", rev: -1 } }]);
    expect(body(server)).toBe(body(page));
  });

  // Found by the live protocol's fuzz: the undo was lost as its run was applied again under new op ids, and ⌘Z took the same run back twice.
  it("keeps a pending undo of a pending run when what lands under them carries the run", () => {
    const server = seeded();
    let minted = 0;
    // Op ids of its own, as a page's are: the server's are never mistaken for the page's.
    const page = new Store({ schema, snapshot: { nodes: [{ id: "n1", kind: "note", body: "Hello world" }], edges: [] } as never, ids: () => `page-op${++minted}` });
    const run = type(page, 11, "!", 0, "batch:page:1");
    const undo = page.undo(run.batch, { batch: "undo:page:2" });
    expect(body(page)).toBe("Hello world");
    const theirs = type(server, 0, "Oh, ").ops;
    const rebased = page.rebase({ confirmed: theirs, pending: [run.batch, undo.batch] });
    expect(rebased.refused).toEqual([]);
    expect(body(page)).toBe("Oh, Hello world");
    expect(page.batches().find((one) => one.id === run.batch)?.undone).toBe(true);
  });

  // Found by verify-typed-together: a page back from offline sent the whole state put its runs back where they stood before what others typed meanwhile.
  it("carries pending runs over what the server's whole state holds that the page did not, when the page adopts it", () => {
    const server = seeded();
    let minted = 0;
    const page = new Store({ schema, snapshot: { nodes: [{ id: "n1", kind: "note", body: "Hello world" }], edges: [] } as never, ids: () => `page-op${++minted}` });
    const first = type(page, 11, "!", 0, "batch:page:1");
    const second = type(page, 12, "!", 0, "batch:page:2");
    type(server, 0, "Oh, ");
    // The first run reached the server: carried over what was there.
    server.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at: 11, remove: 0, insert: "!", rev: -1 } }], { batch: first.batch });
    page.adopt({ snapshot: server.graph.snapshot() as never, log: server.log.all(), pending: [second.batch], drop: [first.batch] });
    expect(body(page)).toBe("Oh, Hello world!!");
    const sent = page.log.all().find((op: Operation) => op.batch === second.batch)!.mutation!.args as { at: number };
    expect(sent.at).toBe(16);
  });

  /*
   * Found while fixing 0.3.2's offline typing (Graview HQ
   * feature:f-typing-carried-over-a-compacted-log): when the server's log
   * begins past the page's last confirmed op, what others typed in between
   * is only in the snapshot, and the run was carried over the rest alone.
   */
  const away = () => {
    const server = seeded();
    let minted = 0;
    const page = new Store({ schema, snapshot: { nodes: [{ id: "n1", kind: "note", body: "Hello world" }], edges: [] } as never, ids: () => `page-op${++minted}` });
    return { server, page };
  };
  const compacted = (server: Store<typeof schema>, seq: number) => {
    server.compact(server.checkpoint({ seq })!);
    expect(server.log.horizon).toBe(seq);
    return { snapshot: server.graph.snapshot() as never, log: server.log.all(), horizon: server.log.horizon };
  };

  it("lands a waiting run whole and in place over a log compacted past the page's last op", () => {
    const { server, page } = away();
    const mine = type(page, 11, "!", 0, "batch:page:1");
    type(server, 5, ", dear");
    type(server, 0, "Oh. ");
    // Typed after the horizon: the log still holds it.
    type(server, 0, "Yes. ");
    const adopted = page.adopt({ ...compacted(server, 2), pending: [mine.batch] });
    expect(adopted.refused).toEqual([]);
    expect(body(page)).toBe("Yes. Oh. Hello, dear world!");
    const sent = page.log.all().find((op: Operation) => op.batch === mine.batch)!.mutation!.args as { at: number; insert: string };
    expect(sent).toMatchObject({ at: 26, insert: "!" });
    server.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at: sent.at, remove: 0, insert: sent.insert, rev: server.log.length - 1 } }], { batch: mine.batch });
    expect(body(server)).toBe(body(page));
  });

  it("lands every waiting run on a field in place when what was compacted away lies clear of them", () => {
    const { server, page } = away();
    const first = type(page, 0, "So, ", 0, "batch:page:1");
    const second = type(page, 15, "!", 0, "batch:page:2");
    type(server, 9, "-wide");
    const adopted = page.adopt({ ...compacted(server, 1), pending: [first.batch, second.batch] });
    expect(adopted.refused).toEqual([]);
    expect(body(page)).toBe("So, Hello wor-wideld!");
  });

  it("raises and says a conflict, placing nothing, when what was compacted away meets the run", () => {
    const { server, page } = away();
    const mine = type(page, 5, "!", 0, "batch:page:1");
    type(server, 5, " there");
    type(server, 0, "Oh. ");
    const adopted = page.adopt({ ...compacted(server, 2), pending: [mine.batch] });
    expect(adopted.refused.map((one) => one.batch)).toEqual([mine.batch]);
    const error = adopted.refused[0]!.error as Error & { conflicts: readonly { node: string; field: string; yours: unknown; theirs: unknown }[] };
    expect(error.message).toMatch(/while you were away/i);
    expect(error.conflicts).toEqual([expect.objectContaining({ node: "n1", field: "body", yours: "Hello! world", theirs: "Oh. Hello there world" })]);
    // Theirs stands, and nothing of the run is put where it may not belong.
    expect(body(page)).toBe("Oh. Hello there world");
  });

  it("raises a conflict where what was compacted away could have gone on either side of the run", () => {
    const { server, page } = away();
    const mine = type(page, 5, " big", 0, "batch:page:1");
    // " world" appended after "Hello world" reads the same as one put in after "Hello".
    type(server, 11, " world");
    const adopted = page.adopt({ ...compacted(server, 1), pending: [mine.batch] });
    expect(adopted.refused.map((one) => one.batch)).toEqual([mine.batch]);
    expect(body(page)).toBe("Hello world world");
  });

  it("carries typing into a record the page made while away as before: nobody else could have typed there", () => {
    const { server, page } = away();
    page.append([{ intent: "Add a note", author: { kind: "system", id: "page" }, mutation: null, batch: "batch:page:0", primitives: [{ op: "add-node", node: { id: "n2", kind: "note" } as never }] }] as never);
    const mine = page.applyAll([{ name: TYPE_TEXT, args: { node: "n2", field: "body", at: 0, remove: 0, insert: "Hi there" } }], { batch: "batch:page:1" });
    type(server, 0, "Oh. ");
    const adopted = page.adopt({ ...compacted(server, 1), pending: ["batch:page:0", mine.batch] });
    expect(adopted.refused).toEqual([]);
    expect((page.graph.getNode("n2") as { body?: string }).body).toBe("Hi there");
  });

  it("raises a conflict for typing into a record the page made, once the server made it too and others typed in it past the horizon", () => {
    const { server, page } = away();
    const made = { intent: "Add a note", author: { kind: "system", id: "page" }, mutation: null, batch: "batch:page:0", primitives: [{ op: "add-node", node: { id: "n2", kind: "note", body: "Hello world" } as never }] };
    page.append([made] as never);
    const mine = page.applyAll([{ name: TYPE_TEXT, args: { node: "n2", field: "body", at: 11, remove: 0, insert: "!" } }], { batch: "batch:page:1" });
    server.append([made] as never);
    server.applyAll([{ name: TYPE_TEXT, args: { node: "n2", field: "body", at: 5, remove: 0, insert: " there" } }]);
    type(server, 0, "y");
    const adopted = page.adopt({ ...compacted(server, 2), pending: [mine.batch], drop: ["batch:page:0"] });
    expect(adopted.refused.map((one) => one.batch)).toEqual([mine.batch]);
    expect((page.graph.getNode("n2") as { body?: string }).body).toBe("Hello there world");
  });

  it("raises a conflict rather than misplace a run when an undo waits among the runs on the field", () => {
    const { server, page } = away();
    const typed = type(page, 0, "abc", 0, "batch:page:1");
    page.undo(typed.batch, { batch: "undo:page:2" });
    const mine = type(page, 8, "!", 0, "batch:page:3");
    expect(body(page)).toBe("Hello wo!rld");
    server.applyAll([{ name: TYPE_TEXT, args: { node: "n1", field: "body", at: 6, remove: 5, insert: "there" } }]);
    type(server, 0, "Yes. ");
    const adopted = page.adopt({ ...compacted(server, 1), pending: [typed.batch, "undo:page:2", mine.batch] });
    expect(adopted.refused.map((one) => one.batch)).toContain(mine.batch);
    expect(body(page)).not.toContain("!");
  });

  it("takes a refused run out from under the typing after it", () => {
    const page = seeded();
    const refused = type(page, 0, "Dear ", 0, "batch:page:1");
    const after = type(page, 16, "!", 0, "batch:page:2");
    expect(body(page)).toBe("Dear Hello world!");
    page.rebase({ confirmed: [], pending: [after.batch], drop: [refused.batch] });
    expect(body(page)).toBe("Hello world!");
  });
});
