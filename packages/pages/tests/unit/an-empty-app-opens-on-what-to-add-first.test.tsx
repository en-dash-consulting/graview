// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { composeDesign } from "@graview/core/compose";
import { editDocument, type GraviewDocument } from "@graview/core/document";
import { declaredViews, fetchDeclaredLenses, fetchHomeView } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";

/**
 * AN EMPTY APP OPENS ON WHAT TO ADD FIRST, AND A FEW RECORDS ON WHAT THEY ARE
 * (Roadmap f-first-home-leads-with-jobs-not-zeros). A near-first app on
 * Graview Cloud opened on "0 skills, 0 designs, 0 tools…" and "Nothing right
 * now.". Given the design `composeDesign` proposes, its home on the routed
 * face says no count of nothing and stands no section with nothing in it:
 * empty, the way in alone; with records, the composed home, its job first.
 */
const studio = {
  format: "graview-document",
  formatVersion: 1,
  name: "Studio kit",
  kinds: {
    skill: { noun: "skill", plural: "skills", fields: { name: { type: "string", required: true } } },
    design: { noun: "design", plural: "designs", fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["draft", "review", "shipped"] } }, edges: { skill: { to: ["skill"], cardinality: "one" } } },
    tool: { noun: "tool", plural: "tools", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-skill": { title: "Add a skill", creates: "skill" }, "add-design": { title: "Add a design", creates: "design" }, "add-tool": { title: "Add a tool", creates: "tool" } },
  purpose: { jobs: [{ name: "in-review", ask: "Which designs are waiting for review?", kind: "design", where: "status == 'review'" }] },
  roles: ["owner"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }] },
} as unknown as GraviewDocument;
const edited = editDocument(studio, composeDesign(studio).edits);
if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
const compiled = compileDocument(edited.document);
if (!compiled.ok) throw new Error("the studio did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };

beforeAll(() => Promise.all([fetchDeclaredLenses(), fetchHomeView()]));

async function home(nodes: readonly Record<string, unknown>[]) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: { nodes, edges: [] } as never });
  await act(async () => root.render(<PagesApp context={{ store, views: declaredViews(app), principal: owner }} initialPath="/" />));
  await act(async () => new Promise((done) => setTimeout(done, 30)));
  const said = host.querySelector("main")?.textContent ?? "";
  const heading = host.querySelector("main h2")?.textContent ?? null;
  await act(async () => root.unmount());
  host.remove();
  return { said, heading };
}

const ZERO = /(?:^|[^\d])0\s*\p{L}|\bzero\b|none yet|nothing right now|right now\.|yet\b(?! —)/iu;

describe("a near-first app's home on the routed face", () => {
  it("empty, says only what to add first: no job with nothing waiting, no picture of nothing, no row of none", async () => {
    const { said, heading } = await home([]);
    expect(heading).toBe("Nothing here yet.");
    expect(said).toContain("Begin with “Add a skill”, under Skills.");
    expect(said.replace("Nothing here yet.", "")).not.toMatch(ZERO);
    expect(said).not.toContain("Which designs are waiting for review?");
    expect(said).not.toContain("What is here");
  });

  it("with one, two or three records, counts only what it holds, and leads with its job once a record waits", async () => {
    const tool = { id: "t1", kind: "tool", name: "Figma" };
    const skill = { id: "s1", kind: "skill", name: "Type" };
    const design = { id: "d1", kind: "design", name: "Poster", status: "review" };
    const seen = [await home([tool]), await home([tool, skill]), await home([tool, skill, design])];
    expect(seen.map((one) => one.heading)).toEqual(["One tool.", "One skill and one tool.", "Which designs are waiting for review?"]);
    for (const one of seen) expect(one.said).not.toMatch(ZERO);
  });
});
