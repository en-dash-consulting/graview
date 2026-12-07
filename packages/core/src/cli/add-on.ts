import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileDocument } from "../document/compile-checked.js";
import { sayFindings } from "../document/findings.js";
import { isGraviewTemplate } from "../document/graview-template.js";
import { addOnTaken, mergeAddOn, readAddOn, widenViewReads, type AddOn } from "../scaffold/add-on.js";

/*
 * THE STARTERS THE CLI CARRIES (Graview HQ
 * feature:f-software-factory-starter-devkit), at `starters/` in this
 * package: each a graview-template, `starters/<id>/<id>.template.json`,
 * which `graview create --template <id>` takes by name, and its add-ons,
 * `starters/<id>/add-ons/<name>/add-on.json` with the skill each brings
 * beside it as `SKILL.md`. Both src/cli and dist/cli are two levels down.
 */
export const STARTERS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../starters");

/** The template file a starter's name stands for, when the CLI carries one by that name. */
export function namedStarter(name: string, dir: string = STARTERS_DIR): string | undefined {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) return undefined;
  const file = resolve(dir, name, `${name}.template.json`);
  return existsSync(file) ? file : undefined;
}

/** Every add-on the CLI carries, read: its starter, its folder, and what it is. */
export function carriedAddOns(dir: string = STARTERS_DIR): { readonly addOn: AddOn; readonly folder: string }[] {
  if (!existsSync(dir)) return [];
  const out: { addOn: AddOn; folder: string }[] = [];
  for (const starter of readdirSync(dir).sort()) {
    const addOns = resolve(dir, starter, "add-ons");
    if (!existsSync(addOns)) continue;
    for (const name of readdirSync(addOns).sort()) {
      const file = resolve(addOns, name, "add-on.json");
      if (!existsSync(file)) continue;
      const read = readAddOn(JSON.parse(readFileSync(file, "utf8")) as unknown);
      if (!read.ok) throw new Error(`${relative(dir, file)} is not an add-on: ${read.problems.join("; ")}`);
      out.push({ addOn: read.addOn, folder: dirname(file) });
    }
  }
  return out;
}

export const ADD_ON_USAGE = `  graview add-on <name> [--dir <project>] [--document <file>] [--list]
      Takes one add-on of the starter a project was made from (graview create
      --template software-factory): its kinds, acts and rules merged into
      src/domain/app.json, judged by the compiler and the checker before
      anything is written, and its skill written into .claude/skills and
      .agents/skills. Nothing already declared is changed; an add-on another
      needs is taken first. The starter alone carries none of it.
        --list             the add-ons there are, and which are taken
        --dir <project>    the project (default: here)
        --document <file>  merge into this document or template instead, and
                           write no skill
`;

export interface AddOnIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const defaultIo: AddOnIo = { stdout: (text) => process.stdout.write(text), stderr: (text) => process.stderr.write(text) };

function flag(argv: readonly string[], name: string): string | undefined {
  const at = argv.indexOf(name);
  const value = at === -1 ? undefined : argv[at + 1];
  return value === undefined || value.startsWith("--") ? undefined : value;
}

/** Where the declaration is: the document named, or the project's own (`src/domain/app.json`, or `app/src/domain/app.json` in a workspace). */
function declarationOf(root: string, document: string | undefined): string | undefined {
  if (document) return resolve(process.cwd(), document);
  return [resolve(root, "src/domain/app.json"), resolve(root, "app/src/domain/app.json")].find((file) => existsSync(file));
}

/** The starter a project was made from: the id of the template it keeps beside it. */
function starterOf(root: string, declaration: string): string | undefined {
  for (const file of [resolve(root, "template.json"), resolve(dirname(declaration), "../../template.json")]) {
    try {
      const id = (JSON.parse(readFileSync(file, "utf8")) as { id?: unknown }).id;
      if (typeof id === "string") return id;
    } catch {
      // Not made from a template, or not here.
    }
  }
  return undefined;
}

/** `graview add-on <name>`: one add-on taken into a project, judged first. */
export async function addOnCommand(argv: readonly string[], io: AddOnIo = defaultIo, starters: string = STARTERS_DIR): Promise<number> {
  const root = resolve(process.cwd(), flag(argv, "--dir") ?? ".");
  const documentFlag = flag(argv, "--document");
  const declaration = declarationOf(root, documentFlag);
  const name = argv.find((arg, index) => !arg.startsWith("--") && (index === 0 || !["--dir", "--document"].includes(argv[index - 1]!)));
  const list = argv.includes("--list");

  if (!declaration || !existsSync(declaration)) {
    io.stderr(`graview add-on: no declaration here — a project made by graview create keeps it in src/domain/app.json. Say --dir <project> or --document <file>.\n\n${ADD_ON_USAGE}`);
    return 2;
  }
  const file = JSON.parse(readFileSync(declaration, "utf8")) as Record<string, unknown>;
  const template = isGraviewTemplate(file);
  const document = (template ? file["document"] : file) as Record<string, unknown>;
  const starter = template ? (file["id"] as string) : starterOf(root, declaration);
  const all = carriedAddOns(starters);
  const mine = starter && all.some((one) => one.addOn.starter === starter) ? all.filter((one) => one.addOn.starter === starter) : all;

  if (list || !name) {
    if (!list) io.stderr(`graview add-on: name the add-on to take\n\n`);
    io.stdout(
      mine.length === 0
        ? "graview add-on: no add-ons are carried for this project's starter\n"
        : mine
            .map(({ addOn }) => {
              const taken = addOnTaken(document, addOn);
              return `  ${addOn.id.padEnd(14)} ${taken ? "taken  " : "       "} ${addOn.title}: ${addOn.pitch}\n`;
            })
            .join("") + `\nTake one with \`graview add-on <name>\`.\n`,
    );
    return list ? 0 : 2;
  }

  const twice = mine.filter((one, at) => mine.findIndex((other) => other.addOn.id === one.addOn.id) !== at);
  if (twice.some((one) => one.addOn.id === name)) {
    io.stderr(`graview add-on: more than one starter has an add-on called "${name}", and this project keeps no template.json to say which it was made from\n`);
    return 2;
  }
  const byId = new Map(mine.map((one) => [one.addOn.id, one]));
  const wanted = byId.get(name);
  if (!wanted) {
    io.stderr(`graview add-on: there is no add-on called "${name}"${mine.length > 0 ? `; there are ${mine.map((one) => one.addOn.id).join(", ")}` : ""}\n`);
    return 2;
  }

  /* The add-ons it needs first, then it: each merged in turn, so the last document is all of them. */
  const order: (typeof wanted)[] = [];
  const visit = (one: typeof wanted, path: readonly string[]): string | undefined => {
    if (order.includes(one)) return undefined;
    for (const need of one.addOn.requires ?? []) {
      const needed = byId.get(need);
      if (!needed) return `${one.addOn.id} needs ${need}, which is not carried`;
      if (path.includes(need)) return `${one.addOn.id} and ${need} need each other`;
      const wrong = visit(needed, [...path, one.addOn.id]);
      if (wrong) return wrong;
    }
    order.push(one);
    return undefined;
  };
  const cycle = visit(wanted, []);
  if (cycle) {
    io.stderr(`graview add-on: ${cycle}\n`);
    return 1;
  }

  let next = document;
  const said: string[] = [];
  const skills: (typeof wanted)[] = [];
  for (const one of order) {
    /* Taken already, by its names: left as the project has it since, reworded or not. */
    if (addOnTaken(next, one.addOn)) {
      if (one === wanted) said.push(`${one.addOn.title}: already taken; nothing in the declaration changed`);
      if (one.addOn.skill && !existsSync(resolve(root, ".claude/skills", one.addOn.skill, "SKILL.md"))) skills.push(one);
      continue;
    }
    const merged = mergeAddOn(next, one.addOn);
    if (!merged.ok) {
      io.stderr(`graview add-on: ${one.addOn.id} cannot be taken into ${relative(process.cwd(), declaration) || declaration}:\n${merged.problems.map((p) => `  ${p}\n`).join("")}Nothing was written.\n`);
      return 1;
    }
    next = merged.document;
    said.push(`${one === wanted ? "" : `${one.addOn.id} first, which ${name} needs — `}${one.addOn.title}: ${merged.added.join(", ")}`);
    if (one.addOn.skill) skills.push(one);
  }

  /* Judged before a byte is written: the compiler every document goes through, and the checker with it. */
  const compiled = compileDocument(next);
  if (!compiled.ok) {
    io.stderr(`graview add-on: with ${name} taken, the declaration would not compile, so nothing was written:\n${sayFindings(compiled.findings)}\n`);
    return 1;
  }

  /* The skills first, then the declaration: a declaration that names an add-on always has its skill beside it. */
  const written: string[] = [];
  if (!documentFlag) {
    for (const one of skills) {
      const source = resolve(one.folder, "SKILL.md");
      if (!existsSync(source)) continue;
      const text = readFileSync(source, "utf8");
      for (const into of [".claude/skills", ".agents/skills"]) {
        const target = resolve(root, into, one.addOn.skill!, "SKILL.md");
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, text, "utf8");
        written.push(relative(root, target));
      }
    }
  }
  writeFileSync(declaration, `${JSON.stringify(template ? { ...file, document: next } : next, null, 2)}\n`, "utf8");
  /* The starter's views, told to read what it brought: views/<name>.manifest.json beside the project, where the view is there. */
  if (!documentFlag) {
    for (const one of order) {
      for (const [view, wants] of Object.entries(one.addOn.views ?? {})) {
        const at = resolve(root, "views", `${view}.manifest.json`);
        if (!existsSync(at) || !wants.reads) continue;
        const manifest = JSON.parse(readFileSync(at, "utf8")) as Record<string, unknown>;
        const widened = widenViewReads(manifest, wants.reads);
        if (widened === manifest) continue;
        writeFileSync(at, `${JSON.stringify(widened, null, 2)}\n`, "utf8");
        written.push(relative(root, at));
      }
    }
  }
  const warnings = compiled.findings.filter((f) => f.severity === "warning");

  io.stdout(
    said.map((line) => `graview add-on: ${line}\n`).join("") +
      (warnings.length === 0
        ? `graview add-on: ${relative(process.cwd(), declaration) || declaration} compiles and checks clean\n`
        : `graview add-on: ${relative(process.cwd(), declaration) || declaration} compiles, with ${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}:\n${sayFindings(warnings)}\n`) +
      (written.filter((one) => one.endsWith("SKILL.md")).length > 0 ? `graview add-on: the skill, for an assistant: ${written.filter((one) => one.endsWith("SKILL.md")).join(", ")}\n` : "") +
      (written.some((one) => one.endsWith(".manifest.json")) ? `graview add-on: the views that now draw it: ${written.filter((one) => one.endsWith(".manifest.json")).join(", ")}\n` : ""),
  );
  return 0;
}
