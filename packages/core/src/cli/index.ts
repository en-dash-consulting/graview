#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
// The command line serves seats of an app that publishes as a server does (Roadmap f-publishing-lifecycle).
import "../publishing.js";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { GraviewApp } from "../app.js";
import type { AnySchema } from "../schema/schema.js";
import { checkApp, formatFindings } from "./check.js";
import { readDocument } from "../document/read.js";
import { compileDocument } from "../document/compile-checked.js";
import { sayFindings, warning } from "../document/findings.js";
import { isGraviewTemplate } from "../document/graview-template.js";
import { templateFindings } from "../document/instantiate-template.js";
import { create, CREATE_USAGE } from "./create.js";
import { ADD_ON_USAGE, addOnCommand } from "./add-on.js";
import { doctor, DOCTOR_USAGE } from "./doctor.js";
import { MIGRATE_USAGE, migrateCommand, migrationFindings } from "./migrate.js";
import { migrateDocument } from "../migrate/registry.js";
import { auditFace, projectRootOf, withFaceFindings } from "./check/face.js";
export { auditFace, FACE_READS_CONTENT, projectRootOf, withFaceFindings } from "./check/face.js";
export { diagnose, doctor, DOCTOR_USAGE } from "./doctor.js";
export type { DoctorFinding, DoctorLevel } from "./doctor.js";
export { applyPlan, isDue, lineDiff, MIGRATE_USAGE, migrateCommand, planProject, sayPlan } from "./migrate.js";
export type { ByHand, ProjectPlan, Rewrite } from "./migrate.js";
import { describeApp } from "./describe.js";
import { limitsUsage } from "../limits.js";
import { describePlace } from "../document/describe-place.js";
import { Store } from "../store.js";
import { readSnapshot } from "../snapshot.js";
import { seedLinks, uncitedValues, type UncitedValue } from "../cited.js";
import { uncitedFinding } from "../document/uncited-findings.js";
import { generateAgentsMd, generateLlmsTxt } from "./docs.js";
import { DOCUMENT_USAGE, documentCommand } from "./document.js";
import { figureBrief, figureFaults, FIGURE_NAMES, FIGURES } from "../schema/figures.js";
import { scaffoldLens, validateLensOptions, type LensScaffoldOptions } from "../scaffold/lens.js";
import { documentTypes } from "./types.js";
import { isSystemDeclaration, type SystemDeclaration } from "../host/mark.js";
import { personalLinks, type AppPlaces } from "../personal-links.js";

export const USAGE = `graview — start a product, check its declaration, write its agent docs

${CREATE_USAGE}

  graview check <entry> [--views <module>] [--face <dir>] [--seed <snapshot.json>] [--json]
      Loads <entry> (a module whose default export, or \`app\` export, is a
      GraviewApp) and reports schema problems. Exits 1 on any error. Reads
      the face too — the project's src/ (the nearest package.json up from
      <entry>), or the directory --face names — and warns of a module that
      imports, loads or fetches a JSON file of the project's for content
      (face-reads-content-beside-the-graph): what it shows from there is on
      no record. The declaration, a seed and a template are read where they are.
      With --seed, warns of each record there holding a value in a cited
      field (cites) with nothing in the field or relation that cites it.

  --document <file>
      Any command that takes an <entry> takes a declaration document instead
      (a .json file in the Graview document format): compiled, never run as
      code, and checked with the JSON path of every finding. With
      --previous <file>, check holds every renamedFrom to the version before.
      A template (a graview-template .json) is read as the document inside it.
      With --system <module>, a document that keeps kinds in its host is
      checked under the host's mark the module exports as \`system\`
      (systemDeclaration, @graview/core/host): the mark your server hands
      its store. Without it, every "host" is refused.

${DOCTOR_USAGE}
${MIGRATE_USAGE}
${ADD_ON_USAGE}
${DOCUMENT_USAGE}
  graview docs <entry> [--out <dir>] [--views <module>]
      Writes llms.txt and agents.md next to the entry, or into <dir>.

  graview describe <entry> [--as <role>] [--views <module>] [--place <slug|id>]
      Reads the app out: what a blank installation meets and in what order,
      what is drawn and what falls back, the hues, what a seat may do, how a
      model is reached, what is judged. The rung between check and a browser
      — "run it and look" for something that cannot see.
      --seed <snapshot.json> also says what that seed holds against the
      app's limits: records, bytes, the log, one change.
      --place <slug|id> [--seed <snapshot.json>] [--width <px>] [--id <who>] says what one
      place shows that seat instead: headings, figures, lists and problems.

  graview types <document.json> [--out <file.d.ts>]
      Writes the document's kinds, fields and relations as TypeScript: each
      kind's record with its fields' own types (an enum's options as a
      union), and the Types that typedReader (@graview/core/typed) reads a
      store through — so a renamed field or relation fails tsc in the
      product that reads it. To stdout, or to --out.

  graview lens <name> --roles a,b,c [--binds fields|entities] [--dir <dir>]
      Writes a lens that compiles: the role check that fails loudly, the
      createXLens factory, three fidelities, pick targets — and beside it a
      REUSE TEST in a domain the app is not about, red until you make the
      claim true. If you cannot make it pass, you wrote a view, and a view
      is a legitimate thing to have written.

  graview figure <entry> --kind <kind> [--name <shipped>]
                         [--from "<what the thing is>"] [--judge <file|->]
      Prints the figure line to paste into defineNode. With --name it is one
      of the shipped drawings; with neither, it suggests the nearest one by
      name and says so. --from prints the brief to hand a model — the rules,
      the angle and a shipped figure as the style — and --judge reads the
      answer back, holds it to the rules graview check holds a figure to, and
      prints the line. Nine shipped figures is a vocabulary to start from,
      not a vocabulary to finish in.
`;

/**
 * THE ENTRY A COMMAND IS ABOUT: `--document <file>` when given, otherwise
 * the module named where the command expects it. A document is JSON a host
 * can accept from a stranger and run without running their code (FR-01).
 */
export function entryArg(argv: readonly string[], at: number): string | undefined {
  const document = flag(argv, "--document");
  if (document) return document;
  const positional = argv[at];
  return positional && !positional.startsWith("--") ? positional : undefined;
}

/** Whether an entry is a declaration document rather than a module. */
export const isDocument = (entry: string): boolean => entry.endsWith(".json");

/** A declaration document compiled, with the findings it came with — or every finding that refused it. */
export function loadDocument(entry: string, previous?: string, system?: SystemDeclaration): ReturnType<typeof compileDocument> {
  // A check runs for the app the mark was made for: the server compiles that app, and only that one, under it.
  const marked = system ? { system, app: system.app } : {};
  const read = previous ? readDocument(documentIn(previous), marked) : undefined;
  // A version before that cannot be read (one the host's mark does not cover) is said, never skipped in silence.
  if (read && !read.document) return { ok: false, findings: read.findings.map((f) => ({ ...f, path: `previous${f.path ? `.${f.path}` : ""}` })) };
  return compileDocument(documentIn(entry), { ...(read?.document ? { previous: read.document } : {}), ...marked });
}

/**
 * THE HOST'S MARK A CHECK IS RUN UNDER (Graview HQ feature:f-host-backed-kinds):
 * `--system <module>` names the module of the person's own server that makes
 * it, which exports it as `system`. The check runs the code the server runs,
 * and the mark is only ever a value that code made: a module that exports
 * anything else is refused, never read as one.
 */
async function systemFlag(argv: readonly string[]): Promise<{ readonly system?: SystemDeclaration } | { readonly refused: string }> {
  const entry = flag(argv, "--system");
  if (entry === undefined) return {};
  if (entry === "") return { refused: "--system names the module that exports the host's mark as `system`" };
  const module = (await import(pathToFileURL(resolve(process.cwd(), entry)).href)) as Record<string, unknown>;
  const system = module["system"];
  if (!isSystemDeclaration(system)) return { refused: `${entry} exports no mark as \`system\`: make it with systemDeclaration() from the same @graview/core this command runs` };
  return { system };
}

/**
 * The declaration a .json file holds: the file itself, or — when it is a
 * template (FR-08) — the document inside it, so `graview describe` and
 * `graview check` read a template made anywhere as the app it makes.
 */
export function documentIn(file: string): unknown {
  const text = readFileSync(resolve(process.cwd(), file), "utf8");
  try {
    const parsed = JSON.parse(text) as unknown;
    return isGraviewTemplate(parsed) ? (parsed as { document?: unknown }).document : text;
  } catch {
    return text;
  }
}

/** The template a .json file is, parsed; undefined for a bare document or a file that is not JSON. */
function templateIn(file: string): unknown {
  try {
    const parsed = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8")) as unknown;
    return isGraviewTemplate(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function loadApp(entry: string): Promise<GraviewApp> {
  if (isDocument(entry)) {
    const compiled = loadDocument(entry);
    if (!compiled.ok) throw new Error(`${entry} is not a declaration that compiles:\n${sayFindings(compiled.findings)}`);
    return compiled.app as GraviewApp;
  }
  const path = resolve(process.cwd(), entry);
  const module = (await import(pathToFileURL(path).href)) as Record<string, unknown>;
  const app = (module["default"] ?? module["app"]) as GraviewApp | undefined;
  if (!app || typeof app !== "object" || !("schema" in app)) {
    throw new Error(
      `${entry} does not export a GraviewApp. Export it as default, or as \`app\`.`,
    );
  }
  return app;
}

/**
 * The shipped figure whose NAME is closest to a kind's — never a guess
 * about what a thing is. A cleat is not a box, and the framework has never
 * met this domain.
 */
function nearest(kind: string): string {
  const said = kind.toLowerCase();
  if (FIGURES[said]) return said;
  return FIGURE_NAMES.find((name) => said.includes(name) || name.includes(said)) ?? "note";
}

/**
 * THE PICTURES, FROM WHERE THEY LIVE (F-042).
 *
 * A view registry is React, and the declaration is the domain tier, which
 * must not import React — so no app can pass `defineApp({ views })`, and
 * everything outside a browser went quiet about what is drawn. The
 * pictures are still a module: `--views ./dist/ui/views.js` names it, and
 * this reads the registry — `places()`, `kindsWithViews()`, `all()` —
 * without rendering anything. The module exports `views` (a registry, or
 * a function that builds one), or the registry as its default export.
 */
export function withViews<S extends AnySchema>(app: GraviewApp<S>, module: Record<string, unknown>, name: string): GraviewApp<S> {
  const candidate = module["views"] ?? module["default"] ?? module["registry"];
  const registry = typeof candidate === "function" ? (candidate as () => unknown)() : candidate;
  const looksLikeOne =
    typeof registry === "object" &&
    registry !== null &&
    typeof (registry as { kindsWithViews?: unknown }).kindsWithViews === "function" &&
    typeof (registry as { places?: unknown }).places === "function";
  if (!looksLikeOne) {
    throw new Error(
      `${name} does not export a view registry. Export \`views\` — the registry, or a function that builds it — or the registry as default.`,
    );
  }
  return { ...app, views: registry as GraviewApp<S>["views"] };
}

async function loadViews(app: GraviewApp, entry: string | undefined): Promise<GraviewApp> {
  if (!entry) return app;
  const path = resolve(process.cwd(), entry);
  const module = (await import(pathToFileURL(path).href)) as Record<string, unknown>;
  return withViews(app, module, entry);
}

function flag(argv: readonly string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  return argv[index + 1] ?? "";
}

type SeedRead = { readonly file: string; readonly snapshot: ReturnType<typeof readSnapshot>["snapshot"] } | { readonly file?: undefined } | { readonly refused: string };

/** The seed `--seed <snapshot.json>` names, read; nothing when none is named; or why it cannot be read, in words. */
function readSeedFlag(argv: readonly string[]): SeedRead {
  const file = flag(argv, "--seed");
  if (file === undefined) return {};
  if (file === "" || file.startsWith("--")) return { refused: "--seed names a snapshot file to read, like --seed seed.json" };
  try {
    return { file, snapshot: readSnapshot(readFileSync(resolve(process.cwd(), file), "utf8")).snapshot };
  } catch (error) {
    const code = (error as { code?: string }).code;
    return { refused: `the seed ${file} could not be read: ${code === "ENOENT" ? "there is no such file" : error instanceof Error ? error.message.split("\n")[0] : String(error)}` };
  }
}

/** The values a seed's records hold in a cited field with nothing cited (Roadmap f-field-cites-marker), each at its place in the seed. */
function seedUncited(schema: AnySchema, seed: SeedRead): { readonly one: UncitedValue; readonly at: string }[] {
  if (!("snapshot" in seed)) return [];
  const { nodes, edges } = seed.snapshot;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  return uncitedValues(schema, nodes as never, seedLinks(nodes, edges)).map((one) => ({ one, at: `${seed.file}: nodes.${index.get(one.record)}.${one.field}` }));
}

/** What the tool hands core's command line beside its words (`graview`, which reads what no core module may). */
export interface CoreWith {
  /**
   * Where apps live, for the declaration at `entry`, as the local hub's
   * registry says (Graview HQ feature:f-any-record-reference): `graview
   * check` then refuses a shared app's relation to a personal one
   * (`linked-personal`). Unsaid, or undefined, nothing is judged of it.
   */
  readonly places?: (entry: string) => AppPlaces | undefined;
}

export async function main(argv: string[], given: CoreWith = {}): Promise<number> {
  const command = argv[0];
  const entry = entryArg(argv, 1);
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(USAGE);
    return 0;
  }
  if (command === "create") return create(argv.slice(1));
  if (command === "doctor") return doctor(argv.slice(1));
  if (command === "migrate") return migrateCommand(argv.slice(1));
  if (command === "add-on") return addOnCommand(argv.slice(1));
  if (command === "lens") {
    /*
     * A LENS, STARTED. The rules in `graview-lens` are the kind that are
     * easy to agree with and easy to forget at line 300, so they arrive in
     * the file already — and the reuse test arrives RED, which is the only
     * way an instruction nothing can enforce ever gets followed.
     */
    const name = argv[1];
    if (!name || name.startsWith("--")) {
      process.stderr.write(`graview lens: a name is required\n\n${USAGE}`);
      return 2;
    }
    const roles = (flag(argv, "--roles") ?? "").split(",").map((role) => role.trim()).filter(Boolean);
    const bindsFlag = flag(argv, "--binds");
    const dir = flag(argv, "--dir");
    const options: LensScaffoldOptions = {
      name,
      roles,
      ...(bindsFlag === "entities" || bindsFlag === "fields" ? { binds: bindsFlag as "entities" | "fields" } : {}),
      ...(dir ? { dir } : {}),
    };
    const problems = validateLensOptions(options);
    if (problems.length > 0) {
      process.stderr.write(`graview lens: ${problems.join("\ngraview lens: ")}\n`);
      return 2;
    }
    const files = scaffoldLens(options);
    for (const file of files) {
      const path = resolve(process.cwd(), file.path);
      if (existsSync(path)) {
        process.stderr.write(`graview lens: ${file.path} already exists — nothing was written.\n`);
        return 1;
      }
    }
    for (const file of files) {
      const path = resolve(process.cwd(), file.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, file.contents, "utf8");
    }
    process.stdout.write(
      `${files.map((file) => `  ${file.path}\n`).join("")}` +
        `\nThe reuse test is RED on purpose: bind the roles to a domain this app is not\n` +
        `about and make it pass, or say plainly that you wrote a view.\n`,
    );
    return 0;
  }
  if (!entry) {
    process.stderr.write(`graview ${command}: an entry module is required\n\n${USAGE}`);
    return 2;
  }

  switch (command) {
    case "types": {
      if (!isDocument(entry)) {
        process.stderr.write(`graview types: ${entry} is not a declaration document — it reads a .json file in the Graview document format\n`);
        return 2;
      }
      const { document, findings } = readDocument(documentIn(entry));
      const errors = findings.filter((finding) => finding.severity === "error");
      if (!document || errors.length > 0) {
        process.stderr.write(`graview types: ${entry} is not a document that compiles, so it has no types to write:\n${sayFindings(errors.length > 0 ? errors : findings)}\n`);
        return 1;
      }
      const text = documentTypes(document, relative(process.cwd(), resolve(process.cwd(), entry)));
      const out = flag(argv, "--out");
      if (!out) {
        process.stdout.write(text);
        return 0;
      }
      const path = resolve(process.cwd(), out);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text, "utf8");
      const kinds = Object.keys(document.kinds).length;
      const relations = Object.values(document.kinds).reduce((sum, kind) => sum + Object.keys(kind.edges ?? {}).length, 0);
      process.stdout.write(`graview types: wrote ${out} — ${kinds} ${kinds === 1 ? "kind" : "kinds"} and ${relations} ${relations === 1 ? "relation" : "relations"}\n`);
      return 0;
    }
    case "check": {
      // The seed a check reads beside the declaration, read before anything is checked: a name it cannot read is said, not thrown.
      const seed = readSeedFlag(argv);
      if ("refused" in seed) {
        process.stderr.write(`graview check: ${seed.refused}\n`);
        return 2;
      }
      /*
       * A DOCUMENT IS CHECKED AS A DOCUMENT: its own findings — a rule that
       * sweeps every record for every record, a field a template names and
       * the kind lacks — beside the framework's, each with the JSON path a
       * person or an agent fixes it at.
       */
      if (isDocument(entry)) {
        const marked = await systemFlag(argv);
        if ("refused" in marked) {
          process.stderr.write(`graview check: ${marked.refused}\n`);
          return 2;
        }
        const compiled = loadDocument(entry, flag(argv, "--previous"), marked.system);
        /*
         * A TEMPLATE IS CHECKED AS ONE TOO: its shape, and what its questions,
         * setup and views name — an answer `$guests` no question asks for, an
         * act or a kind the document lacks — before anybody answers it.
         */
        const template = templateIn(entry);
        const own = template === undefined ? [] : templateFindings(template, compiled.ok ? compiled : undefined);
        // The records a seed holds, where one is named: which hold a cited value with nothing cited (Roadmap f-field-cites-marker).
        const seeded = compiled.ok ? seedUncited(compiled.app.schema, seed).map(({ one, at }) => uncitedFinding(one, at)) : [];
        // A shared app pointed at a personal one, where the local hub says where apps live (Graview HQ feature:f-any-record-reference).
        const placed = compiled.ok ? given.places?.(resolve(process.cwd(), entry)) : undefined;
        const personal = placed && compiled.ok ? personalLinks(compiled.app.schema as AnySchema, placed).map((one) => ({ severity: "error" as const, code: "linked-personal", path: `kinds.${one.kind}.edges.${one.relation}.to`, message: one.message, fix: one.fix })) : [];
        // A declaration in an older shape compiles, read as the current one in memory: said, with the command that writes it so (Graview HQ feature:f-graview-migrate).
        const handed = documentIn(entry);
        let parsed: unknown = handed;
        try {
          parsed = typeof handed === "string" ? JSON.parse(handed) : handed;
        } catch {
          parsed = undefined;
        }
        const due = migrateDocument(parsed).applied;
        const migrating = due.length > 0 ? [warning("migration-due", template === undefined ? "formatVersion" : "document.formatVersion", `${entry} is due ${due.join(", ")}: it is read in this release's shapes as it compiles, and the file still says the older ones`, `run graview migrate --document ${entry}, which rewrites it in place (--dry-run shows the diff first)`)] : [];
        const findings = [...compiled.findings, ...own, ...seeded, ...personal, ...migrating];
        const ok = compiled.ok && !own.some((f) => f.severity === "error") && personal.length === 0;
        if (argv.includes("--json")) process.stdout.write(`${JSON.stringify({ ok, findings }, null, 2)}\n`);
        else process.stdout.write(`${findings.length > 0 ? sayFindings(findings) : template !== undefined ? "✓ the template and its document compile and check clean" : "✓ the document compiles and checks clean"}\n`);
        return ok ? 0 : 1;
      }
      const app = await loadViews(await loadApp(entry), flag(argv, "--views"));
      // The face, beside the declaration (FR-232): the project the entry is in, or the directory named.
      const root = projectRootOf(resolve(process.cwd(), entry));
      const face = flag(argv, "--face");
      const faceFindings = face ? auditFace(root ?? process.cwd(), resolve(process.cwd(), face)) : root ? auditFace(root) : [];
      const seeded = seedUncited(app.schema as AnySchema, seed).map(({ one, at }) => {
        const said = uncitedFinding(one, at);
        return { severity: "warning" as const, code: said.code, where: at, message: said.message, fix: said.fix ?? "" };
      });
      const placed = given.places?.(resolve(process.cwd(), entry));
      // What the project is due when Graview moved on: a source in an older shape, a declaration not yet rewritten (Graview HQ feature:f-graview-migrate).
      const migrating = root ? migrationFindings(root) : [];
      const result = withFaceFindings(checkApp(app, placed ? { places: placed } : {}), [...faceFindings, ...seeded, ...migrating]);
      if (argv.includes("--json")) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else {
        process.stdout.write(`${formatFindings(result)}\n`);
      }
      return result.ok ? 0 : 1;
    }
    case "document": {
      // A code app as the document a host takes, and what it leaves out (Graview HQ feature:f-site-starter-and-site-mode).
      return documentCommand(await loadApp(entry), entry, argv);
    }
    case "docs": {
      const app = await loadViews(await loadApp(entry), flag(argv, "--views"));
      const outDir = resolve(
        process.cwd(),
        flag(argv, "--out") || dirname(resolve(process.cwd(), entry)),
      );
      await mkdir(outDir, { recursive: true });
      await writeFile(`${outDir}/llms.txt`, generateLlmsTxt(app), "utf8");
      await writeFile(`${outDir}/agents.md`, generateAgentsMd(app), "utf8");
      process.stdout.write(`graview docs: wrote llms.txt and agents.md to ${outDir}\n`);
      return 0;
    }
    case "describe": {
      /*
       * The one instruction an agent cannot follow is the one every skill
       * ends on. It can declare, and it cannot see — so the derivations say
       * what they would do, in words.
       */
      const app = await loadViews(await loadApp(entry), flag(argv, "--views"));
      const role = flag(argv, "--as");
      const place = flag(argv, "--place");
      if (place !== undefined) {
        // One place, as one seat sees it, over the seed it is handed (FR-89).
        const seedFile = flag(argv, "--seed");
        const snapshot = seedFile ? readSnapshot(readFileSync(resolve(seedFile), "utf8")).snapshot : undefined;
        const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}), ...(app.tidying ? { tidying: app.tidying } : {}), ...(snapshot ? { snapshot } : {}) });
        const width = Number(flag(argv, "--width") ?? "1440");
        const principal = role ? { kind: "human" as const, id: flag(argv, "--id") ?? role, roles: [role] } : { kind: "system" as const, id: "graview-describe" };
        const said = describePlace(store as never, principal, place, { app: app as never, width: Number.isFinite(width) && width > 0 ? width : 1440 });
        if (!said.ok) {
          process.stderr.write(`${said.error} The places are: ${said.places.join(", ")}.\n`);
          return 1;
        }
        process.stdout.write(`${said.description.text}\n`);
        return 0;
      }
      // Over a seed, what it would hold against the framework's limits (Graview HQ feature:f-limits-as-data).
      const seeded = flag(argv, "--seed");
      const usage = seeded ? limitsUsage(new Store({ schema: app.schema, snapshot: readSnapshot(readFileSync(resolve(seeded), "utf8")).snapshot })) : undefined;
      process.stdout.write(
        `${describeApp(app, { ...(role ? { as: { kind: "human" as const, id: role, roles: [role] } } : {}), ...(usage ? { usage } : {}) })}\n`,
      );
      return 0;
    }
    case "figure": {
      /*
       * A DRAWING YOU CAN PASTE, judged before it is printed.
       *
       * No model here: reaching a vendor is `@graview/tools`' job and the
       * CLI has no key, no seam and no business holding one. What this
       * does is the other half — name a figure, judge it against the rules
       * `graview check` will judge it against, and print the line. An
       * agent that HAS a model calls `drawFigure` and lands here anyway,
       * because the judging is the same judging.
       */
      const app = await loadApp(entry);
      const kind = flag(argv, "--kind");
      if (!kind) {
        process.stderr.write(`graview figure: --kind <kind> is required\n\n${USAGE}`);
        return 2;
      }
      if (!(app.schema.kinds as readonly string[]).includes(kind)) {
        process.stderr.write(
          `graview figure: "${kind}" is not a kind of ${app.name}. It declares: ${(app.schema.kinds as readonly string[]).join(", ")}\n`,
        );
        return 1;
      }
      /*
       * THE AUTHORING LOOP, through the door every app has: a prompt to
       * copy and an answer to paste. The CLI still holds no key and reaches
       * no vendor — that is `@graview/tools`' job — and it does the half it
       * is actually good at, which is saying what a figure must be and then
       * judging what came back.
       */
      const from = flag(argv, "--from");
      if (from) {
        process.stdout.write(`${figureBrief(kind, from)}\n`);
        return 0;
      }
      const judge = flag(argv, "--judge");
      if (judge) {
        const drawn = judge === "-" ? readFileSync(0, "utf8") : readFileSync(resolve(process.cwd(), judge), "utf8");
        const trimmed = drawn.trim();
        const faults = figureFaults(trimmed);
        if (faults.length > 0) {
          process.stderr.write(
            `graview figure: that drawing cannot be kept —\n${faults.map((fault) => `  ${fault}\n`).join("")}` +
              `Ask again with the fault quoted; the brief is graview figure ${entry} --kind ${kind} --from "…".\n`,
          );
          return 1;
        }
        process.stdout.write(
          `  figure:\n    ${JSON.stringify(trimmed)},\n` +
            `Paste it into defineNode(${JSON.stringify(kind)}, { ... }), then look at it at twenty pixels.\n`,
        );
        return 0;
      }
      const named = flag(argv, "--name");
      const figure = named || nearest(kind);
      const faults = figureFaults(figure);
      if (faults.length > 0) {
        process.stderr.write(`graview figure: that figure cannot be drawn — ${faults.join(" ")}\n`);
        return 1;
      }
      process.stdout.write(
        `${named ? "" : `graview figure: nothing was asked to draw one, so this is the nearest shipped figure by name.\n`}` +
          `  figure: ${JSON.stringify(figure)},\n` +
          `Paste it into defineNode("${kind}", { ... }). The shipped set: ${FIGURE_NAMES.join(", ")}.\n`,
      );
      return 0;
    }
    default:
      process.stderr.write(`graview: unknown command "${command}"\n\n${USAGE}`);
      return 2;
  }
}

/*
 * Whether this module is the program, not an import. Compared by REAL path:
 * a project's `node_modules/.bin/graview` is a symlink to this file, and
 * comparing the unresolved path made `npx graview check` exit 0 having done
 * nothing — the quietest possible way for a check to pass.
 */
function invokedAs(argv1: string | undefined): boolean {
  if (argv1 === undefined) return false;
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return import.meta.url === pathToFileURL(argv1).href;
  }
}
const invokedDirectly = invokedAs(process.argv[1]);

if (invokedDirectly) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`graview: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    });
}
