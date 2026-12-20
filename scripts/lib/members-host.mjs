/**
 * A HOST'S PAGE FOR AN APP THAT DECLARES NO PEOPLE (Graview HQ
 * feature:f-at-offers-an-apps-members), for `verify-rooms`: a small list of
 * jobs with talk turned on, mounted through the embed as a host mounts it.
 * The address says who sits down (`seat`), whom the host names
 * (`people=members`, two people; `team`, an agent the host tells beside
 * them; `none`), the scheme (`theme`) whether a model is
 * lent (`ai=on`) and whether the host takes pictures (`files=on`).
 */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { graviewSources } from "./graview-sources.mjs";
import { portFor } from "./ports.mjs";
import { vacant } from "./serve.mjs";

const PORT = "rooms-members";

export async function serveMembersHost(repoRoot) {
  const esbuild = createRequire(import.meta.url)("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-rooms-members-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { createSchema, defineApp, defineNode, z } from "@graview/core";
        const asked = new URLSearchParams(location.search);
        const job = defineNode("job", { fields: z.object({ label: z.string() }), plural: "Jobs", label: (node) => node.label });
        const app = defineApp({ name: "Jobs", schema: createSchema([job]), mutations: [], policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: "*", mutations: [] }] } });
        const seats = {
          sam: { kind: "human", id: "acct-sam", name: "Sam", roles: ["owner"] },
          nora: { kind: "human", id: "acct-nora", name: "Nora Park", roles: ["member"] },
        };
        const members = [{ id: "acct-sam", name: "Sam" }, { id: "acct-nora", name: "Nora Park" }];
        const people = { members, team: [...members, { id: "agent-desk", name: "Desk", kind: "agent", mentionable: true }] }[asked.get("people")];
        window.__seats = seats;
        window.__handle = mount(document.getElementById("app"), {
          app,
          talk: true,
          seed: { nodes: [{ id: "j1", kind: "job", label: "Fix the gate" }], edges: [] },
          principal: seats[asked.get("seat") ?? "sam"],
          ...(people ? { people } : {}),
          ...(asked.get("ai") === "on" ? { ai: { name: "stub", thinking: { model: "stub", think: async () => ({ text: JSON.stringify({ answer: "One job is open.", pick: [] }) }) } } } : {}),
          ...(asked.get("files") === "on" ? { files: { kinds: ["image/*"], maxBytes: 1_000_000, upload: async () => { throw new Error("Not in this test."); } } } : {}),
          scheme: asked.get("theme") === "dark" ? "dark" : "light",
          sceneUnderPages: false,
          face: "pages",
          bar: true,
          label: "Jobs",
          heading: 1,
          height: "100%",
          fonts: false,
          studio: false,
          routing: "address",
          basePath: "/jobs/",
        });
        window.__handle.drawn().then(() => { window.__ready = true; });
      `,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    outdir: out,
    entryNames: "entry",
    define: { "process.env.NODE_ENV": '"development"' },
    jsx: "automatic",
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Jobs</title><style>body{margin:0}#app{position:relative;height:100vh}</style></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    const file = join(out, path.replace(/^\/+/, ""));
    if (path.endsWith(".js") && file.startsWith(out) && existsSync(file)) {
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(readFileSync(file));
    } else if (path.startsWith("/jobs")) {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(page);
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  await vacant(portFor(PORT));
  await new Promise((ready) => server.listen(portFor(PORT), ready));
  return {
    url: (path, asked) => `http://localhost:${portFor(PORT)}/jobs${path}?${new URLSearchParams(asked)}`,
    stop: () => {
      server.close();
      rmSync(out, { recursive: true, force: true });
    },
  };
}
