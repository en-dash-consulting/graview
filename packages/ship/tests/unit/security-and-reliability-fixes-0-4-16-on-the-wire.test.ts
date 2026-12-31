import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), secret: z.string().optional() }) });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string(), secret: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label, ...(args.secret ? { secret: args.secret } : {}) });
  },
});
const edit = defineMutation("edit", {
  title: "Edit a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string().optional(), secret: z.string().optional() }),
  describe: (args) => `Call it ${args.label ?? "something"}`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { ...(args.label !== undefined ? { label: args.label } : {}), ...(args.secret !== undefined ? { secret: args.secret } : {}) });
  },
});
const remove = defineMutation("remove", {
  title: "Remove a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const grants = [
  { roles: ["editor"], mutations: "*" as const },
  { roles: "*" as const, visitors: true, mutations: "*" as const },
];
const POLICIES: Record<string, Policy> = {
  "no sights": { roles: ["editor"], grants },
  "a sight": { roles: ["editor"], grants, sees: [{ roles: "*", kinds: ["note"] }] },
};
const pat: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const bo: Principal = { kind: "human", id: "acct-bo", name: "Bo", roles: ["editor"] };
const VISITORS: readonly (readonly [string, Principal])[] = [
  ["seat 1", { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] }],
  ["seat 2", { kind: "human", id: "acct-lee", name: "Lee", linkVisitor: true, roles: ["editor"] }],
];
const ONLY_YOUR_OWN = "You can take back only a change you made yourself.";
const CHANGED_SINCE = "This can no longer be taken back: what it changed has been changed since.";
const PATS = /OLD-VALUE|SECRET-ONE|SECRET-TWO|Pat|acct-pat|Call it|Remove a note/;

function hosted(policy: Policy) {
  const app = defineApp({ name: "notes", schema, mutations: [add, edit, remove], policy, version: 1 });
  const store = new Store({ schema, mutations: app.mutations ?? [], policy, snapshot: { nodes: [], edges: [] } as never });
  const live = liveProtocol({ store, version: 1 });
  const peers: LivePeer[] = [];
  let cid = 0;
  const open = async (seat: Principal) => {
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(seat, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
    peers.push(peer);
    await live.receive(peer, JSON.stringify({ t: "hello", seq: store.log.length - 1 }), [], peers);
    const send = async (message: Record<string, unknown>) => {
      const id = `c${++cid}`;
      await live.receive(peer, JSON.stringify({ ...message, cid: id }), [], peers);
      return heard.find((one) => "cid" in one && one.cid === id) as (LiveServerMessage & Record<string, unknown>) | undefined;
    };
    return { peer, heard, send };
  };
  const seats = new Map<string, Principal>();
  const handler = createStoreHandler({ app, store, seatOf: (request) => seats.get(request.headers.get("x-seat") ?? "") ?? pat });
  const post = async (seat: Principal, body: Record<string, unknown>) => {
    const name = `${seat.id}:${seat.visitorKey ?? ""}`;
    seats.set(name, seat);
    const response = await (await handler).handle(new Request("http://store/graview/ops", { method: "POST", headers: { "x-seat": name, "content-type": "application/json" }, body: JSON.stringify(body) }));
    return { status: response.status, text: await response.text() };
  };
  const history = () => {
    store.apply({ name: "add", args: { id: "kept", label: "OLD-VALUE" } }, { author: pat });
    const edited = store.apply({ name: "edit", args: { id: "kept", label: "Kept" } }, { author: pat }).batch;
    store.apply({ name: "add", args: { id: "gone", label: "Gone", secret: "SECRET-ONE" } }, { author: pat });
    const removed = store.apply({ name: "remove", args: { id: "gone" } }, { author: pat }).batch;
    return { edited, removed };
  };
  return { store, open, post, history, close: async () => (await handler).close() };
}

const label = (store: Store<typeof schema>) => store.graph.getNode("kept")?.["label"];

for (const [policyName, policy] of Object.entries(POLICIES)) {
  describe(`holds case 3.1 over the wire (${policyName})`, () => {
    for (const [what, visitor] of VISITORS) {
      it(`holds case 3.2 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        const { edited, removed } = at.history();
        const page = await at.open(visitor);
        for (const batch of [edited, removed]) {
          const answer = await page.send({ t: "undo", batches: [batch] });
          expect(answer).toMatchObject({ t: "refused", sentence: ONLY_YOUR_OWN });
          expect(JSON.stringify(answer)).not.toMatch(PATS);
          expect(JSON.stringify(answer)).not.toContain(batch);
        }
        expect(label(at.store)).toBe("Kept");
        expect(at.store.graph.getNode("gone")).toBeUndefined();
        await at.close();
      });

      it(`holds case 3.3 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        const { edited, removed } = at.history();
        for (const batch of [edited, removed]) {
          const answer = await at.post(visitor, { undo: [batch] });
          expect(answer.status).not.toBe(200);
          expect(JSON.parse(answer.text)).toMatchObject({ error: ONLY_YOUR_OWN });
          expect(answer.text).not.toMatch(PATS);
          expect(answer.text).not.toContain(batch);
        }
        expect(label(at.store)).toBe("Kept");
        expect(at.store.graph.getNode("gone")).toBeUndefined();
        await at.close();
      });

      it(`holds case 3.4 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        at.history();
        const page = await at.open(visitor);
        const mine = await page.send({ t: "call", batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Mine" } }] });
        expect(mine).toMatchObject({ t: "ack" });
        expect(await page.send({ t: "undo", batches: ["batch:mine:1"] })).toMatchObject({ t: "ack" });
        expect(label(at.store)).toBe("Kept");
        const again = at.store.apply({ name: "edit", args: { id: "kept", label: "Mine again" } }, { author: visitor }).batch;
        expect((await at.post(visitor, { undo: [again] })).status).toBe(200);
        expect(label(at.store)).toBe("Kept");
        await at.close();
      });

      it(`holds case 3.5 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        at.history();
        const mine = at.store.apply({ name: "edit", args: { id: "kept", label: "Mine" } }, { author: visitor }).batch;
        at.store.apply({ name: "edit", args: { id: "kept", label: "Changed-again" } }, { author: pat });
        const page = await at.open(visitor);
        expect(await page.send({ t: "undo", batches: [mine] })).toMatchObject({ t: "refused", sentence: CHANGED_SINCE });
        expect(JSON.parse((await at.post(visitor, { undo: [mine] })).text)).toMatchObject({ error: CHANGED_SINCE });
        expect(label(at.store)).toBe("Changed-again");
        await at.close();
      });

      it(`holds case 3.6 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        at.history();
        at.store.apply({ name: "edit", args: { id: "kept", label: "Now-value" } }, { author: pat });
        const base = [{ node: "kept", field: "label", rev: 0 }];
        const page = await at.open(visitor);
        const said = await page.send({ t: "call", calls: [{ name: "edit", args: { id: "kept", label: "Mine" } }], base });
        expect(said).toMatchObject({ t: "conflict" });
        expect(JSON.stringify(said)).not.toMatch(PATS);
        const posted = await at.post(visitor, { calls: [{ name: "edit", args: { id: "kept", label: "Mine" } }], base });
        expect(posted.status).toBe(409);
        expect(JSON.parse(posted.text)).toMatchObject({ conflict: true });
        expect(posted.text).not.toMatch(PATS);
        expect(label(at.store)).toBe("Now-value");
        await at.close();
      });

      it(`holds case 3.7 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        at.store.apply({ name: "add", args: { id: "kept", label: "First" } }, { author: pat });
        const page = await at.open(visitor);
        expect(await page.send({ t: "call", batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Before", secret: "SECRET-ONE" } }] })).toMatchObject({ t: "ack" });
        at.store.apply({ name: "edit", args: { id: "kept", label: "Now-value", secret: "SECRET-TWO" } }, { author: pat });
        const resent = await page.send({ t: "call", batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Before", secret: "SECRET-ONE" } }] });
        expect(resent).toMatchObject({ t: "ack", batch: "batch:mine:1" });
        expect(JSON.stringify(resent)).not.toMatch(/First|SECRET-ONE|SECRET-TWO|acct-pat/);
        const posted = await at.post(visitor, { batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Before", secret: "SECRET-ONE" } }] });
        expect(posted.status).toBe(200);
        expect(posted.text).not.toMatch(/First|SECRET-ONE|SECRET-TWO|acct-pat/);
        expect(at.store.log.all().filter((op) => op.batch === "batch:mine:1")).toHaveLength(1);
        await at.close();
      });
    }

    for (const [what, first, second] of [
      ["pair 1", { kind: "human", id: "anonymous", shared: true, roles: [] }, { kind: "human", id: "anonymous", shared: true, roles: [] }],
      ["pair 2", { kind: "human", id: "anonymous", shared: true, visitorKey: "shared-key", roles: [] }, { kind: "human", id: "anonymous", shared: true, visitorKey: "shared-key", roles: [] }],
    ] as const) {
      it(`holds case 3.8 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        at.store.apply({ name: "add", args: { id: "asked", label: "Asked", secret: "A-PRIVATE" } }, { author: first as Principal, batch: "batch:vtag:1" });
        at.store.apply({ name: "edit", args: { id: "asked", secret: "Answered" } }, { author: pat });
        const page = await at.open(second as Principal);
        const resent = await page.send({ t: "call", batch: "batch:vtag:1", calls: [{ name: "add", args: { id: "other", label: "Other" } }] });
        expect(JSON.stringify(resent)).not.toContain("A-PRIVATE");
        const posted = await at.post(second as Principal, { batch: "batch:vtag:1", calls: [{ name: "add", args: { id: "other", label: "Other" } }] });
        expect(posted.text).not.toContain("A-PRIVATE");
        expect(at.store.graph.getNode("other")).toBeUndefined();
        await at.close();
      });
    }

    it("holds case 3.9 over the wire", async () => {
      const at = hosted(policy);
      const keyless: Principal = { kind: "human", id: "anonymous", shared: true, roles: [] };
      at.store.apply({ name: "add", args: { id: "asked", label: "Asked" } }, { author: keyless, batch: "batch:vtag:1" });
      const page = await at.open(keyless);
      const resent = await page.send({ t: "call", batch: "batch:vtag:1", calls: [{ name: "add", args: { id: "asked", label: "Asked" } }] });
      expect(resent).toMatchObject({ t: "ack", batch: "batch:vtag:1", ops: [] });
      const posted = await at.post(keyless, { batch: "batch:vtag:1", calls: [{ name: "add", args: { id: "asked", label: "Asked" } }] });
      expect(posted.status).toBe(200);
      expect(JSON.parse(posted.text)).toMatchObject({ batch: "batch:vtag:1", ops: [] });
      expect(at.store.log.all().filter((op) => op.batch === "batch:vtag:1")).toHaveLength(1);
      await at.close();
    });

    for (const [what, visitor] of VISITORS) {
      it(`holds case 3.10 over the wire for ${what}`, async () => {
        const at = hosted(policy);
        at.store.apply({ name: "add", args: { id: "kept", label: "First" } }, { author: pat });
        const page = await at.open(visitor);
        expect(await page.send({ t: "call", batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Back" } }] })).toMatchObject({ t: "ack" });
        at.store.apply({ name: "edit", args: { id: "kept", label: "Between" } }, { author: pat });
        at.store.apply({ name: "edit", args: { id: "kept", label: "Back" } }, { author: pat });
        const resent = await page.send({ t: "call", batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Back" } }] });
        expect(resent).toMatchObject({ t: "ack", batch: "batch:mine:1" });
        expect(JSON.stringify(resent)).not.toContain("First");
        const posted = await at.post(visitor, { batch: "batch:mine:1", calls: [{ name: "edit", args: { id: "kept", label: "Back" } }] });
        expect(posted.text).not.toContain("First");
        await at.close();
      });
    }

    it("holds case 3.11 over the wire", async () => {
      const at = hosted(policy);
      const { edited } = at.history();
      const page = await at.open(bo);
      expect(await page.send({ t: "undo", batches: [edited] })).toMatchObject({ t: "ack" });
      expect(label(at.store)).toBe("OLD-VALUE");
      at.store.apply({ name: "edit", args: { id: "kept", label: "Now-value" } }, { author: pat });
      const conflict = (await at.post(bo, { calls: [{ name: "edit", args: { id: "kept", label: "Bos" } }], base: [{ node: "kept", field: "label", rev: 0 }] })).text;
      expect(JSON.parse(conflict)).toMatchObject({ conflicts: [{ by: "Pat", theirs: "Now-value" }] });
      expect((await page.send({ t: "call", batch: "batch:bos:1", calls: [{ name: "edit", args: { id: "kept", label: "Bos" } }] }))).toMatchObject({ t: "ack" });
      const resent = await page.send({ t: "call", batch: "batch:bos:1", calls: [{ name: "edit", args: { id: "kept", label: "Bos" } }] });
      expect(resent).toMatchObject({ t: "ack", batch: "batch:bos:1" });
      expect(JSON.stringify(resent)).toContain("Now-value");
      await at.close();
    });
  });
}
