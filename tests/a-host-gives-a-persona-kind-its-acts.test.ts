import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, z } from "@graview/core";
import { checkApp, compileDocument } from "@graview/core/check";
import { PERSONAS } from "../packages/core/src/rooms/persona-acts.js";
import { graviewSources } from "../scripts/lib/graview-sources.mjs";

/*
 * A HOST GIVES A PERSONA KIND ITS ACTS (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as). Acting as a persona is
 * loaded apart (`rooms/persona.ts`, lent through `PERSONAS`), so a page's
 * first load carries none of it. An agent claims a persona through a host,
 * so every host this repo ships loads it before it loads or compiles an app,
 * bundled as a host would bundle it, and an app with a persona kind is given
 * `graview:act-as` with no import of its own. Where it was not loaded when
 * the app was put together, `graview check` and the compile say so rather
 * than dropping the act quietly.
 */

const repo = fileURLToPath(new URL("..", import.meta.url));
const ACTS = ["graview:act-as", "graview:stop-acting-as"];
const PERSONA_MODULE = "packages/core/src/rooms/persona.ts";

/** The hosts that apply an agent's acts: serve and preview, the dev server, the hub's in-app answer, and graview mcp. */
const HOSTS = {
  "@graview/ship's handler (serve, preview, a host's own server)": "packages/ship/src/handler.ts",
  "graview serve and graview preview": "packages/ship/src/cli.ts",
  "the dev server": "packages/ship/src/dev.ts",
  "the hub's in-app answer": "packages/hub/src/runtime/in-app.ts",
  "graview mcp": "packages/tools/src/cli.ts",
  "an MCP server over stdio": "packages/tools/src/mcp-stdio.ts",
  "an MCP server over HTTP": "packages/tools/src/mcp-http.ts",
} as const;

/** A host's other packages, kept out of its bundle: only the framework's own sources are read. */
const theirs = { name: "theirs", setup(build: { onResolve(options: { filter: RegExp }, run: (args: { path: string }) => { path: string; external: boolean } | undefined): void }) { build.onResolve({ filter: /^[^./]/ }, (args) => (args.path.startsWith("@graview/") ? undefined : { path: args.path, external: true })); } };

/** The source modules a bundle of one module carries, tree-shaken as a host's or a page's build would be. */
async function carried(contents: string, platform: "node" | "browser"): Promise<string[]> {
  const esbuild = createRequire(join(repo, "package.json"))("esbuild");
  const result = await esbuild.build({ stdin: { contents, resolveDir: repo, loader: "ts" }, bundle: true, write: false, format: "esm", platform, external: ["react", "react-dom", "react/jsx-runtime", "react-dom/client"], jsx: "automatic", metafile: true, logLevel: "silent", plugins: [graviewSources(repo), ...(platform === "node" ? [theirs] : [])] });
  // What the output holds, not every module read on the way: one tree-shaken away holds no bytes.
  const held = Object.values(result.metafile.outputs as Record<string, { inputs: Record<string, { bytesInOutput: number }> }>).flatMap((output) => Object.entries(output.inputs).filter(([, one]) => one.bytesInOutput > 0).map(([input]) => input));
  return held.map((input) => input.replace(/^.*?packages\//, "packages/"));
}

const document = {
  format: "graview-document",
  formatVersion: 1,
  name: "Household",
  kinds: {
    member: { people: true, label: "{name}", fields: { name: { type: "string", required: true } } },
    desk: { persona: true, label: "{name}", fields: { name: { type: "string", required: true }, heldBy: { type: "string" }, heldByName: { type: "string" }, heldFor: { type: "string" }, heldUntil: { type: "string" } }, edges: { owner: { to: ["member"] } } },
  },
};

/** A TypeScript app whose persona kind is written by hand, never through personaKind(). */
function handWritten() {
  const installation = declareInstallation({ roles: ["keeper"], admin: "keeper" });
  const desk = defineNode("desk", {
    fields: z.object({ name: z.string(), heldBy: z.string().optional(), heldByName: z.string().optional(), heldFor: z.string().optional(), heldUntil: z.string().optional() }),
    edges: { owner: { to: ["user"], cardinality: "one" } },
    persona: true,
    label: (node) => node.name,
  });
  return defineApp({ name: "household", schema: createSchema([desk, ...installation.kinds]), mutations: [...installation.mutations] as never });
}

const actsOf = (app: { readonly mutations?: readonly { readonly name: string }[] }) => (app.mutations ?? []).map((act) => act.name).filter((name) => ACTS.includes(name));

describe("a persona kind's acts, where an app is put together", () => {
  const lent = PERSONAS.acts;
  afterEach(() => {
    PERSONAS.acts = lent;
  });

  it("are there once acting as a persona is loaded, and nothing is said", () => {
    expect(lent).toBeDefined();
    const app = handWritten();
    expect(actsOf(app)).toEqual(ACTS);
    expect(checkApp(app as never).findings.filter((one) => one.code === "persona-acts-not-loaded")).toEqual([]);
    const compiled = compileDocument(document);
    expect(compiled.findings.filter((one) => one.code === "persona-acts-not-loaded")).toEqual([]);
    expect(compiled.ok && actsOf(compiled.app)).toEqual(ACTS);
  });

  it("are missing where it was not, and graview check and the compile say so plainly", () => {
    PERSONAS.acts = undefined;
    const app = handWritten();
    const compiled = compileDocument(document);
    PERSONAS.acts = lent;
    expect(actsOf(app)).toEqual([]);
    const said = checkApp(app as never).findings.filter((one) => one.code === "persona-acts-not-loaded");
    expect(said.map((one) => `${one.severity} ${one.where}`)).toEqual(['warning defineNode("desk").persona']);
    expect(said[0]!.message).toMatch(/no graview:act-as or graview:stop-acting-as: no agent may act as it here/);
    expect(compiled.findings.filter((one) => one.code === "persona-acts-not-loaded").map((one) => `${one.severity} ${(one as { path?: string }).path}`)).toEqual(["warning kinds.desk.persona"]);
  });
});

describe("acting as a persona, in a bundle", () => {
  it("is in no page's first load: a visitor's form, or an app's own page", async () => {
    expect(await carried(`import { mount } from "@graview/embed/form"; globalThis.mount = mount;`, "browser")).not.toContain(PERSONA_MODULE);
    expect(await carried(`import { defineApp, Store } from "@graview/core"; globalThis.x = [defineApp, Store];`, "browser")).not.toContain(PERSONA_MODULE);
  }, 120_000);

  for (const [host, path] of Object.entries(HOSTS)) {
    it(`is loaded by ${host}, with no import of the app's own`, async () => {
      expect(await carried(`import * as host from "./${path}"; globalThis.host = host;`, "node")).toContain(PERSONA_MODULE);
    }, 120_000);
  }
});
