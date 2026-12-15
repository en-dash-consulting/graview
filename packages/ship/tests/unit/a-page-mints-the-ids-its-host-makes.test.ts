import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, openRemote, openStore, seatHeaders } from "../../src/index.js";

/**
 * A PAGE MINTS THE IDS ITS HOST MAKES. A seat that does not see every note
 * mints ids of its own, marked by a secret the host keeps with the store
 * (`StoredMeta.idSecret`): the same each time the store is opened, a
 * different one for another app, and never served. The host hands the page
 * its own seat's mark, so the id the page mints is the one made there.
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
const app = defineApp({ name: "notes", schema, mutations: [jot], invariants: [], policy, version: 1 });
const ada: Principal = { kind: "human", id: "person:ada", roles: ["writer"] };

/** A memory adapter that keeps its meta, as a host's does. */
function keptAdapter() {
  const metas = new Map<string, Record<string, unknown>>();
  return { metas, adapter: Object.assign(createMemoryAdapter(), { loadMeta: async (scope: string) => (metas.get(scope) ?? null) as never, saveMeta: async (scope: string, meta: object) => void metas.set(scope, meta as Record<string, unknown>) }) };
}

const markOf = (id: string) => id.slice(id.lastIndexOf(".") + 1);

describe("a page mints the ids its host makes", () => {
  it("keeps the app's secret with the store, so a seat's mark is the same once it is opened again", async () => {
    const { adapter, metas } = keptAdapter();
    const first = await openStore({ app, adapter });
    const made = first.store.apply({ name: "jot", args: { label: "Cake" } }, { author: ada }).minted![0]!;
    await first.flush();
    first.close();
    const secret = metas.get("notes")?.["idSecret"];
    expect(typeof secret === "string" && secret.length >= 32).toBe(true);
    const again = await openStore({ app, adapter });
    expect(again.store.seatMarkOf(ada)).toBe(markOf(made));
    // Another app, another secret: the same seat is marked apart.
    const other = await openStore({ app: { ...app, name: "other" }, adapter });
    expect(other.store.seatMarkOf(ada)).not.toBe(markOf(made));
    expect(metas.get("other")?.["idSecret"]).not.toBe(secret);
  });

  it("hands the page its seat's own mark and never the secret, and the page's id is the one made", async () => {
    const { adapter, metas } = keptAdapter();
    const handler = await createStoreHandler({ app, adapter, trustSeatHeaders: true });
    const state = (await (await handler.handle(new Request("https://store.example/graview/state", { headers: seatHeaders(ada) }))).json()) as { mark?: string };
    expect(state.mark).toBe(handler.store.seatMarkOf(ada));
    const secret = metas.get("notes")?.["idSecret"] as string;
    expect(JSON.stringify(state)).not.toContain(secret);

    const fetcher = (async (url: string, init?: RequestInit) => handler.handle(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), ...seatHeaders(ada) } }))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://store.example", principal: ada, fetch: fetcher, pollMs: 0 });
    const id = remote.store.apply({ name: "jot", args: { label: "Milk" } }).minted![0]!;
    await remote.settled();
    expect(markOf(id)).toBe(state.mark);
    expect(handler.store.graph.getNode(id)).toMatchObject({ label: "Milk" });
    remote.close();
  });
});
