import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { devToolsFor, LINKED_PACKAGES, LINKED_TYPES, scaffoldProject, validateScaffoldOptions, type ScaffoldOptions } from "../scaffold/index.js";
import { nodeWarning } from "../node-floor.js";
import { SHARED_VIEW_SCRIPT, templateViewSources } from "../scaffold/from-template.js";
import type { GraviewTemplate } from "../document/graview-template.js";
import { instantiateTemplate } from "../document/instantiate-template.js";
import { withoutWorkflowSetters } from "../workflows/setter.js";
import { ADDRESS_PART, addressPart, formatAppAddress } from "../app-address.js";
import { namedStarter, STARTERS_DIR } from "./add-on.js";
import { siteOfTemplate } from "../scaffold/site.js";

/**
 * `graview create <dir>`: a product on Graview, started.
 *
 * The generator (`../scaffold`) decides what a project is; this decides
 * what touching a real filesystem should look like — refusing to write into
 * a directory that already has things in it, installing with the package
 * manager the person is evidently using, and saying what to do next rather
 * than printing a file list.
 */

export const CREATE_USAGE = `  graview create <dir> [--name "Field Notes"] [--kind note] [--plural notes]
      Starts a product on Graview in <dir>: the declaration split into domain
      and UI, an eighty-line shell, a headless test, a CI workflow.
        --name <text>      the product's name (default: from <dir>)
        --kind <slug>      the first node kind (default: item)
        --plural <slug>    its plural (default: <kind>s)
        --link <path>      consume the framework from a sibling checkout by
                           path rather than from a registry
        --pm pnpm|npm      the package manager (default: whichever ran this)
        --port <n>         the dev server port (default: 5170)
        --accent <#hex>    the brand accent (default: a worked green)
        --space <slug>     the space in the address the app claims,
                           @<space>/<app> (default: the git remote's owner,
                           else the parent folder's name); the app part is
                           the name, slugged
        --no-install       write the files and stop
        --no-skills        do not install the authoring skills
        --no-git           do not initialize a git repository
        --workspace        the layout every real product ends up with: a
                           workspace root with the app under app/ and the
                           harness scripts at the root
        --merge            write only the files that do not exist yet, and
                           name every collision without touching it
        --force            write into a directory that is not empty
        --template <name|file|url>
                           start from a starter the CLI carries, by name
                           (software-factory: \`graview add-on --list\`
                           in the project then says what else it takes),
                           or from a template made anywhere (Graview
                           Cloud's graview-template shape): the project keeps
                           its document as src/domain/app.json and the
                           template as template.json, for \`graview apply
                           --template\` to set a store up from. Named after
                           the template unless --name says otherwise. The
                           views it comes with are written to views/ from
                           views/<template id>/<name>.js (or .html) beside it.
`;

export interface CreateIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** Runs a command in a directory and reports whether it succeeded. */
  readonly run: (command: string, args: readonly string[], cwd: string) => boolean;
  /** Runs a command quietly and returns what it printed, or undefined when it failed. */
  readonly ask: (command: string, args: readonly string[], cwd: string) => string | undefined;
  /** The Node that is running, as `process.versions.node` says it; that one when unsaid. */
  readonly node?: string;
  /** The environment, for the user agent of the npm that ran this; `process.env` when unsaid. */
  readonly env?: NodeJS.ProcessEnv;
}

const defaultIo: CreateIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  run: (command, args, cwd) =>
    spawnSync(command, [...args], { cwd, stdio: "inherit", shell: process.platform === "win32" }).status === 0,
  ask: (command, args, cwd) => {
    const result = spawnSync(command, [...args], { cwd, encoding: "utf8", shell: process.platform === "win32" });
    return result.status === 0 ? result.stdout : undefined;
  },
};

function flag(argv: readonly string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  return value === undefined || value.startsWith("--") ? "" : value;
}

/**
 * The npm that will install the project: the one that ran this, as its user
 * agent says (`npm create graview`, `npx`), else whatever `npm --version`
 * answers here; undefined when neither says.
 */
export function npmVersionOf(env: NodeJS.ProcessEnv, io: CreateIo, cwd: string): string | undefined {
  const agent = /^npm\/(\d+\.\d+\.\d+)/.exec(env["npm_config_user_agent"] ?? "")?.[1];
  return agent ?? io.ask("npm", ["--version"], cwd)?.trim() ?? undefined;
}

/** pnpm when it ran this (`pnpm create graview`, `pnpm dlx`), else npm. */
export function packageManagerFromEnv(env: NodeJS.ProcessEnv = process.env): "pnpm" | "npm" {
  const agent = env["npm_config_user_agent"] ?? "";
  return agent.startsWith("pnpm") ? "pnpm" : "npm";
}

/**
 * The core that is running: its version, so a project pins what made it.
 * Every @graview/* package and the `graview` tool share one version (a
 * changesets fixed group), so `^<this>` names a version of each that exists.
 */
function ownManifest(): { version: string } {
  try {
    const manifest = JSON.parse(
      readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../package.json"), "utf8"),
    ) as { version?: string };
    return { version: manifest.version ?? "0.0.0" };
  } catch {
    return { version: "0.0.0" };
  }
}

export async function create(argv: readonly string[], io: CreateIo = defaultIo): Promise<number> {
  const dir = argv.find((arg, index) => !arg.startsWith("--") && (index === 0 || !argv[index - 1]!.startsWith("--")));
  if (!dir) {
    io.stderr(`graview create: a directory is required\n\n${CREATE_USAGE}`);
    return 2;
  }
  const asked = resolve(process.cwd(), dir);
  const force = argv.includes("--force");
  /*
   * A DIRECTORY THAT ALREADY EXISTS IS THE NORMAL CASE.
   *
   * The realistic start is a repository somebody has already made: a README
   * they wrote, a license, CI, assistant instruction files from some other
   * tool. `--force` is too blunt for that — it writes over the README — so
   * two products independently worked around it by scaffolding into `app/`
   * and hand-writing a workspace root, which is a scaffolder gap rather
   * than a taste they shared.
   *
   * `--merge` writes only what is not there, names every collision without
   * touching it, and exits non-zero so a script cannot mistake a partial
   * write for a clean one. `--force` keeps its meaning exactly.
   */
  const merge = argv.includes("--merge");
  if (existsSync(asked) && readdirSync(asked).length > 0 && !force && !merge) {
    io.stderr(
      `graview create: ${dir} is not empty. Pass --merge to write only what is missing, or --force to write into it anyway.\n`,
    );
    return 2;
  }

  /*
   * A TEMPLATE IS JUDGED BEFORE A DIRECTORY EXISTS (FR-08): its shape, its
   * document through the compiler every document goes through, its setup
   * acts against that document, its examples against the schema. Only the
   * answers are left open — nobody has been asked anything yet.
   */
  const templateAsked = flag(argv, "--template");
  /* A starter the CLI carries, by its name, where no file or address is called that (a folder of that name is not a template). */
  const isFile = (path: string) => existsSync(path) && statSync(path).isFile();
  const templateFlag =
    templateAsked !== undefined && !/^https?:\/\//.test(templateAsked) && !isFile(resolve(process.cwd(), templateAsked))
      ? (namedStarter(templateAsked) ?? templateAsked)
      : templateAsked;
  const starter = templateAsked !== undefined && templateFlag !== templateAsked;
  if (templateAsked && !starter && /^[a-z][a-z0-9-]*$/.test(templateAsked) && !isFile(resolve(process.cwd(), templateAsked))) {
    const carried = existsSync(STARTERS_DIR) ? readdirSync(STARTERS_DIR).filter((name) => namedStarter(name)).sort() : [];
    io.stderr(`graview create: --template ${templateAsked} is neither a file nor a starter the CLI carries${carried.length > 0 ? ` (${carried.join(", ")})` : ""}\n`);
    return 2;
  }
  let template: GraviewTemplate | undefined;
  if (templateFlag !== undefined) {
    const read = await readTemplateFrom(templateFlag);
    if (typeof read === "string") {
      io.stderr(`graview create: ${read}\n`);
      return 2;
    }
    const judged = instantiateTemplate(read.raw);
    const wrong = judged.ok ? [] : judged.findings.filter((f) => f.code !== "answer");
    if (!judged.ok && wrong.length > 0) {
      io.stderr(
        `graview create: ${templateFlag} is not a template that installs:\n${wrong.map((f) => `  ${f.path || "(template)"}: ${f.message}\n`).join("")}`,
      );
      return 2;
    }
    // The new project's workflows are its own: none says who set it in the app the template was made from.
    const raw = read.raw as GraviewTemplate;
    template = { ...raw, document: withoutWorkflowSetters(raw.document) };
  }
  /* The views a template comes with: their code is found beside it, `views/<template id>/<name>.js`, or left out and said so. */
  const templateViews = template && templateFlag ? await readTemplateViews(templateFlag, template) : {};
  // A site (Graview HQ feature:f-site-starter-and-site-mode): its design at /, the desk at its own address.
  const site = template ? siteOfTemplate(template).site : undefined;
  const viewsLeft = template ? templateViewSources(template).filter((source) => templateViews[source.name] === undefined) : [];
  /* Its views run a shared script that is not beside it: each would fail on what it calls, so nothing is written. */
  if (template?.sharedViewScript && templateViews[SHARED_VIEW_SCRIPT] === undefined) {
    io.stderr(`graview create: ${template.title}'s views run a script they share, views/${template.id}/${SHARED_VIEW_SCRIPT}.js, which was not found beside ${templateFlag}: without it every view of the app fails on what it calls.\n`);
    return 2;
  }
  /* The views it came with, by name: the script they share is not one. */
  const viewsCame = Object.keys(templateViews).filter((name) => name !== SHARED_VIEW_SCRIPT);

  const { version } = ownManifest();
  const pmFlag = flag(argv, "--pm");
  const packageManager: "pnpm" | "npm" =
    pmFlag === "pnpm" || pmFlag === "npm" ? pmFlag : packageManagerFromEnv();
  const node = io.node ?? process.versions.node;
  // Said once, before anything is written: the Node the next major version will need.
  const older = nodeWarning(node);
  if (older) io.stdout(`graview create: ${older}\n`);
  // vite 7 and vitest 4 where the npm that installs the project can; the pair before under npm 10 (DEV_TOOLS).
  const devTools = devToolsFor({ packageManager, node, npm: packageManager === "npm" ? npmVersionOf(io.env ?? process.env, io, process.cwd()) : undefined });
  const portFlag = flag(argv, "--port");
  const linkFlag = flag(argv, "--link");

  // Everything that can be refused is refused before a directory exists.
  const name = flag(argv, "--name") || template?.title || fromDirectoryName(dir);
  const spaceFlag = flag(argv, "--space");
  const space = spaceFlag ? spaceFlag : defaultSpace(asked, io);
  const base: ScaffoldOptions = {
    name,
    // The address the app claims (FR-243): the space, and the app's own name slugged.
    address: formatAppAddress({ space, app: addressPart(name) || addressPart(basename(asked)) || "app" }),
    ...(template ? { template, templateViews } : {}),
    ...(flag(argv, "--kind") ? { kind: flag(argv, "--kind") } : {}),
    // "Shifts" is what a person types; the slug is what the generator wants.
    ...(flag(argv, "--plural") ? { plural: flag(argv, "--plural")!.trim().toLowerCase() } : {}),
    ...(flag(argv, "--accent") ? { accent: flag(argv, "--accent") } : {}),
    ...(portFlag ? { port: Number(portFlag) } : {}),
    packageManager,
    devTools,
    ...(argv.includes("--workspace") ? { workspace: true } : {}),
    range: `^${version}`,
  };
  const problems = [...validateScaffoldOptions(base)];
  if (spaceFlag !== undefined && !ADDRESS_PART.test(spaceFlag)) {
    const better = addressPart(spaceFlag);
    problems.push(`--space ${spaceFlag || "(empty)"} is not a space: lower case letters, digits and dashes, at most 40${better && better !== spaceFlag ? `; try --space ${better}` : ""}`);
  }
  if (linkFlag !== undefined && linkFlag !== "") {
    const checkout = resolve(process.cwd(), linkFlag);
    if (!existsSync(resolve(checkout, "packages/core"))) {
      problems.push(`--link ${linkFlag} is not a framework checkout: no packages/core in it`);
    } else {
      // A linked project resolves every type from the framework's dist, so
      // an unbuilt framework fails later, in tsc, one package at a time.
      const unbuilt = LINKED_PACKAGES.filter(
        (pkg) => !existsSync(resolve(checkout, "packages", pkg, "dist/index.js")),
      );
      if (unbuilt.length > 0) {
        problems.push(
          `the framework at ${linkFlag} is not built (no dist in ${unbuilt.join(", ")}). Run: pnpm -C ${linkFlag} install && pnpm -C ${linkFlag} build`,
        );
      }
      // React's types come from the checkout's node_modules by path, so an
      // uninstalled checkout would fail later, in the project's own install.
      const uninstalled = LINKED_TYPES.filter((pkg) => !existsSync(resolve(checkout, "node_modules", pkg, "package.json")));
      if (unbuilt.length === 0 && uninstalled.length > 0) {
        problems.push(
          `the framework at ${linkFlag} is not installed (no ${uninstalled.join(", ")} in its node_modules). Run: pnpm -C ${linkFlag} install`,
        );
      }
    }
  }
  if (problems.length > 0) {
    io.stderr(`graview create: ${problems.join("\ngraview create: ")}\n`);
    return 2;
  }

  /*
   * Relative paths are computed from where the project REALLY is. A temp
   * directory on macOS is reached through a symlink, and a `link:` written
   * from the unresolved path is one level short of the framework once pnpm
   * resolves the project — a dangling symlink, and no error until tsc.
   */
  mkdirSync(asked, { recursive: true });
  const target = realpathSync(asked);
  const framework =
    linkFlag !== undefined && linkFlag !== "" ? realpathSync(resolve(process.cwd(), linkFlag)) : undefined;
  const link = framework !== undefined ? toPosix(relative(target, framework)) : undefined;
  if (framework !== undefined && !relative(framework, target).startsWith("..")) {
    io.stderr(
      `graview create: ${dir} is inside the framework checkout, so it will land in the framework's git history. A product lives in its own repository beside it — e.g. ${toPosix(relative(process.cwd(), resolve(framework, "..", dir.split(/[\\/]/).pop() ?? dir)))}.\n`,
    );
  }
  const frameworkRepo = framework !== undefined ? originSlug(framework) : undefined;

  const options: ScaffoldOptions = {
    ...base,
    ...(link !== undefined ? { link } : {}),
    ...(frameworkRepo ? { frameworkRepo } : {}),
  };

  const scaffold = scaffoldProject(options);
  const collisions: string[] = [];
  let written = 0;
  for (const file of scaffold.files) {
    const path = resolve(target, file.path);
    if (merge && existsSync(path)) {
      collisions.push(file.path);
      continue;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.contents, "utf8");
    written += 1;
  }
  io.stdout(`graview create: ${written} files → ${dir}\n`);
  io.stdout(`graview create: the app claims ${options.address} (--space chooses another space)\n`);

  const install = !argv.includes("--no-install");
  const skills = !argv.includes("--no-skills");
  const pm = scaffold.packageManager;
  const run = pm === "pnpm" ? "pnpm" : "npm run";

  // A repository, because the CI workflow just written assumes one — unless
  // this directory is already inside one, which is the person's own choice.
  let initialized = false;
  if (!argv.includes("--no-git") && !insideGitRepo(target)) {
    initialized = io.run("git", ["init", "--quiet"], target);
  }

  if (install) {
    io.stdout(`graview create: ${pm} install\n`);
    if (!io.run(pm, ["install"], target)) {
      io.stderr(`graview create: ${pm} install failed. The files are in place; install by hand and run \`${run} verify\`.\n`);
      return 1;
    }
    /*
     * INSIDE SOMEBODY ELSE'S WORKSPACE. pnpm installs the nearest workspace
     * it finds going up, so in a directory under a pnpm workspace that does
     * not list it, `pnpm install` installed THAT workspace, said "Done", and
     * left this app with nothing — then the skills were "not written" and
     * every import was a type error (the tenth walk). Where the install left
     * no node_modules here, the app is made a workspace of its own and
     * installed again; a workspace that does list it installed it already.
     */
    const outer = pm === "pnpm" && !options.workspace ? enclosingPnpmWorkspace(target) : undefined;
    if (outer !== undefined && !existsSync(resolve(target, "node_modules"))) {
      io.stdout(
        `graview create: ${dir} is inside the pnpm workspace at ${outer}, which does not list it, so it is a workspace of its own (pnpm-workspace.yaml) — installing again\n`,
      );
      writeFileSync(resolve(target, "pnpm-workspace.yaml"), "packages:\n  - .\n", "utf8");
      if (!io.run(pm, ["install"], target)) {
        io.stderr(`graview create: ${pm} install failed. The files are in place; install by hand and run \`${run} verify\`.\n`);
        return 1;
      }
    }
    if (skills) {
      const bin = resolve(target, "node_modules/.bin/graview");
      if (existsSync(bin)) {
        io.run(bin, ["skills", "install", "."], target);
      } else {
        io.stderr("graview create: graview did not install, so the authoring skills were not written.\n");
      }
    }
  } else if (skills) {
    /*
     * THE SKILLS COME THROUGH THE PACKAGE MANAGER, so `--no-install` skips
     * them too — and it used to skip them SILENTLY, which is the expensive
     * half: an agent starts on a fresh product without the skills that teach
     * it how, which is the single highest-leverage thing the framework
     * ships, and nothing on the screen said they were missing.
     */
    io.stdout(`graview create: skills: skipped (needs install — then \`${run} skills\`)\n`);
  }


  /*
   * THE DOCS AN AGENT READS, written once so the first commit has them:
   * `docs/agents.md` and `docs/llms.txt`, from the declaration as scaffolded.
   * `verify` writes them again whenever the declaration moves.
   */
  if (install) {
    const docsIn = options.workspace ? resolve(target, "app") : target;
    if (!io.run(pm, ["run", "docs"], docsIn)) {
      io.stderr(`graview create: the agent docs were not written; \`${run} verify\` writes them.\n`);
    }
  }

  /*
   * THE FIRST COMMIT. A repository initialized with nothing committed showed
   * `.agents/`, `.claude/` and `.github/` untracked and the rest staged,
   * which reads as somebody else's half-finished work. Everything goes into
   * one commit named after the product. Without an identity git would refuse
   * (or guess one), so then everything is staged and that is said, once.
   */
  let committed = false;
  if (initialized) {
    const named = (key: string) => (io.ask("git", ["config", key], target) ?? "").trim() !== "";
    io.run("git", ["add", "-A"], target);
    if (named("user.name") && named("user.email")) {
      committed = io.run("git", ["commit", "--quiet", "-m", `${scaffold.name}, on Graview`], target);
      if (!committed) io.stderr("graview create: the first commit did not go through; everything is staged.\n");
    } else {
      io.stdout("graview create: git has no user.name or user.email here, so everything is staged and nothing is committed.\n");
    }
  }

  io.stdout(
    `\n${scaffold.name} is a product on Graview. Its first kind is "${scaffold.kind}".\n\n` +
      `  cd ${dir}\n` +
      (install ? "" : `  ${pm} install\n`) +
      (site
        ? `  ${run} dev        # the site at http://localhost:${scaffold.port}/, the desk at http://localhost:${scaffold.port}${site.desk}\n`
        : `  ${run} dev        # the routed face, at http://localhost:${scaffold.port}/\n`) +
      `  ${run} verify     # typecheck, tests, build, graview check\n` +
      (initialized && !committed ? `  git commit -m "${scaffold.name}, on Graview"\n` : "") +
      "\n" +
      (scaffold.linked
        ? `The framework is consumed by path from ${link}: rebuild it (pnpm -C ${link} build) when its sources change.\n` +
          `Its CI checks the framework out beside the app${frameworkRepo ? ` from ${frameworkRepo}` : " — fill in the repository in .github/workflows/ci.yml"}; a private framework needs a FRAMEWORK_TOKEN secret.\n\n`
        : "") +
      (template
        ? `Made from the template "${template.title}": its document is src/domain/app.json, and\n` +
          `\`${run} apply-template\` runs its setup into ./data as one batch that one undo takes back\n` +
          (template.questions.length > 0
            ? `(answer its questions with \`${run} apply-template ${pm === "pnpm" ? "" : "-- "}--answers '{"${template.questions[0]!.id}": …}'\`).\n`
            : `(it asks nothing; \`${run} apply-template ${pm === "pnpm" ? "" : "-- "}--examples\` brings its example records too).\n`) +
          (viewsCame.length > 0 ? `It comes with ${viewsCame.length === 1 ? "a view" : `${viewsCame.length} views`}, in views/: ${viewsCame.join(", ")}${templateViews[SHARED_VIEW_SCRIPT] !== undefined ? `, and the script they share, views/${SHARED_VIEW_SCRIPT}.js, which each runs first` : ""}.\n` : "") +
          (starter ? `It is a starter, trim on purpose: \`npx graview add-on --list\` says what it takes when you need it, one command each.\n` : "") +
          (viewsLeft.length > 0 ? `${viewsLeft.length === 1 ? "A view it names was" : `${viewsLeft.length} views it names were`} not found beside it and ${viewsLeft.length === 1 ? "is" : "are"} left out: ${viewsLeft.map((left) => `${left.name} (${left.path})`).join(", ")}.\n` : "") +
          "\n"
        : "") +
      (committed ? `The first commit is "${scaffold.name}, on Graview". ` : "") +
      `AGENTS.md is what an agent reads first; CLAUDE.md imports it.\n` +
      `Then declare more: src/domain/ is the whole surface, and \`${run} check\` says what is wrong with it.\n`,
  );
  if (collisions.length > 0) {
    io.stderr(
      `\ngraview create: ${collisions.length} file${collisions.length === 1 ? "" : "s"} already existed and ${
        collisions.length === 1 ? "was" : "were"
      } left exactly as ${collisions.length === 1 ? "it was" : "they were"}:\n` +
        collisions.map((path) => `  ${path}\n`).join("") +
        `Merge what you want from a scaffold written elsewhere, or pass --force to overwrite.\n`,
    );
    return 1;
  }
  return 0;
}

/** A template from a file or a URL, parsed — or the sentence saying why it could not be. */
async function readTemplateFrom(where: string): Promise<{ readonly raw: unknown } | string> {
  if (where === "") return "--template needs a file or a URL";
  let text: string;
  try {
    if (/^https?:\/\//.test(where)) {
      const response = await fetch(where);
      if (!response.ok) return `${where} answered ${response.status}`;
      text = await response.text();
    } else {
      text = readFileSync(resolve(process.cwd(), where), "utf8");
    }
  } catch (error) {
    return `${where} could not be read: ${error instanceof Error ? error.message : String(error)}`;
  }
  try {
    return { raw: JSON.parse(text) as unknown };
  } catch (error) {
    return `${where} is not JSON: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** The code of each view a template names, read beside it — from the template's directory, or the address it was fetched from. A view whose code is not there is absent. */
async function readTemplateViews(where: string, template: GraviewTemplate): Promise<Record<string, string>> {
  const code: Record<string, string> = {};
  for (const source of templateViewSources(template)) {
    try {
      if (/^https?:\/\//.test(where)) {
        const response = await fetch(new URL(source.path, where));
        if (response.ok) code[source.name] = await response.text();
      } else {
        const file = resolve(dirname(resolve(process.cwd(), where)), source.path);
        if (existsSync(file)) code[source.name] = readFileSync(file, "utf8");
      }
    } catch {
      // Not there: said as left out.
    }
  }
  return code;
}

/** Whether a directory already sits inside a git work tree. */
function insideGitRepo(dir: string): boolean {
  let current = dir;
  for (;;) {
    if (existsSync(resolve(current, ".git"))) return true;
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

/** The directory of the nearest pnpm workspace ABOVE a directory, if there is one. */
function enclosingPnpmWorkspace(dir: string): string | undefined {
  if (existsSync(resolve(dir, "pnpm-workspace.yaml"))) return undefined;
  let current = dirname(dir);
  for (;;) {
    if (existsSync(resolve(current, "pnpm-workspace.yaml"))) return current;
    const parent = dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

/** The framework's GitHub "owner/name", from its origin remote, if it has one. */
function originSlug(framework: string): string | undefined {
  const result = spawnSync("git", ["-C", framework, "remote", "get-url", "origin"], { encoding: "utf8" });
  if (result.status !== 0) return undefined;
  const match = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(result.stdout);
  return match?.[1];
}

/**
 * THE SPACE AN APP CLAIMS when `--space` is unsaid (FR-243): the owner of
 * the git remote the folder is in — the folder itself when it is already a
 * repository, else the nearest one that exists above it — else the parent
 * folder's name, slugged; `local` when neither leaves a word.
 */
function defaultSpace(asked: string, io: CreateIo): string {
  let dir = asked;
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  const remote = io.ask("git", ["remote", "get-url", "origin"], dir);
  const owner = remote ? /[:/]([^/:\s]+)\/[^/\s]+?(?:\.git)?\/?\s*$/.exec(remote.trim())?.[1] : undefined;
  return (owner && addressPart(owner)) || addressPart(basename(dirname(asked))) || "local";
}

function fromDirectoryName(dir: string): string {
  const base = dir.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? dir;
  return base
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function toPosix(path: string): string {
  const posix = path.split("\\").join("/");
  return isAbsolute(path) || posix.startsWith(".") ? posix : `./${posix}`;
}
