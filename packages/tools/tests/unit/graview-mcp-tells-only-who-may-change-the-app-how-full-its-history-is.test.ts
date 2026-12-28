import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindSchema, createSchema, defineApp, defineNode, type AnySchema, type Principal, type Store } from "@graview/core";
import { holdToLimits, jsonBytes } from "@graview/core/limits";
import { createFileAdapter, serveStore, type ServedStore } from "@graview/ship";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createToolRuntime } from "../../src/index.js";
import { openHost, settledAdapter } from "../../src/cli.js";

/**
 * GRAVIEW MCP TELLS ONLY WHO MAY CHANGE THE APP HOW FULL ITS HISTORY IS
 * (Graview HQ feature:f-factory-agents-see-how-full). Once the app's
 * history is three quarters of its limit, an act that lands says so in one
 * more line of its answer — against a folder, from the store's own count,
 * and against a served store, as the server said it — to the owner and an
 * editor. A viewer, a visitor and the seat signed-out visitors share are
 * never told it, and nobody is below three quarters.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label });
  },
});
const policy = {
  roles: ["owner", "editor", "viewer"],
  grants: [
    { roles: ["owner", "editor"], mutations: "*" as const },
    { roles: ["viewer"], mutations: ["add-note"] },
    { roles: "*" as const, mutations: ["add-note"], visitors: true },
  ],
};
const app = defineApp({ name: "notes", schema, mutations: [add], policy, version: 1 });
const SEATS: Record<string, Principal> = {
  owner: { kind: "agent", id: "u-owner", roles: ["owner"] },
  editor: { kind: "agent", id: "u-editor", roles: ["editor"] },
  viewer: { kind: "agent", id: "u-viewer", roles: ["viewer"] },
  visitor: { kind: "visitor", id: "visitor-one" },
  shared: { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1" },
};
const NEVER = ["viewer", "visitor", "shared"] as const;
const seed = { nodes: Array.from({ length: 1 }, (_, n) => ({ id: `note:${n}`, kind: "note", label: `Note ${n}` })), edges: [] };

/** Holds a store's history to a limit it is `percent` of now. */
const fill = (store: Store<AnySchema>, percent: number) => {
  const bytes = store.log.opsFrom(store.log.horizon).reduce((sum, op) => sum + jsonBytes(op), 0);
  holdToLimits(store, { tailBytes: Math.floor((bytes * 100) / percent) });
};

let root: string;
let served: ServedStore<typeof schema> | undefined;
afterEach(async () => {
  await served?.close();
  served = undefined;
  rmSync(root, { recursive: true, force: true });
});

const lines = (result: { content: readonly { text: string }[] }) => result.content.map((part) => part.text);

describe("graview mcp against a folder", () => {
  it("says how full the history is to the owner and an editor, never to a viewer, a visitor or a shared seat, and to nobody below three quarters", async () => {
    root = mkdtempSync(join(tmpdir(), "graview-history-mcp-"));
    writeFileSync(join(root, "seed.json"), JSON.stringify(seed));
    for (const [who, percent, told] of [
      ["owner", 400, true],
      ["editor", 400, true],
      ["owner", 50, false],
      ["owner", 74, false],
      ["editor", 74, false],
      ...NEVER.map((who) => [who, 400, false] as const),
    ] as const) {
      const seat = SEATS[who]!;
      const host = await openHost(app, ["--data", root, "--seed", join(root, "seed.json")], seat);
      // A history long enough that one more change moves it by well under a percent.
      for (let n = 0; n < 300; n++) host.store.apply({ name: "add-note", args: { label: `Before ${n}` } }, { author: SEATS.owner! });
      fill(host.store as never, percent);
      const adapter = settledAdapter(createToolRuntime(host.store, { author: seat }), host);
      const result = await adapter.callTool("add-note", { label: `By ${who}` });
      expect(result.isError, who).toBeFalsy();
      const said = lines(result).filter((line) => line.startsWith("This app's history is"));
      expect(said, `${who} at ${percent}%`).toEqual(told ? [expect.stringMatching(/^This app's history is full: .+ \(\d+%\)\. Write fewer, shorter changes until it is archived\.$/)] : []);
      await host.close();
    }
  });
});

describe("graview mcp against a served store", () => {
  it("carries what graview serve said to the owner, and nothing to a viewer, a visitor or a shared seat", async () => {
    root = mkdtempSync(join(tmpdir(), "graview-history-mcp-"));
    served = await serveStore({ app, adapter: createFileAdapter(root), seed: seed as never, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? SEATS.viewer! });
    for (let n = 0; n < 300; n++) served.store.apply({ name: "add-note", args: { label: `Before ${n}` } }, { author: SEATS.owner! });
    // Just short of three quarters, the owner is told nothing.
    fill(served.store as never, 74);
    const short = await openHost(app, ["--remote-url", served.url, "--header", "authorization: owner"], SEATS.owner!);
    const quiet = await settledAdapter(createToolRuntime(short.store, { author: SEATS.owner! }), short).callTool("add-note", { label: "Short of it" });
    expect(quiet.isError).toBeFalsy();
    expect(lines(quiet).filter((line) => line.startsWith("This app's history is"))).toEqual([]);
    await short.close();
    fill(served.store as never, 400);
    for (const who of ["owner", ...NEVER]) {
      const seat = SEATS[who]!;
      const host = await openHost(app, ["--remote-url", served.url, "--header", `authorization: ${who}`], seat);
      const adapter = settledAdapter(createToolRuntime(host.store, { author: seat }), host);
      const result = await adapter.callTool("add-note", { label: `By ${who}` });
      expect(result.isError, who).toBeFalsy();
      const said = lines(result).filter((line) => line.startsWith("This app's history is"));
      expect(said, who).toEqual(who === "owner" ? [expect.stringMatching(/^This app's history is full:/)] : []);
      await host.close();
    }
  });
});
