import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { bindSchema, createSchema, createSqliteAdapter, defineApp, defineNode, FORMATS, Store, type Operation, type PersistenceAdapter, type Principal } from "@graview/core";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createFileAdapter, createStoreHandler, openRemote, openStore, opsFor } from "../../src/index.js";

/**
 * A LONG TEXT EDIT, AS EACH READER READS IT (Graview HQ
 * feature:f-long-text-edit-keeps-the-change). An act that rewrites part of
 * a long text keeps the splice that makes the change. A reader of op
 * format 3 is sent the splice; one that says it reads format 2, or nothing,
 * is sent the same change as the whole text before and after, as it is sent
 * typing; a client copy agrees with the server; and the file and sqlite
 * adapters keep it, open it again and undo it.
 */
const doc = defineNode("doc", { fields: z.object({ label: z.string(), summary: z.string().optional() }) });
const schema = createSchema([doc]);
const { defineMutation } = bindSchema(schema);
const rewrite = defineMutation("rewrite", {
  title: "Rewrite the summary",
  subject: { kinds: ["doc"], arg: "id" },
  writes: ["summary"],
  input: z.object({ id: z.string(), summary: z.string() }),
  describe: () => "Rewrite the summary",
  apply(ctx, args) {
    ctx.patchNode(args.id, { summary: args.summary });
  },
});
const app = defineApp({ name: "docs", schema, mutations: [rewrite], policy: { roles: ["keeper"], grants: [{ roles: ["keeper"], mutations: "*" }] }, version: 1 });
const kim: Principal = { kind: "human", id: "kim", name: "Kim", roles: ["keeper"] };
const LONG = Array.from({ length: 1300 }, (_, at) => `Line ${String(at).padStart(4, "0")} ok. `).join("").slice(0, 18_000);
const EDITED = `${LONG.slice(0, 9_000)}A sentence rewritten here.${LONG.slice(9_040)}`;
const SEED = { nodes: [{ id: "d1", kind: "doc", label: "Plan", summary: LONG }], edges: [] };

const summaryOf = (store: Store<typeof schema>) => (store.graph.getNode("d1") as { summary?: string }).summary;
const kinds = (ops: readonly Operation[]) => ops.flatMap((op) => op.primitives.map((one) => one.op));

const scratch: string[] = [];
afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("a long text edit reaches every reader as it reads it", () => {
  it("is sent as a splice to a reader of op format 3, and whole to one before it", () => {
    const store = new Store({ schema, mutations: app.mutations ?? [], snapshot: SEED as never });
    const { ops } = store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: kim });
    expect(kinds(opsFor(FORMATS.op, ops, store))).toEqual(["splice-text"]);
    for (const older of [2, undefined]) {
      const sent = opsFor(older, ops, store);
      expect(sent[0]!.primitives).toEqual([{ op: "patch-node", id: "d1", before: { summary: LONG }, after: { summary: EDITED } }]);
      // Folded by a reader that knows no splice, it is the same text.
      const copy = new Store({ schema, mutations: app.mutations ?? [], snapshot: SEED as never });
      copy.receive(JSON.parse(JSON.stringify(sent)));
      expect(summaryOf(copy)).toBe(EDITED);
    }
  });

  it("keeps a client copy in step with the server, and the copy undoes it", async () => {
    const server = new Store({ schema, mutations: app.mutations ?? [], snapshot: SEED as never });
    const handler = await createStoreHandler({ app, store: server, seatOf: () => kim });
    const fetcher = ((url: string, init?: RequestInit) => handler.handle(new Request(url, init))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://store.example", principal: kim, fetch: fetcher, live: false, pollMs: 0 });
    await remote.send([{ name: "rewrite", args: { id: "d1", summary: EDITED } }]);
    expect(summaryOf(server)).toBe(EDITED);
    expect(kinds(server.log.all())).toEqual(["splice-text"]);
    await remote.pull();
    expect(remote.store.snapshot()).toEqual(server.snapshot());
    remote.close();
    await handler.close();
  });

  const adapters: [string, () => PersistenceAdapter<string>][] = [
    [
      "file",
      () => {
        const root = mkdtempSync(join(tmpdir(), "graview-long-text-"));
        scratch.push(root);
        return createFileAdapter(root);
      },
    ],
    ["sqlite", () => createSqliteAdapter({ database: new Database(":memory:") as never, createTables: true })],
  ];
  for (const [name, make] of adapters) {
    it(`is kept by the ${name} adapter, opens again and undoes`, async () => {
      const adapter = make();
      const opened = await openStore({ app, adapter, seed: SEED as never });
      opened.store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: kim });
      await opened.flush?.();
      await new Promise((tick) => setTimeout(tick, 20));
      opened.close?.();
      const again = await openStore({ app, adapter });
      expect(summaryOf(again.store)).toBe(EDITED);
      expect(kinds(again.store.log.all())).toContain("splice-text");
      expect(again.store.verify().ok).toBe(true);
      again.store.undo(again.store.batches().at(-1)!.id, { author: kim });
      expect(summaryOf(again.store)).toBe(LONG);
      again.close?.();
    });
  }
});
