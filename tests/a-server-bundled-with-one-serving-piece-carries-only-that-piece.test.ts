import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * WHAT A SERVER SERVES A SEAT THROUGH KEEPS ONLY WHAT IT CALLS.
 *
 * `@graview/core/serving` is two pieces, each an entry a host may load
 * alone: `/serving/present` (a seat served the app as it is now) and
 * `/serving/busy` (a log that keeps a record as Busy). Bundled the way a
 * Worker is — esbuild from core's own folder, each package's `exports` and
 * `sideEffects` as a stranger installs them — a server that loads one piece
 * carries none of the other's modules, and serves what its piece serves; a
 * seat or a log that needs the piece it did not load is refused, the error
 * naming that piece, never served whole. Loaded whole, both are served.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "graview-serving-pieces-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const PIECE_MODULES = {
  present: ["core/dist/seat-present.js", "core/dist/ops/present-only.js"],
  busy: ["core/dist/ops/kept-busy.js"],
} as const;
type Piece = keyof typeof PIECE_MODULES;
type Bundled = typeof import("@graview/core");

const bundles: Record<"present" | "busy" | "whole", { readonly modules: readonly string[]; readonly bytes: number; readonly core: Bundled }> = {} as never;

beforeAll(async () => {
  const esbuild = await import("esbuild");
  for (const [name, entry] of [["present", "@graview/core/serving/present"], ["busy", "@graview/core/serving/busy"], ["whole", "@graview/core/serving"]] as const) {
    const outfile = join(dir, `${name}.mjs`);
    const result = await esbuild.build({
      stdin: { contents: `import "${entry}";\nexport { bindSchema, createSchema, defineNode, logSeenBy, nodeRef, ServingPartNotLoaded, Store, z } from "@graview/core";\n`, resolveDir: join(repo, "packages/core"), loader: "js" },
      bundle: true,
      format: "esm",
      platform: "neutral",
      mainFields: ["module", "main"],
      conditions: ["workerd", "worker", "browser"],
      treeShaking: true,
      minify: true,
      metafile: true,
      outfile,
      logLevel: "silent",
    });
    const inputs = Object.values(result.metafile.outputs)[0]!.inputs;
    const modules = Object.entries(inputs)
      .filter(([, input]) => input.bytesInOutput > 0)
      .map(([path]) => path.replace(/^.*packages\//, ""));
    bundles[name] = { modules, bytes: Object.values(result.metafile.outputs)[0]!.bytes, core: (await import(pathToFileURL(outfile).href)) as Bundled };
  }
}, 120_000);

const OLD = "the first words";

/** A note written, then rewritten by a member; with `busy`, then kept as Busy by the host. */
function opened(core: Bundled, busy: boolean) {
  const { bindSchema, createSchema, defineNode, nodeRef, Store, z } = core;
  const note = defineNode("note", { fields: z.object({ label: z.string(), body: z.string().max(5000).optional() }), plural: "Notes" });
  const schema = createSchema([note]);
  const make = bindSchema(schema).defineMutation;
  const mutations = [
    make("add-note", {
      title: "Add a note",
      creates: ["note"],
      input: z.object({ id: z.string(), label: z.string(), body: z.string().optional() }),
      apply(ctx, args) {
        ctx.addNode({ id: args.id, kind: "note", label: args.label, ...(args.body !== undefined ? { body: args.body } : {}) } as never);
      },
    }),
    make("edit-note", {
      title: "Edit a note",
      subject: { kinds: ["note"], arg: "id" },
      input: z.object({ id: nodeRef(["note"]), label: z.string().optional(), body: z.string().optional() }),
      apply(ctx, args) {
        ctx.patchNode(args.id, { ...(args.label !== undefined ? { label: args.label } : {}), ...(args.body !== undefined ? { body: args.body } : {}) } as never);
      },
    }),
  ];
  const policy = { grants: [{ roles: ["editor", "owner"], mutations: "*" as const }], sees: [{ roles: "*" as const, kinds: ["note"] }] };
  const store = new Store({ schema, mutations: mutations as never, policy, snapshot: { nodes: [], edges: [] } });
  store.apply({ name: "add-note", args: { id: "note:a", label: "A", body: OLD } }, { author: owner });
  store.apply({ name: "edit-note", args: { id: "note:a", body: "the words now" } }, { author: member });
  if (busy) store.apply({ name: "edit-note", args: { id: "note:a", label: "Busy" } }, { author: host, keptBusy: { id: "note:a", fields: ["body", "label"] } });
  return store;
}

const owner = { kind: "human", id: "acct-oli", name: "Oli", roles: ["owner"] } as const;
const member = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] } as const;
const visitor = { kind: "human", id: "acct-lin", name: "Lin", roles: ["reader"], linkVisitor: true } as const;
const host = { kind: "system", id: "calendar" } as const;

const said = (ops: readonly unknown[]) => JSON.stringify(ops);

/** What the seat is served, or the piece the refusal names. */
function servedOrRefused(core: Bundled, busy: boolean, seat: typeof member | typeof visitor): { readonly served: string } | { readonly refused: Piece } {
  const store = opened(core, busy);
  try {
    return { served: said(core.logSeenBy(store as never, seat as never)) };
  } catch (error) {
    if (!(error instanceof core.ServingPartNotLoaded)) throw error;
    expect(error.message).toContain(`@graview/core/serving/${error.piece}`);
    return { refused: error.piece };
  }
}

describe("a server bundled with one serving piece", () => {
  for (const [loaded, other] of [["present", "busy"], ["busy", "present"]] as const) {
    it(`loading ${loaded} alone, carries its modules and none of ${other}'s`, () => {
      const { modules } = bundles[loaded];
      for (const module of PIECE_MODULES[loaded]) expect(modules).toContain(module);
      for (const module of PIECE_MODULES[other]) expect(modules).not.toContain(module);
      // What only the other piece carries stays out whole: thousands of bytes, not one module.
      expect(bundles.whole.bytes - bundles[loaded].bytes).toBeGreaterThan(5_000);
    });
  }

  it("loading the present piece alone, serves a visitor on the link the app as it is now, and refuses a log kept as Busy, naming the busy piece", () => {
    const { core } = bundles.present;
    const visiting = servedOrRefused(core, false, visitor);
    expect(visiting).toHaveProperty("served");
    expect((visiting as { served: string }).served).not.toContain(OLD);
    expect((visiting as { served: string }).served).toContain("the words now");
    expect(servedOrRefused(core, true, visitor)).toEqual({ refused: "busy" });
    expect(servedOrRefused(core, true, member)).toEqual({ refused: "busy" });
  });

  it("loading the busy piece alone, serves a member a log kept as Busy as it read once kept so, and refuses a visitor on the link, naming the present piece", () => {
    const { core } = bundles.busy;
    const serving = servedOrRefused(core, true, member);
    expect(serving).toHaveProperty("served");
    expect((serving as { served: string }).served).not.toContain(OLD);
    expect((serving as { served: string }).served).toContain('"label":"Busy"');
    expect(servedOrRefused(core, false, visitor)).toEqual({ refused: "present" });
    expect(servedOrRefused(core, true, visitor)).toEqual({ refused: "present" });
  });

  it("loading both, serves the visitor and the member over a log kept as Busy, each without what was replaced", () => {
    const { core, modules } = bundles.whole;
    for (const module of [...PIECE_MODULES.present, ...PIECE_MODULES.busy]) expect(modules).toContain(module);
    for (const seat of [visitor, member]) {
      const served = servedOrRefused(core, true, seat);
      expect(served).toHaveProperty("served");
      expect((served as { served: string }).served).not.toContain(OLD);
      expect((served as { served: string }).served).toContain('"label":"Busy"');
    }
  });
});
