import { createMemoryAdapter, createSchema, declareInstallation, defineApp, defineNode, visitorAskerOf, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, seatHeaders } from "../../src/index.js";

/*
 * A VISITOR'S EARLIER CONVERSATION IS SERVED AS THEIRS OVER THE WIRE
 * (Graview HQ feature:f-old-visitor-askers-served-as-digests). A request a
 * visitor sent the owners in an earlier version, kept as it was kept then,
 * is served on every route — the state and the export, as the log is —
 * under the name `visitorAskerOf` gives that visitor now.
 */
const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task, ...installation.kinds]), mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }), version: 1 });

const KEY = "c0ffee11c0ffee22c0ffee33c0ffee44";
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: KEY };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const seed = {
  nodes: [
    { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" },
    { id: "message:owners-earlier", kind: "message", room: "owners", body: "Please add a map", author: "anonymous", authorKind: "human", at: "2026-11-02T10:00:00.000Z", asker: `visitor~${KEY}`, intent: "request" },
  ],
  edges: [],
};
const at = (path: string, principal: Principal) => new Request(`https://store.example${path}`, { headers: { "content-type": "application/json", ...seatHeaders(principal) } });

describe("a request a visitor sent the owners in an earlier version", () => {
  it("is served to the owners on every route under the visitor's name of now", async () => {
    const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true, talk: { visitors: "limited" } } as never);
    for (const path of ["/graview/state", "/graview/export"]) {
      const said = JSON.stringify(await (await handler.handle(at(path, nora))).json());
      expect(said, path).toContain("Please add a map");
      expect(said, path).not.toContain(KEY);
      expect(said, path).toContain(visitorAskerOf(visitor)!);
    }
  });
});
