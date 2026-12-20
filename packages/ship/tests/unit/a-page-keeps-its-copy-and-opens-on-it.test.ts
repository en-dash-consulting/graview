import { createSchema, defineApp, defineNode, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { copiesIn, createStoreHandler, openRemote, type KeptCopies } from "../../src/index.js";

/**
 * A PAGE KEEPS ITS COPY AND OPENS ON IT (Graview HQ
 * feature:f-page-keeps-its-copy, part 3).
 *
 * `openRemote({ copy })` keeps what the seat was served, one copy per app
 * and person, and opens on it again by asking only for the ops since. The
 * copy is read into a store only once the server says it still holds:
 * otherwise the store opens on the whole state that answer brings, and
 * nothing of the copy is ever drawn. Another person on the same browser
 * never opens on it, and a sign-out drops every copy.
 */
const memo = defineNode("memo", { fields: z.object({ title: z.string() }) });
const note = defineNode("note", { fields: z.object({ title: z.string() }) });
const schema = createSchema([memo, note]);
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["editor"], kinds: ["memo"] }, { roles: ["reader", "editor"], kinds: ["note"] }] };
const app = defineApp({ name: "copies", schema, mutations: [], policy, version: 1 });
const host: Principal = { kind: "system", id: "host" };
const ada: Principal = { kind: "human", id: "ada", roles: ["reader", "editor"] };
const bo: Principal = { kind: "human", id: "bo", roles: ["reader"] };

/** Entries in memory, as IndexedDB keeps them. */
/** The copies kept, past the entry that says which sign-out they are kept since. */
const keptIn = (entries: Map<string, string>) => [...entries.keys()].filter((key) => !key.startsWith("\u0000"));

function inMemory(entries = new Map<string, string>(), made: typeof copiesIn = copiesIn): { copies: KeptCopies; entries: Map<string, string> } {
  const copies = made({
    ready: async () => {},
    read: async (keys) => keys.map((key) => entries.get(key) ?? null),
    write: async (written) => {
      for (const [key, value] of written) value === null ? entries.delete(key) : entries.set(key, value);
    },
    clear: async (then?: ReadonlyMap<string, string>) => {
      entries.clear();
      for (const [key, value] of then ?? []) entries.set(key, value);
    },
    claim: async (key: string, value: string) => {
      const had = entries.get(key);
      if (had !== undefined) return had;
      entries.set(key, value);
      return value;
    },
  });
  return { copies, entries };
}

/** A store's next write after a sign-out elsewhere, as it keeps its copy. */
async function keepingElsewhereAfter(copies: KeptCopies, opened: string): Promise<void> {
  if ((await copies.generation!()) !== opened) return;
  await copies.write("app\u0000human\u0000ada", "a copy, later");
}

const tick = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Past the moment the store stays still before its copy is written. */
const written = () => tick(1700);

async function servedTo(store: Store<AnySchema>) {
  let seat: Principal = ada;
  const handler = await createStoreHandler({ app, store, seatOf: () => seat } as never);
  const asked: string[] = [];
  const bytes: number[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    asked.push(url);
    const answer = await handler.handle(new Request(url, init));
    const text = await answer.clone().text();
    bytes.push(text.length);
    return answer;
  }) as typeof fetch;
  const open = (who: Principal, copies: KeptCopies) => {
    seat = who;
    return openRemote({ app, url: "https://store.example", principal: who, fetch: fetcher, pollMs: 0, copy: { copies, key: "app:copies" } });
  };
  return { handler, asked, bytes, open };
}

const made = () =>
  new Store<AnySchema>({
    schema: schema as unknown as AnySchema,
    policy,
    snapshot: { nodes: [{ id: "memo:m", kind: "memo", title: "Editors only" }, ...Array.from({ length: 40 }, (_, at) => ({ id: `note:${at}`, kind: "note", title: `Note ${at}: ${"a line of words ".repeat(6)}` }))] as never, edges: [] },
  });

describe("a page that keeps its copy", () => {
  it("opens on it again with only the ops since, and holds what it is served", async () => {
    const store = made();
    const { handler, asked, bytes, open } = await servedTo(store);
    const { copies, entries } = inMemory();
    const first = await open(ada, copies);
    await written();
    expect(keptIn(entries).length).toBe(1);
    // What was served is kept, and none of the history that led to it.
    expect((JSON.parse(entries.get(keptIn(entries)[0]!)!) as { state: { log: unknown[] } }).state.log).toEqual([]);
    first.close();
    store.applyPrimitives([{ op: "patch-node", id: "note:3", before: { title: (store.graph.getNode("note:3") as unknown as { title: string }).title }, after: { title: "Renamed" } }] as never, { author: host });
    const again = await open(ada, copies);
    expect(asked.at(-1)).toMatch(/since=s[0-9a-z]+&doc=1&sight=[0-9a-f]{16}/);
    expect(again.store.graph.getNode("note:3")).toMatchObject({ title: "Renamed" });
    expect(again.store.graph.allNodes().map((node) => node.id).sort()).toEqual(store.seenBy(ada).graph.allNodes().map((node) => node.id).sort());
    expect(bytes.at(-1)!).toBeLessThan(bytes[0]! / 5);
    // And it goes on as any store does: what lands next reaches it.
    store.applyPrimitives([{ op: "patch-node", id: "note:4", before: { title: (store.graph.getNode("note:4") as unknown as { title: string }).title }, after: { title: "Four" } }] as never, { author: host });
    await again.pull();
    expect(again.store.graph.getNode("note:4")).toMatchObject({ title: "Four" });
    again.close();
    await handler.close();
  });

  it("never draws a record from a copy its seat may no longer see: a role dropped opens on the whole state", async () => {
    const store = made();
    const { handler, open } = await servedTo(store);
    const { copies, entries } = inMemory();
    const first = await open(ada, copies);
    await written();
    first.close();
    const kept = entries.get(keptIn(entries)[0]!)!;
    expect(kept).toContain("Editors only");
    const narrowed: Principal = { ...ada, roles: ["reader"] };
    const again = await open(narrowed, copies);
    // Dropped from the disk as the answer came, not when it is next written.
    expect([...entries.values()].some((one) => one.includes("Editors only"))).toBe(false);
    expect(again.store.graph.getNode("memo:m")).toBeUndefined();
    expect(again.store.log.all().some((op) => JSON.stringify(op).includes("Editors only"))).toBe(false);
    await written();
    expect(entries.get(keptIn(entries)[0]!)).not.toContain("Editors only");
    again.close();
    await handler.close();
  });

  it("is one person's: another on the same browser opens without it, and a sign-out drops every copy", async () => {
    const store = made();
    const { handler, asked, open } = await servedTo(store);
    const { copies, entries } = inMemory();
    const first = await open(ada, copies);
    await written();
    first.close();
    const other = await open(bo, copies);
    expect(asked.at(-1)).not.toContain("since=");
    expect(other.store.graph.getNode("memo:m")).toBeUndefined();
    await written();
    other.close();
    expect(keptIn(entries).length).toBe(2);
    await copies.forget();
    expect(keptIn(entries).length).toBe(0);
    await handler.close();
  });

  it("keeps nothing again once its person signed out while it was open", async () => {
    const store = made();
    const { handler, open } = await servedTo(store);
    const { copies, entries } = inMemory();
    const opened = await open(ada, copies);
    await copies.forget();
    store.applyPrimitives([{ op: "patch-node", id: "note:5", before: { title: (store.graph.getNode("note:5") as unknown as { title: string }).title }, after: { title: "Five" } }] as never, { author: host });
    await opened.pull();
    await written();
    expect(keptIn(entries).length).toBe(0);
    opened.close();
    await handler.close();
  });

  it("keeps nothing again once its person signed out in another tab", async () => {
    const store = made();
    const { handler, open } = await servedTo(store);
    const { copies, entries } = inMemory();
    const opened = await open(ada, copies);
    await written();
    expect(keptIn(entries).length).toBeGreaterThan(0);
    // Another tab: its own copy of the module, over the same database.
    vi.resetModules();
    const elsewhere = inMemory(entries, (await import("../../src/kept-copy.js")).copiesIn);
    await elsewhere.copies.forget();
    store.applyPrimitives([{ op: "patch-node", id: "note:6", before: { title: (store.graph.getNode("note:6") as unknown as { title: string }).title }, after: { title: "Six" } }] as never, { author: host });
    await opened.pull();
    await written();
    expect([...entries.keys()].filter((key) => key.includes("ada"))).toEqual([]);
    opened.close();
    await handler.close();
  });

  it("keeps nothing of a store's that writes while another tab signs out, even on a browser that never signed out before", async () => {
    const entries = new Map<string, string>();
    /** What one tab's store does as it keeps its copy: write only under the sign-out it opened under, and drop what slipped in. */
    let keepingElsewhere: (() => Promise<void>) | undefined;
    const fake = (onCleared?: () => Promise<void>) =>
      copiesIn({
        ready: async () => {},
        read: async (keys: readonly string[]) => keys.map((key) => entries.get(key) ?? null),
        write: async (written: ReadonlyMap<string, string | null>) => {
          for (const [key, value] of written) value === null ? entries.delete(key) : entries.set(key, value);
        },
        claim: async (key: string, value: string) => {
          const had = entries.get(key);
          if (had !== undefined) return had;
          entries.set(key, value);
          return value;
        },
        clear: async (then?: ReadonlyMap<string, string>) => {
          entries.clear();
          for (const [key, value] of then ?? []) entries.set(key, value);
          // Another tab's store writes in whatever moment comes next.
          await onCleared?.();
        },
      });
    const first = fake();
    const opened = await first.generation!();
    keepingElsewhere = async () => {
      if ((await first.generation!()) !== opened) return;
      await first.write("app\u0000human\u0000ada", "a copy");
      if ((await first.generation!()) !== opened) await first.write("app\u0000human\u0000ada", null);
    };
    const second = fake(() => keepingElsewhere!());
    await second.forget();
    keepingElsewhere = undefined;
    await keepingElsewhereAfter(first, opened);
    expect(keptIn(entries)).toEqual([]);
  });

  it("opens as before on a copy it cannot read", async () => {
    const store = made();
    const { handler, asked, open } = await servedTo(store);
    const { copies, entries } = inMemory();
    entries.set("app:copies\u0000human\u0000ada", "{not json");
    const opened = await open(ada, copies);
    expect(asked.at(-1)).not.toContain("since=");
    expect(opened.store.graph.getNode("memo:m")).toBeDefined();
    expect(entries.get("app:copies\u0000human\u0000ada")).not.toBe("{not json");
    opened.close();
    await handler.close();
  });
});
