import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Diagnostic } from "typescript";
import { describe, expect, it } from "vitest";
import {
  GRAVIEW_PACKAGES,
  LINKED_TYPES,
  scaffoldProject,
  slugify,
  validateScaffoldOptions,
} from "../../src/scaffold/index.js";
import { agentDefaults, agentRules, SKILLS_BEGIN, SKILLS_END } from "../../src/scaffold/agents.js";
import { generateAgentsMd } from "../../src/cli/docs.js";
import { createSchema } from "../../src/index.js";

/**
 * The generator decides what a new project IS. `scripts/smoke-create.mjs`
 * proves the project it makes installs, verifies and runs; this pins the
 * shape, so that a change to it is a deliberate one.
 */

const file = (name: string, path: string) => {
  const found = scaffoldProject({ name }).files.find((f) => f.path === path);
  if (!found) throw new Error(`no ${path}`);
  return found.contents;
};

describe("what a project starts with passes its own checks", () => {
  it("bounds the label a model may fill, so graview check has nothing to say about a fresh project", () => {
    // label-unbounded: a declared provider may create one, and an unbounded name draws a paragraph.
    expect(file("Field Notes", "src/domain/schema.ts")).toContain("label: z.string().min(1).max(60),");
    expect(file("Field Notes", "src/domain/mutations.ts")).toContain("input: z.object({ label: z.string().min(1).max(60) }),");
  });

  it("hands the routed home page's Begin its store, since the pages face has no provider", () => {
    expect(file("Field Notes", "src/ui/pages.tsx")).toMatch(/<Begin\s+store=\{context\.store\}/);
  });

  it("reads the record's place on the horizon from the lifecycle, not from status words it casts to", () => {
    // A discography renamed "open"/"closed" to "released"/"demo"/"scrapped"
    // and its own record page went on saying "Still open." of a released
    // song, the cast keeping the typecheck quiet (W-099).
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).not.toMatch(/as \{[^}]*status/);
    expect(pages).not.toContain('"closed"');
    expect(pages).toContain("isCurrent(store.schema.tryDefinition(node.kind), node)");
  });

  it("says what a record is from the declaration, so a noun declared later is the word it uses (W-167)", () => {
    // Scaffolded as "vehicle" and declared `noun: "car"` a day later, the
    // seventh walk's showroom headed every car "A VEHICLE IN HARBOURLINE
    // MOTORS" — a word typed into the page when the project was made.
    const pages = scaffoldProject({ name: "Harbourline Motors", kind: "vehicle", plural: "vehicles" }).files.find((f) => f.path === "src/ui/pages.tsx")!.contents;
    expect(pages).toContain("withArticle(nounOf(store.schema.tryDefinition(node.kind), node.kind))");
    expect(pages).not.toMatch(/eyebrow\}>A vehicle/);
    expect(pages).not.toContain('"Current."');
  });

  it("submits a tie under the words its heading uses, from this end (W-100)", () => {
    expect(file("Field Notes", "src/ui/pages.tsx")).toMatch(/<DerivedForm<S>[^>]*label=\{affordance\.label\}/);
  });

  it("offers every act the derivation offers on the record, and its name to change in place (W-206)", () => {
    // The tenth walk's callouts: the scaffold's record page offered only the
    // acts that tie two records, so "Change the callout", "Close it" and
    // "Stand the team down" were on no page of the routed face, and the
    // journeys could not rename a callout there at either width.
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).not.toContain("affordance.ties === true");
    // Every act the derivation offers, less those a fact's own control already does (Roadmap f-facts-by-type).
    expect(pages).toContain("actsBeyondFacts(store, id, facts.actions");
    expect(pages).toContain('beyond.affordances.filter((affordance) => affordance.provider !== "invariant")');
    expect(pages).toContain("offered.map((affordance) =>");
    expect(pages).toMatch(/<EditableValue<S> nodeId=\{id\} field=\{titleField\} value=\{facts\.label\} said=\{facts\.label\} \/>/);
  });

  it("takes every act in its own test as somebody holding every declared role, so a policy does not turn it red (the eleventh walk)", () => {
    // The shelter followed graview-permissions and `pnpm verify` went red on
    // the scaffold's own test: "expected [] to include 'add-animal'" — the
    // derivation asked for nobody, and every apply had no author, so a store
    // under a policy refused them all with nothing saying why.
    const test = file("Field Notes", "tests/domain.test.ts");
    expect(test).toContain("roles: [...(fieldNotesApp.policy?.roles ?? [])]");
    expect(test).toContain("principal: anyone,");
    const applies = test.split("\n").filter((line) => line.includes("store.apply("));
    expect(applies.length).toBeGreaterThan(0);
    expect(applies.filter((line) => !line.trimEnd().endsWith("}, byAnyone);"))).toEqual([]);
  });

  it("names the record in its heading as the derived record page does (the eleventh walk)", () => {
    // The shelter's animal page: the name in the heading was a button called
    // "Name: Daisy #0071", where the derived page's is called "Daisy #0071"
    // (its heading already says what it is), so a person looking for the name
    // to press found "Change the animal" instead — one more press, and the
    // discography's song page, copied from it, said the same.
    const derived = readFileSync(fileURLToPath(new URL("../../../pages/src/page-record.tsx", import.meta.url)), "utf8");
    // The field the heading is, whichever field holds the name (`titleFieldOf`, Roadmap f-facts-by-type).
    const heading = /<EditableValue<S> nodeId=\{id\} field=\{titleField\} value=\{facts\.label\}([^/]*)\/>/;
    const theirs = derived.match(heading)?.[1]?.trim();
    expect(theirs).toBe("said={facts.label}");
    expect(file("Field Notes", "src/ui/pages.tsx").match(heading)?.[1]?.trim()).toBe(theirs);
  });

  it("draws each fact as the derived record page does, by the same component (the twelfth walk)", () => {
    // A festival's film page, as the scaffold wrote it, drew a trailer as its
    // file name and a screening's time as text, the date editor reached only
    // through "Change the screening"; the derived page plays one and edits the other.
    const derived = readFileSync(fileURLToPath(new URL("../../../pages/src/page-record.tsx", import.meta.url)), "utf8");
    // One sheet, each fact by its type and each relation a row of chips (Roadmap f-facts-by-type).
    const drawn = /<FactSheet<S> context=\{context\} id=\{id\} facts=\{facts\} fields=\{fields\} relations=\{relations\} inPlace=\{inPlace\}/;
    expect(derived).toMatch(drawn);
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).toMatch(drawn);
    expect(pages).not.toContain("{field.value}");
  });

  it("frames only Begin's own door, so the derived home comes back as the whole page it is", () => {
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).toContain("frame={(door) => (");
    expect(pages).not.toMatch(/<PageMain[^>]*>\s*<Begin/);
  });

  it("opens the studio door in development, so Apply writes into src/domain", () => {
    const config = file("Field Notes", "vite.config.ts");
    expect(config).toContain('import { devFiles, studioDoor } from "@graview/ship/dev";');
    expect(config).toContain("plugins: [studioDoor(), devFiles()],");
  });
});

describe("the face a project opens on (Graview HQ feature:f-one-face-by-default)", () => {
  it("is one PagesApp at /, on the one face, with no /pages split and no Scene-at-root entry", () => {
    for (const options of [{ name: "Field Notes", kind: "note" }, { name: "Field Notes", link: "../graview" }]) {
      const project = scaffoldProject(options);
      const main = project.files.find((f) => f.path === "src/main.tsx")!.contents;
      // One face, mounted once, at the root: no basename, no address that picks another face.
      expect(main.match(/<PagesApp\b/g)).toHaveLength(1);
      expect(main).not.toMatch(/basename=/);
      expect(main).not.toMatch(/(?<![\w.])\/pages\b/);
      expect(main).not.toMatch(/location\.pathname/);
      // The city is drawn with the views it is handed, and the one face is not turned off.
      expect(main).toMatch(/views: views\(\)/);
      expect(main).not.toMatch(/^\s*sceneUnderPages:\s*false/m);
      // The Scene's own face is not an entry: no Shell, no app.tsx to mount it.
      expect(main).not.toMatch(/\bShell\b|\.\/ui\/app\.js/);
      expect(project.files.map((f) => f.path)).not.toContain("src/ui/app.tsx");
      // A record's page written in your words has no link to another face.
      expect(project.files.find((f) => f.path === "src/ui/pages.tsx")!.contents).not.toMatch(/spatial-link|in the scene/i);
      // And the README says so.
      const readme = project.files.find((f) => f.path === "README.md")!.contents;
      expect(readme).not.toMatch(/(?<![\w.])\/pages\b|two faces/i);
      expect(readme).toMatch(/Page · Nearby · Map/);
    }
  });
});

describe("the seat and the studio on the one face (Graview HQ feature:f-studio-and-seat-on-the-one-face)", () => {
  it("hands the one face the starter seat and the studio, gated on the act that creates the kind", () => {
    for (const options of [{ name: "Field Notes", kind: "note" }, { name: "Field Notes", link: "../graview" }]) {
      const project = scaffoldProject(options);
      const main = project.files.find((f) => f.path === "src/main.tsx")!.contents;
      expect(main).toContain('import { seat, studio } from "./ui/seat.js";');
      // Handed in the face's context, once: no second bar, no button of its own on the page.
      expect(main).toMatch(/^\s*seat,\s*\n\s*studio,\s*\n\s*\}\}/m);
      const seat = project.files.find((f) => f.path === "src/ui/seat.tsx")!.contents;
      expect(seat).toMatch(/<AgentSeat<S>[\s\S]*testId="agent-starter"/);
      expect(seat).toContain(`gate="add-${project.kind}"`);
      expect(seat).toContain("templateIntelligence<S>()");
      // The studio over the app's own declaration, fetched after the page has drawn rather than in its first load.
      expect(seat).toMatch(/lazy\(\(\) => import\("@graview\/studio"\)/);
      expect(seat).not.toMatch(/^import[^\n]*"@graview\/studio"/m);
      expect(seat).toMatch(/<StudioPlace app=\{fieldNotesApp\} \/>/);
    }
  });
});

describe("what a project starts with", () => {
  it("is the shape the graview-new-app skill describes", () => {
    const paths = scaffoldProject({ name: "Field Notes", kind: "note" }).files.map((f) => f.path);
    expect(paths).toEqual([
      "package.json",
      "tsconfig.json",
      "tsconfig.build.json",
      "vite.config.ts",
      "index.html",
      "embed.html",
      ".gitignore",
      "README.md",
      "AGENTS.md",
      "CLAUDE.md",
      "src/domain/schema.ts",
      "src/domain/mutations.ts",
      "src/domain/invariants.ts",
      "src/domain/brand.ts",
      "src/domain/app.ts",
      "src/ui/views.tsx",
      "src/ui/pages.tsx",
      "src/ui/seat.tsx",
      "src/main.tsx",
      "src/embed.tsx",
      "tests/domain.test.ts",
      ".github/workflows/ci.yml",
    ]);
  });

  it("writes the other face's page in the kind's own words, over the derived defaults", () => {
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).toContain('register("item", "record", ItemPage');
    expect(pages).toContain("pageStyles");
    expect(pages).toContain("recordFacts(store, id");
    expect(file("Field Notes", "src/main.tsx")).toContain("registry={pages()}");
  });

  it("hands the pages face the same views the scene draws from, so a new app lands on a gallery", () => {
    const main = file("Field Notes", "src/main.tsx");
    expect(main).toContain('import { views } from "./ui/views.js";');
    expect(main).toContain("views: views(),");
    expect(main).toContain("settings: fieldNotesApp.settings ?? []");
  });

  /*
   * The page it writes claims, in its own comment, that "everything it shows
   * still comes from the same derivations, so a page you write cannot drift
   * from what the graph says". It reached for the act by NAME instead — an
   * act that is always there — and handed the form no candidates, so the
   * record was offered as the answer to its own edge and, at one record,
   * was the only answer. The claim has to be true of the file that makes it.
   */
  it("takes the act it offers from the derivation, with the candidates the derivation narrowed", () => {
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).toContain("beyond.affordances.filter(");
    expect(pages).toContain("open={affordance.open}");
    expect(pages).toContain("prefilled={affordance.args}");
    // Never the raw lookup as the thing that decides whether to offer it.
    expect(pages).not.toMatch(/const link = store\.allMutations\(\)/);
  });

  /*
   * AND THE SAME CLAIM ABOUT ITS TIES. The page said "Depends on X" from
   * `out(id, "depends-on")` and offered one form found by the mutation name
   * `link-<kind>` — so the moment a project followed `graview-node-kind`
   * and declared a second kind with an edge to it, the record page silently
   * left the new relation out and offered no way to make one. Following the
   * next skill in the set must not break the page the last one wrote.
   */
  /*
   * AND SAYS WHAT THIS SEAT MAY NOT DO. An act the policy refuses is not in
   * `affordances`; it is in `withheld`, with the policy's own sentence on
   * it. The page drew the first list and dropped the second, so declaring a
   * policy — `graview-permissions`, the next skill in the set — made whole
   * sections of this page vanish for a narrower seat with nothing said. The
   * derived record page beside it has always struck them through.
   */
  it("submits its forms as the person at the keyboard", () => {
    /*
     * The page asks "may I?" as the principal and then pressed submit as
     * nobody: under a policy every act it offered live was refused on
     * press. The same principal goes to the form.
     */
    expect(file("Field Notes", "src/ui/pages.tsx")).toMatch(/<DerivedForm<S>[^>]*principal/);
  });

  it("says what a seat may not do rather than dropping it", () => {
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).toContain("facts.actions.withheld");
    expect(pages).toContain("<s>{withheld.label}</s>");
    expect(pages).toContain("withheld.refusal.message");
  });

  it("shows the record's facts and links its ties, two of one name told apart", () => {
    // A vehicle's page on the scaffold's own record page had no price and listed
    // "…Check engine light on, …Check engine light on" as words nobody could follow.
    const pages = file("Field Notes", "src/ui/pages.tsx");
    // Drawn by the derived page's own sheet: its chips link each record and tell two of one name apart.
    expect(pages).toContain("<FactSheet<S>");
    expect(pages).toContain("relationFacts(store, id, facts)");
    expect(pages).not.toContain('.join(", ")');
  });

  it("reads its ties and its acts from the declaration, naming neither by hand", () => {
    const pages = file("Field Notes", "src/ui/pages.tsx");
    expect(pages).toContain("facts.links");
    const code = pages
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\*|\/\/)/.test(line))
      .join("\n");
    // No edge kind and no mutation of its own: "depends-on", "link-item".
    expect(code).not.toMatch(/"depends-on"/);
    expect(code).not.toMatch(/"link-item"/);
    expect(code).not.toMatch(/graph\.(out|in)\(/);
  });

  it("keeps React out of the domain, so graview check can load it", () => {
    const domain = scaffoldProject({ name: "Field Notes" }).files.filter((f) => f.path.startsWith("src/domain/"));
    expect(domain.length).toBe(5);
    for (const f of domain) {
      expect(f.contents, f.path).not.toMatch(/from "react|@graview\/(react|primitives|render|pages)/);
    }
  });

  it("reaches the router through @graview/pages and never depends on it, so the face and a page it draws share one router", () => {
    const project = scaffoldProject({ name: "Field Notes" });
    const manifest = JSON.parse(project.files.find((f) => f.path === "package.json")!.contents) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    for (const name of Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })) expect(name).not.toMatch(/^react-router/);
    for (const f of project.files) expect(f.contents, f.path).not.toMatch(/from "react-router/);
    expect(file("Field Notes", "src/ui/pages.tsx")).toMatch(/useParams,\n\} from "@graview\/pages";/);
    // Its first build says nothing about the router's "use client", installed or linked.
    for (const link of [undefined, "../framework"]) {
      const vite = scaffoldProject({ name: "Field Notes", ...(link ? { link } : {}) }).files.find((f) => f.path === "vite.config.ts")!.contents;
      expect(vite).toContain('warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes(\'"use client"\')');
    }
    // Linked, a test takes the router through vite, so it holds this project's React and not the checkout's.
    const linked = scaffoldProject({ name: "Field Notes", link: "../framework" }).files.find((f) => f.path === "vite.config.ts")!.contents;
    expect(linked).toContain('server: { deps: { inline: ["react-router"] } }');
  });

  it("depends on every package, and verifies with the project's own scripts", () => {
    const manifest = JSON.parse(file("Field Notes", "package.json")) as {
      name: string;
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
      engines: { node: string };
      pnpm?: { onlyBuiltDependencies: string[] };
    };
    expect(manifest.name).toBe("field-notes");
    for (const pkg of GRAVIEW_PACKAGES) expect(manifest.dependencies[`@graview/${pkg}`]).toBeDefined();
    expect(manifest.devDependencies["graview"]).toBeDefined();
    expect(manifest.scripts["check"]).toBe("pnpm build:domain && graview check ./dist/domain/app.js");
    expect(manifest.engines.node).toBe(">=22.22.0");
    expect(manifest.pnpm?.onlyBuiltDependencies).toEqual(["esbuild"]);
    const viaNpm = JSON.parse(scaffoldProject({ name: "X", packageManager: "npm" }).files.find((f) => f.path === "package.json")!.contents) as { pnpm?: unknown; scripts: Record<string, string> };
    expect(viaNpm.pnpm).toBeUndefined();
    expect(viaNpm.scripts["check"]).toBe("npm run build:domain && graview check ./dist/domain/app.js");
    expect(manifest.scripts["verify"]).toMatch(/typecheck.*test.*build.*check/);
  });

  it("pins the range it was asked to, so a project tracks what made it", () => {
    const manifest = JSON.parse(
      scaffoldProject({ name: "X", range: "^0.3.0" }).files.find((f) => f.path === "package.json")!.contents,
    ) as { dependencies: Record<string, string> };
    expect(manifest.dependencies["@graview/core"]).toBe("^0.3.0");
  });
});

describe("the first kind", () => {
  it("is declared with creates, connects, severs, writes, a lifecycle and a repair", () => {
    const schema = file("Field Notes", "src/domain/schema.ts");
    const mutations = file("Field Notes", "src/domain/mutations.ts");
    const invariants = file("Field Notes", "src/domain/invariants.ts");
    expect(schema).toContain('defineNode("item"');
    expect(schema).toContain('lifecycle: { field: "status", retired: ["closed"] }');
    expect(mutations).toContain('creates: ["item"]');
    expect(mutations).toContain('connects: ["depends-on"]');
    expect(mutations).toContain('severs: ["depends-on"]');
    expect(mutations).toContain('writes: ["status"]');
    expect(invariants).toContain('repairs: ["close-item"]');
  });

  it("takes the kind's name everywhere it matters", () => {
    const s = scaffoldProject({ name: "Field Notes", kind: "field-note", plural: "field-notes" });
    const all = s.files.map((f) => f.contents).join("\n");
    expect(all).toContain('defineNode("field-note"');
    expect(all).toContain('plural: "Field Notes"');
    expect(all).toContain("addFieldNote");
    expect(all).toContain('"add-field-note"');
    expect(all).not.toContain("add-item");
    expect(s.kind).toBe("field-note");
  });

  it("names the product in the brand, the app and the page title", () => {
    const s = scaffoldProject({ name: 'Nick\'s "Notes"' });
    // Every string literal the name lands in stays a string literal.
    const schema = s.files.find((f) => f.path === "src/domain/schema.ts")!.contents;
    const mutations = s.files.find((f) => f.path === "src/domain/mutations.ts")!.contents;
    expect(schema).toContain('something Nick\'s \\"Notes\\" keeps track of.');
    expect(mutations).toContain('into Nick\'s \\"Notes\\".');
    const brand = s.files.find((f) => f.path === "src/domain/brand.ts")!.contents;
    const html = s.files.find((f) => f.path === "index.html")!.contents;
    expect(brand).toContain('name: "Nick\'s \\"Notes\\""');
    expect(html).toContain("<title>Nick's \"Notes\"</title>");
    expect(s.packageName).toBe("nick-s-notes");
  });
});

describe("a new project's pages", () => {
  it("name an icon before any script runs, so Chrome does not ask for a /favicon.ico the project does not have", () => {
    const files = scaffoldProject({ name: "Field Notes" }).files;
    for (const page of files.filter((f) => f.path.endsWith(".html"))) {
      expect(page.contents, page.path).toMatch(/<link rel="icon" href="[^"]+" \/>/);
      expect(page.contents.indexOf('rel="icon"'), page.path).toBeLessThan(page.contents.indexOf("<script"));
    }
  });
});

describe("a picture on a record (the thirteenth walk)", () => {
  it("can be put on one in development: the dev server keeps files, and the face is handed them", () => {
    // graview-node-kind's first example declares imageField(); a project that followed it was told "This host doesn't take files".
    for (const link of [undefined, "../graview"]) {
      const s = scaffoldProject({ name: "Pictured", ...(link ? { link } : {}) });
      const file = (path: string) => s.files.find((f) => f.path === path)!.contents;
      expect(file("vite.config.ts")).toMatch(/plugins: \[studioDoor\(\), devFiles\(\)\]/);
      const main = file("src/main.tsx");
      expect(main).toContain('filesAt("/__graview/files"');
      expect(main).toMatch(/files: devHostFiles/);
    }
  });
});

describe("link mode", () => {
  it("writes the path in the words npm installs when npm makes the project (the twelfth walk)", () => {
    // npm refuses `link:` ("Unsupported URL Type"); `file:` to a directory it links.
    const manifest = JSON.parse(scaffoldProject({ name: "Linked", link: "../graview", packageManager: "npm" }).files.find((f) => f.path === "package.json")!.contents) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(manifest.dependencies["@graview/core"]).toBe("file:../graview/packages/core");
    expect(manifest.devDependencies["graview"]).toBe("file:../graview/packages/graview");
    expect(manifest.devDependencies["@types/react"]).toBe("file:../graview/node_modules/@types/react");
    expect(manifest.devDependencies["@types/react-dom"]).toBe("file:../graview/node_modules/@types/react-dom");
    expect(JSON.stringify(manifest)).not.toContain("link:");
  });

  /*
   * One copy of React's types, the checkout's, the way React itself is one
   * copy: csstype 3.2.4 reached npm while the checkout held 3.2.3, and every
   * linked project's own @types/react disagreed with the framework's .d.ts.
   * By package name, never by a version inside the checkout's store.
   */
  it("takes React's types from the checkout by path, not from npm", () => {
    const manifest = JSON.parse(scaffoldProject({ name: "Linked", link: "../graview" }).files.find((f) => f.path === "package.json")!.contents) as {
      devDependencies: Record<string, string>;
    };
    for (const pkg of LINKED_TYPES) expect(manifest.devDependencies[pkg]).toBe(`link:../graview/node_modules/${pkg}`);
    expect(JSON.stringify(manifest)).not.toContain(".pnpm");
    const installed = JSON.parse(scaffoldProject({ name: "Plain" }).files.find((f) => f.path === "package.json")!.contents) as {
      devDependencies: Record<string, string>;
    };
    expect(installed.devDependencies["@types/react"]).toBe("^19.2.0");
    expect(installed.devDependencies["@types/react-dom"]).toBe("^19.2.0");
  });

  it("consumes the framework by path, aliases its sources, and pins nothing", () => {
    const s = scaffoldProject({ name: "Linked", link: "../graview" });
    const manifest = JSON.parse(s.files.find((f) => f.path === "package.json")!.contents) as {
      dependencies: Record<string, string>;
    };
    expect(manifest.dependencies["@graview/core"]).toBe("link:../graview/packages/core");
    const vite = s.files.find((f) => f.path === "vite.config.ts")!.contents;
    expect(vite).toContain("dedupe");
    expect(vite).toContain("alias: sourceAliases(framework)");
    expect(vite).toContain("searchForWorkspaceRoot");
    /*
     * And no `paths` into anyone's package manager. The project's schemas
     * are built with the `z` that "@graview/core" re-exports — one copy for
     * types and runtime, with nothing to keep in step — where this used to
     * name an exact zod version inside the framework's own pnpm store.
     */
    const tsconfig = JSON.parse(s.files.find((f) => f.path === "tsconfig.json")!.contents) as {
      compilerOptions: { paths?: Record<string, string[]> };
    };
    expect(tsconfig.compilerOptions.paths).toBeUndefined();
    expect(s.files.find((f) => f.path === "package.json")!.contents).not.toContain("zod");
    expect(s.linked).toBe(true);
  });

  it("does none of that for a published project", () => {
    const s = scaffoldProject({ name: "Plain" });
    const vite = s.files.find((f) => f.path === "vite.config.ts")!.contents;
    expect(vite).not.toContain("alias");
    const tsconfig = JSON.parse(s.files.find((f) => f.path === "tsconfig.json")!.contents) as {
      compilerOptions: { paths?: unknown };
    };
    expect(tsconfig.compilerOptions.paths).toBeUndefined();
    expect(s.linked).toBe(false);
  });
});

describe("what it refuses", () => {
  it("says why before writing anything", () => {
    expect(validateScaffoldOptions({ name: "" })).toEqual([
      "a name is required — the product's name, as a person would say it",
    ]);
    expect(validateScaffoldOptions({ name: "X", kind: "Note" })[0]).toMatch(/must be a slug/);
    expect(validateScaffoldOptions({ name: "X", kind: "node" })[0]).toMatch(/the framework uses for itself/);
    expect(validateScaffoldOptions({ name: "X", accent: "green" })[0]).toMatch(/hex color/);
    expect(validateScaffoldOptions({ name: "X", plural: "Bad Plural" })[0]).toMatch(/plural .* must be a slug/);
    expect(validateScaffoldOptions({ name: "X", port: 70000 })[0]).toMatch(/not a port/);
    expect(validateScaffoldOptions({ name: "Field Notes", kind: "note" })).toEqual([]);
    expect(() => scaffoldProject({ name: "X", kind: "Bad Kind" })).toThrow(/slug/);
  });

  it("slugs a name the way npm would want it", () => {
    expect(slugify("  Field Notes! ")).toBe("field-notes");
    expect(slugify("Équipe 2")).toBe("quipe-2");
  });
});

describe("the CI it writes", () => {
  it("in link mode, checks the framework out beside the app and builds it first", () => {
    const ci = scaffoldProject({ name: "X", link: "../graview", frameworkRepo: "en-dash-consulting/graview" }).files.find((f) => f.path === ".github/workflows/ci.yml")!.contents;
    expect(ci).toContain("repository: en-dash-consulting/graview");
    expect(ci).toContain("path: graview");
    expect(ci).toContain("path: app");
    expect(ci).toContain("pnpm install --frozen-lockfile && pnpm build");
    expect(ci).toContain("FRAMEWORK_TOKEN");
    const unknown = scaffoldProject({ name: "X", link: "../fw" }).files.find((f) => f.path === ".github/workflows/ci.yml")!.contents;
    expect(unknown).toContain("OWNER/graview");
  });

  it("runs the project's own verify with the package manager it was made with", () => {
    const pnpm = scaffoldProject({ name: "X", packageManager: "pnpm" }).files.find((f) => f.path === ".github/workflows/ci.yml")!.contents;
    expect(pnpm).toContain("pnpm/action-setup");
    expect(pnpm).toContain("pnpm verify");
    const npm = scaffoldProject({ name: "X", packageManager: "npm" }).files.find((f) => f.path === ".github/workflows/ci.yml")!.contents;
    expect(npm).not.toContain("pnpm");
    expect(npm).toContain("npm run verify");
  });
});

/**
 * "Add a item" is a sentence the scaffolder wrote, and a stranger reads it
 * on the very first screen. The article is derived from the kind's own word
 * now, so the generated prose is checked as prose — every "a" in it, against
 * the word that follows.
 */
/*
 * The pages skill's last section tells a project to mount itself into
 * somebody else's page with `@graview/embed`. A project scaffolded without
 * that dependency — and without the dev alias the other packages get — could
 * not follow it.
 */
/*
 * THE GENERATED SOURCE PARSES.
 *
 * A template is a string, and a string can be malformed in ways nothing
 * here noticed: `label: ${name}` where `label: "${name}"` was meant shipped
 * a project whose own typecheck died on "',' expected". `smoke:create`
 * catches it — after packing tarballs, installing and building, minutes
 * later. TypeScript's own parser catches it in milliseconds.
 */
describe("every generated file is syntactically whole", () => {
  it("parses every .ts and .tsx the scaffolder writes", async () => {
    const ts = await import("typescript");
    for (const kind of ["note", "item", "work-order"]) {
      for (const file of scaffoldProject({ name: "Field Notes", kind }).files) {
        if (!/\.tsx?$/.test(file.path)) continue;
        const parsed = ts.createSourceFile(
          file.path,
          file.contents,
          ts.ScriptTarget.ES2022,
          true,
          file.path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        );
        const problems = (parsed as unknown as { parseDiagnostics: readonly Diagnostic[] })
          .parseDiagnostics;
        expect(
          problems.map((one) => ts.flattenDiagnosticMessageText(one.messageText, " ")),
          `${kind}: ${file.path}`,
        ).toEqual([]);
      }
    }
  });

  it("writes JSON files that are JSON", () => {
    for (const file of scaffoldProject({ name: "Field Notes", kind: "note" }).files) {
      if (!file.path.endsWith(".json")) continue;
      expect(() => JSON.parse(file.contents), file.path).not.toThrow();
    }
  });
});

describe("a project can do what its own skills tell it to", () => {
  it("depends on every package the skills reach for, including the embed", () => {
    const manifest = JSON.parse(file("Walk", "package.json")) as {
      dependencies: Record<string, string>;
    };
    for (const pkg of GRAVIEW_PACKAGES) {
      expect(Object.keys(manifest.dependencies), pkg).toContain(`@graview/${pkg}`);
    }
    expect(GRAVIEW_PACKAGES).toContain("embed");
  });

  /*
   * The linked dev server used to carry a hand list of aliases, one per
   * export, pinned here to the exports of the day — so a project created
   * today broke on the next subpath the framework added, the way seven
   * product apps did. It asks `sourceAliases` from `@graview/ship/dev` for
   * them now, which reads every package's `exports` in the checkout when
   * the server starts (ship's every-export test holds that it covers each
   * one, and `smoke:create` resolves each through a linked project's own
   * Vite). The scaffold only writes the call; core imports nothing of ship.
   */
  it("takes its aliases from the framework checkout's own exports, not from a list", () => {
    const vite = scaffoldProject({ name: "Walk", link: "../framework" }).files.find(
      (one) => one.path === "vite.config.ts",
    )!.contents;
    expect(vite).toMatch(/^import \{ devFiles, sourceAliases, studioDoor \} from "@graview\/ship\/dev";$/m);
    expect(vite).toContain('const framework = fileURLToPath(new URL("../framework", import.meta.url));');
    expect(vite).toContain("alias: sourceAliases(framework),");
    // The same checkout is the one the dev server may serve from.
    expect(vite).toContain("allow: [searchForWorkspaceRoot(process.cwd()), framework]");
    // And no export is named by hand, so none can be missing.
    expect(vite).not.toMatch(/"@graview\/[a-z-]+(\/[^"]*)?":/);
    // What the linked config kept: one React, the studio's door and the record files.
    expect(vite).toContain('dedupe: ["react", "react-dom"]');
    expect(vite).toContain("plugins: [studioDoor(), devFiles()]");
  });

  it("points a workspace's app at the checkout one directory further up", () => {
    const vite = scaffoldProject({ name: "Walk", link: "../framework", workspace: true }).files.find(
      (one) => one.path === "app/vite.config.ts",
    )!.contents;
    expect(vite).toContain('new URL("../../framework", import.meta.url)');
  });
});

describe("the article agrees with the kind", () => {
  const prose = (kind: string): string =>
    scaffoldProject({ name: "Walk", kind })
      .files.filter((f) => /^(src|README)/.test(f.path))
      .map((f) => f.contents)
      .join("\n");

  it("says an item, not a item", () => {
    const written = prose("item");
    expect(written).toContain('title: "Add an item"');
    expect(written).toContain('description: "An item: something Walk keeps track of.');
    expect(written).not.toMatch(/\ba item\b/);
  });

  it("keeps a before a consonant, and spells a hyphenated kind", () => {
    expect(prose("note")).toContain('title: "Add a note"');
    expect(prose("work-order")).toContain('title: "Add a work order"');
  });

  it("writes no 'a' before a vowel anywhere in a generated project", () => {
    for (const kind of ["item", "asset", "order", "issue", "epic", "invoice"]) {
      const offending = prose(kind).match(/\ba (?=[aeiou])[a-z]+/g) ?? [];
      expect(offending, `kind "${kind}"`).toEqual([]);
    }
  });
});

/**
 * THE LAYOUT EVERY REAL PRODUCT ENDS UP WITH.
 *
 * `graview create` wrote a single standalone package, and no first-party
 * product is one: a real product accretes sibling things — `scripts/` for
 * the harnesses, `docs/`, a PRD, a second surface. The harnesses are the
 * tell. The framework documents survey, audit-ui and a11y as the things a
 * serious product should steal, and then scaffolded a layout with nowhere
 * to put them, so two products independently hand-wrote a workspace root
 * around the scaffold.
 */
describe("a workspace, which is what a product actually is", () => {
  const ws = scaffoldProject({ name: "Field Notes", kind: "note", workspace: true });
  const at = (path: string) => ws.files.find((file) => file.path === path);

  it("puts the app under app/ and the product's own things at the root", () => {
    expect(at("app/src/domain/schema.ts")).toBeDefined();
    expect(at("app/package.json")).toBeDefined();
    expect(at("package.json")).toBeDefined();
    expect(at("pnpm-workspace.yaml")?.contents).toContain("- app");
    expect(at("tsconfig.base.json")).toBeDefined();
    expect(at("vitest.config.ts")).toBeDefined();
    /* Read first, verified whole, ignored once: all three are the product's. */
    expect(at("README.md")).toBeDefined();
    expect(at(".gitignore")).toBeDefined();
    expect(at(".github/workflows/ci.yml")).toBeDefined();
    expect(at("app/README.md")).toBeUndefined();
    expect(at("AGENTS.md")?.contents).toContain("app/docs/agents.md");
    expect(at("CLAUDE.md")?.contents).toBe("@AGENTS.md\n");
    expect(at("app/AGENTS.md")).toBeUndefined();
  });

  /*
   * THE SEED IS SOURCE, the served store is not. `data/` alone also matched
   * `src/data/`, and no project ever committed the graph it opens on.
   */
  it("ignores the served store and keeps the seed, in either layout", () => {
    const dir = mkdtempSync(join(tmpdir(), "graview-ignore-"));
    try {
      execFileSync("git", ["init", "-q"], { cwd: dir });
      writeFileSync(join(dir, ".gitignore"), at(".gitignore")!.contents);
      const ignored = (path: string) => {
        try {
          execFileSync("git", ["check-ignore", "-q", path], { cwd: dir });
          return true;
        } catch {
          return false;
        }
      };
      expect(ignored("data/store.json")).toBe(true);
      expect(ignored("app/data/store.json")).toBe(true);
      expect(ignored("src/data/seed.json")).toBe(false);
      expect(ignored("app/src/data/seed.json")).toBe(false);
      /* What an agent reads about the app is committed, and verify keeps it current. */
      expect(ignored("docs/agents.md")).toBe(false);
      expect(ignored("app/docs/llms.txt")).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("gives the harnesses somewhere to live, saying what each would measure", () => {
    for (const name of ["survey", "audit-ui", "a11y"]) {
      const stub = at(`scripts/${name}.mjs`);
      expect(stub, name).toBeDefined();
      /* A green verdict from a script that measured nothing is a claim, so
         a stub says it has not been written and exits non-zero. */
      expect(stub!.contents).toContain("has not been written yet");
      expect(stub!.contents).toContain("process.exit(1)");
      expect(stub!.contents).toContain(`scripts/${name}.mjs in the`);
    }
    const root = JSON.parse(at("package.json")!.contents) as { scripts: Record<string, string> };
    expect(root.scripts["audit-ui"]).toBe("node scripts/audit-ui.mjs");
    /* And they are NOT in verify: a stub must not fail the build. */
    expect(root.scripts["verify"]).not.toContain("audit-ui");
  });

  it("delegates the app's own scripts and keeps pnpm's field where it works", () => {
    const root = JSON.parse(at("package.json")!.contents) as {
      scripts: Record<string, string>;
      pnpm?: { onlyBuiltDependencies?: readonly string[] };
    };
    expect(root.scripts["dev"]).toContain("--filter field-notes");
    expect(root.pnpm?.onlyBuiltDependencies).toEqual(["esbuild"]);
    /* pnpm warns when the field is in a workspace member, so it is not. */
    const app = JSON.parse(at("app/package.json")!.contents) as { pnpm?: unknown };
    expect(app.pnpm).toBeUndefined();
    expect(JSON.parse(at("app/tsconfig.json")!.contents).extends).toBe("../tsconfig.base.json");
  });

  it("lengthens the link by one directory, because the app is one deeper", () => {
    const linked = scaffoldProject({ name: "Field Notes", kind: "note", workspace: true, link: "../graview" });
    const app = JSON.parse(linked.files.find((f) => f.path === "app/package.json")!.contents) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(app.dependencies["@graview/core"]).toBe("link:../../graview/packages/core");
    expect(app.devDependencies["@types/react"]).toBe("link:../../graview/node_modules/@types/react");
  });

  it("is not what you get unless you ask", () => {
    const flat = scaffoldProject({ name: "Field Notes", kind: "note" });
    expect(flat.files.some((file) => file.path.startsWith("app/"))).toBe(false);
  });
});

/**
 * A scaffold's first build used to print a performance warning about the
 * framework, on the first command anybody runs.
 */
describe("what a first build says", () => {
  it("splits the framework from the app along the framework's own tier boundary", () => {
    for (const options of [{ name: "Field Notes" }, { name: "Field Notes", link: "../graview" }]) {
      const config = scaffoldProject(options).files.find((f) => f.path === "vite.config.ts")!.contents;
      expect(config).toContain("manualChunks");
      /* The headless half is the tiers with no React in them. */
      expect(config).toContain('["core", "layout", "tools", "ship"].includes(name)');
      expect(config).toContain('["react", "primitives", "pages", "render", "embed", "studio"].includes(name)');
      /* React keeps its own, because it changes on nobody's schedule but its own. */
      expect(config).toContain('return "vendor"');
    }
  });

  it("keeps vite's lazy-import helper out of both halves, so they never import each other and the built page loads", () => {
    for (const options of [{ name: "Field Notes" }, { name: "Field Notes", workspace: true }]) {
      const config = scaffoldProject(options).files.find((f) => f.path.endsWith("vite.config.ts"))!.contents;
      const helper = config.indexOf('if (id.includes("vite/preload-helper")) return "vendor";');
      expect(helper).toBeGreaterThan(-1);
      expect(helper).toBeLessThan(config.indexOf('return "graview";'));
    }
  });
});

/*
 * AN AGENT OPENING THE REPOSITORY COLD found README.md and nothing else at
 * the root: fifteen skills installed and a generated contract in docs/, and
 * the loop to be discovered. The root now says it, and CLAUDE.md imports it.
 */
describe("what an agent reads first", () => {
  const project = scaffoldProject({ name: "Field Notes", kind: "note" });
  const notes = project.files.find((file) => file.path === "AGENTS.md")!.contents;

  it("is AGENTS.md at the root, with the loop, the four rules and a place for the skills", () => {
    expect(notes).toContain("# Field Notes");
    expect(notes).toContain("pnpm check");
    expect(notes).toContain("pnpm verify");
    expect(notes).toContain("1. **The graph is the interface.**");
    expect(notes).toContain("2. **Only these mutations exist:**");
    expect(notes).toContain("3. **Preview before you apply.**");
    expect(notes).toContain("4. **What the face shows is in the graph.**");
    expect(notes).toContain(SKILLS_BEGIN);
    expect(notes).toContain(SKILLS_END);
  });

  it("says the rules in the same words docs/agents.md does, because one function says both", () => {
    const generated = generateAgentsMd({ name: "Field Notes", schema: createSchema([]), mutations: [] } as never);
    for (const line of agentRules("").slice(2)) {
      if (line.includes("Only these")) continue;
      expect(notes).toContain(line);
      expect(generated).toContain(line);
    }
  });

  it("says content a face shows is records — a kind or a field, seeded, never a JSON file a view imports — and that graview check names a reader of one", () => {
    const generated = generateAgentsMd({ name: "Field Notes", schema: createSchema([]), mutations: [] } as never);
    for (const text of [notes, generated]) {
      expect(text).toMatch(/declare a kind or a field for it and seed it/);
      expect(text).toMatch(/never a JSON file a view imports/);
      expect(text).toContain("face-reads-content-beside-the-graph");
    }
  });

  it("makes a declaration change that loses nothing the default, without asking, in a repository git keeps — in both files", () => {
    const generated = generateAgentsMd({ name: "Field Notes", schema: createSchema([]), mutations: [] } as never);
    for (const line of agentDefaults()) {
      expect(notes).toContain(line);
      expect(generated).toContain(line);
    }
    const said = agentDefaults().join("\n");
    expect(said).toMatch(/loses nothing/);
    expect(said).toMatch(/without asking/);
    expect(said).toMatch(/Ask first only when/);
  });

  it("is imported by a one-line CLAUDE.md", () => {
    expect(project.files.find((file) => file.path === "CLAUDE.md")?.contents).toBe("@AGENTS.md\n");
  });

  it("has verify write docs/agents.md and docs/llms.txt, which are not ignored", () => {
    const manifest = JSON.parse(project.files.find((file) => file.path === "package.json")!.contents) as {
      scripts: Record<string, string>;
    };
    expect(manifest.scripts["verify"]).toMatch(/graview docs \.\/dist\/domain\/app\.js --out docs$/);
    const ignore = project.files.find((file) => file.path === ".gitignore")!.contents;
    expect(ignore).not.toContain("docs/");
  });
});
