import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, statSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import { parseAddress, type AppAddress } from "./address.js";
import { gitFacts } from "./checkout.js";
import { addressOfPath, folderAddress, folderNameOf, sharesHistory, type Registry } from "./registry.js";
import type { FolderLook, FoundCheckout, ScanEvent } from "./runtime/manage.js";

/*
 * FINDING THE GRAVIEW APPS ON THIS MACHINE (Graview HQ
 * feature:f-hub-manages-its-apps).
 *
 * A folder is looked at by its manifests alone: its `package.json` (a
 * `graview` entry, or a dependency on the framework beside a declaration
 * where the scaffold puts one), its `app.json` (a Graview document), and the
 * declaration's text for the address and name it says. Nothing here imports
 * or runs an app's code, and nothing it read is said back beyond a name, an
 * address and a kind: adding an app, which a person presses for, is what
 * reads its declaration by running it.
 *
 * A scan walks the folders a person named (their home folder unless told),
 * breadth first, as deep as it is told and no deeper, past the folders no
 * app lives in, never following a link or leaving the disk it started on,
 * and stops at its time, at its count of folders, or when it is canceled.
 */

/** The largest `package.json` read: a manifest, not a bundle. */
const MANIFEST_BYTES = 256 * 1024;
/** The largest `app.json` read. */
const DOCUMENT_BYTES = 1024 * 1024;
/** The most of a declaration's text read for the address and name it says. */
const SOURCE_BYTES = 512 * 1024;

/** A folder a scan walks past, and why. */
export interface ScanSkip {
  readonly why: string;
  /**
   * Whether a folder of the name is still looked at as an app itself, only
   * what is below it walked past: an app may be called `fixtures` or `docs`,
   * where nobody calls one `node_modules`.
   */
  readonly itselfLookedAt: boolean;
}

/**
 * FOLDERS A SCAN WALKS PAST, wherever they are below a root, and why: what
 * lives in them is somebody's dependency, a build's output, a test's fixture
 * or a scratch file, never a person's app. Hidden folders (`.git`, `.claude`,
 * `.config`) are walked past too. A folder on this list is looked through
 * when a person names it as a root (`graview hub scan ~/work/app/tests`):
 * the list holds only below the folders named.
 */
export const SCAN_SKIPS: Readonly<Record<string, ScanSkip>> = {
  node_modules: { why: "dependencies", itselfLookedAt: false },
  bower_components: { why: "dependencies", itselfLookedAt: false },
  Pods: { why: "dependencies", itselfLookedAt: false },
  venv: { why: "dependencies", itselfLookedAt: false },
  __pycache__: { why: "a build's output", itselfLookedAt: false },
  dist: { why: "a build's output", itselfLookedAt: false },
  build: { why: "a build's output", itselfLookedAt: false },
  out: { why: "a build's output", itselfLookedAt: false },
  target: { why: "a build's output", itselfLookedAt: false },
  DerivedData: { why: "a build's output", itselfLookedAt: false },
  coverage: { why: "a test run's output", itselfLookedAt: false },
  docs: { why: "documentation and its examples, which a test or a site builds from", itselfLookedAt: true },
  fixtures: { why: "a test's fixtures", itselfLookedAt: true },
  __fixtures__: { why: "a test's fixtures", itselfLookedAt: true },
  test: { why: "tests and their fixtures", itselfLookedAt: true },
  tests: { why: "tests and their fixtures", itselfLookedAt: true },
  e2e: { why: "tests and their fixtures", itselfLookedAt: true },
  tmp: { why: "scratch files", itselfLookedAt: true },
  Library: { why: "the system's and other programs' own files", itselfLookedAt: false },
  AppData: { why: "the system's and other programs' own files", itselfLookedAt: false },
};
/** Folders of the system itself, at the top of the disk. */
const SYSTEM = new Set(["System", "Applications", "Volumes", "Network", "cores", "private", "proc", "sys", "dev", "bin", "sbin", "usr", "etc", "opt", "var", "tmp", "boot", "lib", "lib64", "run", "snap", "Windows", "Program Files", "Program Files (x86)", "ProgramData"]);
/** Folders that are one thing to the system, not folders of a person's work. */
const BUNDLE = /\.(app|bundle|framework|photoslibrary|musiclibrary|tvlibrary|xcodeproj|xcworkspace|lproj|kext|plugin)$/i;

/**
 * A file read whole when it is small enough, or what stopped it. Only a plain
 * file is read: a link, a pipe or a device named like a manifest is not
 * opened as one, and the size is held to what was opened.
 */
function readSmall(file: string, most: number): string | "absent" | "too-large" | "unreadable" {
  let fd: number | undefined;
  try {
    let facts;
    try {
      facts = lstatSync(file);
    } catch {
      return "absent";
    }
    if (!facts.isFile()) return "unreadable";
    fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const opened = fstatSync(fd);
    if (!opened.isFile()) return "unreadable";
    if (opened.size > most) return "too-large";
    const buffer = Buffer.alloc(opened.size);
    let read = 0;
    while (read < opened.size) {
      const got = readSync(fd, buffer, read, opened.size - read, read);
      if (got === 0) break;
      read += got;
    }
    return buffer.subarray(0, read).toString("utf8");
  } catch {
    return "unreadable";
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function readJson(file: string, most: number): Record<string, unknown> | "absent" | "unreadable" {
  const text = readSmall(file, most);
  if (text === "absent") return "absent";
  if (text === "too-large" || text === "unreadable") return "unreadable";
  try {
    const parsed = JSON.parse(text) as unknown;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : "unreadable";
  } catch {
    return "unreadable";
  }
}

const isFile = (file: string): boolean => {
  try {
    return lstatSync(file).isFile();
  } catch {
    return false;
  }
};

/** Whether a declaration's build is there, as `add` will find it. */
const isBuilt = (file: string): boolean => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

/** A file a manifest names, when it is inside the folder: never one reached by `..`, a whole path, or a link out of it. */
function inside(folder: string, named: string): string | undefined {
  if (isAbsolute(named)) return undefined;
  const file = resolve(folder, named);
  const rel = relative(folder, file);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return undefined;
  try {
    const real = realpathSync(file);
    return real.startsWith(`${folder}${sep}`) ? file : undefined;
  } catch {
    // Not there (an app not built yet): inside by its name alone.
    return file;
  }
}

/** Whether a JSON object is a Graview document: it says so, or it declares kinds and a name. */
const isDocument = (said: Record<string, unknown>): boolean =>
  said["format"] === "graview-document" || (typeof said["name"] === "string" && typeof said["kinds"] === "object" && said["kinds"] !== null && !Array.isArray(said["kinds"]));

/** Whether a package.json depends on the framework. */
function usesGraview(manifest: Record<string, unknown>): boolean {
  for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const deps = manifest[field];
    if (typeof deps === "object" && deps !== null && Object.keys(deps).some((name) => name === "graview" || name.startsWith("@graview/"))) return true;
  }
  return false;
}

/** Words a manifest says, as one short line: no control character (a terminal's escape) reaches a page or a terminal. */
const text = (value: unknown, most = 120): string | undefined => {
  if (typeof value !== "string") return undefined;
  // eslint-disable-next-line no-control-regex
  const plain = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").trim();
  return plain === "" ? undefined : plain.slice(0, most);
};

/** The address and name a declaration's text says, read as text and never run. */
function saidInSource(path: string, files: readonly string[]): { readonly address?: string; readonly name?: string } {
  let address: string | undefined;
  let name: string | undefined;
  for (const file of files) {
    const at = inside(path, file);
    if (at === undefined) continue;
    const source = readSmall(at, SOURCE_BYTES);
    if (source === "absent" || source === "too-large" || source === "unreadable") continue;
    const from = Math.max(0, source.indexOf("defineApp("));
    address ??= text(/\baddress\s*:\s*["'`](@[^"'`\s]{1,120})["'`]/.exec(source.slice(from))?.[1]);
    name ??= text(/\bname\s*:\s*["'`]([^"'`\n]{1,120})["'`]/.exec(source.slice(from))?.[1]);
    if (address !== undefined && name !== undefined) break;
  }
  return { ...(address !== undefined ? { address } : {}), ...(name !== undefined ? { name } : {}) };
}

/** What a folder declares, from its manifests: nothing when it holds no Graview app. */
function declarationIn(path: string): { readonly kind: "code" | "document"; readonly entry: string; readonly built: boolean; readonly address?: string; readonly name?: string } | { readonly none: string } {
  const manifest = readJson(join(path, "package.json"), MANIFEST_BYTES);
  if (manifest === "unreadable") return { none: "its package.json could not be read as a manifest" };
  const words = manifest !== "absent" && typeof manifest["graview"] === "object" && manifest["graview"] !== null ? (manifest["graview"] as Record<string, unknown>) : undefined;
  const packageName = manifest !== "absent" ? text(manifest["name"])?.replace(/^@[^/]+\//, "") : undefined;
  const entry = text(words?.["entry"], 400);
  if (entry !== undefined && inside(path, entry) === undefined) return { none: "its package.json names a graview entry outside its folder" };
  const documentAt = (file: string) => {
    const at = inside(path, file);
    if (at === undefined) return undefined;
    const document = readJson(at, DOCUMENT_BYTES);
    return document === "absent" || document === "unreadable" ? undefined : document;
  };
  if (entry !== undefined && entry.endsWith(".json")) {
    const document = documentAt(entry);
    return { kind: "document", entry, built: document !== undefined, ...(document && text(document["address"]) ? { address: text(document["address"])! } : {}), ...(text(document?.["name"]) ? { name: text(document?.["name"])! } : packageName ? { name: packageName } : {}) };
  }
  if (entry === undefined && isFile(join(path, "app.json"))) {
    const document = documentAt("app.json");
    if (document && isDocument(document)) return { kind: "document", entry: "app.json", built: true, ...(text(document["address"]) ? { address: text(document["address"])! } : {}), ...(text(document["name"]) ? { name: text(document["name"])! } : {}) };
  }
  if (manifest === "absent" || (entry === undefined && !usesGraview(manifest))) return { none: "no package.json names a Graview entry or depends on Graview, and no app.json is a Graview document" };
  const codeEntry = entry ?? "dist/domain/app.js";
  if (entry === undefined && !isFile(join(path, "src", "domain", "app.ts")) && !isFile(join(path, codeEntry))) return { none: "it depends on Graview but declares no app: no src/domain/app.ts, app.json or graview entry" };
  const builtAt = inside(path, codeEntry);
  const built = builtAt !== undefined && isBuilt(builtAt);
  const source = codeEntry.replace(/^(\.\/)?(.*\/)?dist\//, "$1$2src/").replace(/\.js$/, ".ts");
  const said = saidInSource(path, [...(built ? [codeEntry] : []), source, "src/domain/app.ts"]);
  return { kind: "code", entry: codeEntry, built, ...(said.address ? { address: said.address } : {}), ...(said.name ?? packageName ? { name: said.name ?? packageName! } : {}) };
}

/** A path a person gave, as an absolute folder: `~` is their home folder; anything relative is refused. */
export function folderAsked(said: string, home: string = homedir()): { readonly path: string } | { readonly refused: string } {
  const trimmed = said.trim();
  if (trimmed === "") return { refused: "Say which folder." };
  const expanded = trimmed === "~" ? home : trimmed.startsWith("~/") ? join(home, trimmed.slice(2)) : trimmed;
  if (!isAbsolute(expanded)) return { refused: `${trimmed} is not a whole path: start it at / or ~.` };
  const absolute = normalize(expanded);
  try {
    const real = realpathSync(absolute);
    if (!statSync(real).isDirectory()) return { refused: `${absolute} is not a folder.` };
    return { path: real };
  } catch {
    return { refused: `${absolute} is not a folder on this machine.` };
  }
}

export interface LookOptions {
  readonly registry: Registry;
  /** The space for an app that declares no address. */
  readonly space?: string;
  /** The person's home folder, for `~`. */
  readonly home?: string;
}

/**
 * LOOKS AT A FOLDER BEFORE IT IS ADDED: the app it holds and the address it
 * would land at, whether it is registered already, and whether it would be
 * a second checkout of an app that is, read from its manifests alone.
 */
export function lookAtFolder(said: string, options: LookOptions): FolderLook | { readonly refused: string } {
  const asked = folderAsked(said, options.home);
  if ("refused" in asked) return asked;
  return lookAt(asked.path, options);
}

function lookAt(path: string, options: LookOptions): FolderLook | { readonly refused: string } {
  const found = declarationIn(path);
  if ("none" in found) return { refused: `${path} holds no Graview app: ${found.none}.` };
  // An app in code is read for its address once it is built, so one not built lands where its folder says until it is added again.
  const sayable = found.kind === "document" || found.built ? found.address : undefined;
  const registered = addressOfPath(options.registry, path);
  let address: AppAddress;
  let space: string | undefined;
  // A folder registered already is said at the address the hub keeps it under, whatever it would be given now.
  if (registered !== undefined) address = registered;
  else if (sayable !== undefined) {
    const parsed = parseAddress(sayable);
    if (!parsed) return { refused: `${path} declares the address ${JSON.stringify(sayable)}, which is not @<space>/<app> in lower-case letters, digits and dashes.` };
    address = parsed.address;
  } else {
    const made = folderAddress(path, found.name ?? basename(path), options.space?.trim() || undefined);
    if (!made) return { refused: `${path} declares no address, and none could be made from its folder: choose a space.` };
    address = made.address;
    space = made.space;
  }
  const there = registered === undefined ? options.registry.apps[address] : undefined;
  const current = there ? (there.checkouts.find((one) => one.current) ?? there.checkouts[0]) : undefined;
  const beside = current ? { address, path: current.path, sharesHistory: sharesHistory(gitFacts(path)?.roots, gitFacts(current.path)?.roots) } : undefined;
  const declared = sayable !== undefined;
  const said = registered
    ? `Registered already, as ${registered}.`
    : beside
      ? beside.sharesHistory
        ? `${address} is here already, at ${beside.path}: this is added beside it as another checkout, and that one stays current.`
        : `${address} is here already, at ${beside.path}, and this folder shares no history with it: add it as another checkout only if it is a copy of the same app.`
      : !declared && found.kind === "code" && !found.built
        ? `Not built yet, so it lands at ${address} until it is built and added again.`
        : declared
          ? `Lands at ${address}.`
          : `It declares no address, so it lands at ${address}. Choose another space if you like.`;
  return {
    path,
    kind: found.kind,
    address,
    declared,
    ...(space !== undefined ? { space } : {}),
    ...(found.name !== undefined ? { name: found.name } : {}),
    folder: folderNameOf(path),
    built: found.built,
    ...(registered ? { registered } : {}),
    ...(beside ? { beside } : {}),
    said,
  };
}

/*
 * ONE APP, SEVERAL CHECKOUTS. Each linked worktree of a repository, and each
 * clone sharing its history, holds the same apps at the same places in it:
 * the registry's rule (shared history ⇒ the same app) is the scan's too. A
 * checkout is read from git's own files, never by running git per folder: a
 * `.git` folder is a repository's own checkout, a `.git` file saying
 * `gitdir: …` whose folder has a `commondir` is a linked worktree of the
 * repository that `commondir` names. Clones are told apart from one another
 * by their root commits, asked of git once for each repository, not each
 * folder.
 */

/** The checkout a folder is in: its top, the repository it belongs to, and whether it is a linked worktree. */
interface InRepository {
  readonly top: string;
  /** The repository's own `.git` folder, shared by its linked worktrees. */
  readonly common: string;
  readonly linked: boolean;
  /** The folder git keeps this checkout's HEAD in. */
  readonly gitDir: string;
}

/** The checkout `path` is in, walking up from it, or undefined outside one; what is learned on the way is kept. */
function repositoryOf(path: string, known: Map<string, InRepository | null>): InRepository | undefined {
  const walked: string[] = [];
  let found: InRepository | null = null;
  for (let at = path; ; ) {
    const kept = known.get(at);
    if (kept !== undefined) {
      found = kept;
      break;
    }
    walked.push(at);
    const dotGit = join(at, ".git");
    let facts;
    try {
      facts = lstatSync(dotGit);
    } catch {
      facts = undefined;
    }
    if (facts?.isDirectory()) {
      let common = dotGit;
      try {
        common = realpathSync(dotGit);
      } catch {
        // Gone between the look and now: its name stands for it.
      }
      found = { top: at, common, linked: false, gitDir: dotGit };
      break;
    }
    if (facts?.isFile()) {
      const said = readSmall(dotGit, 4096);
      const gitDir = typeof said === "string" && said !== "absent" && said !== "too-large" && said !== "unreadable" ? /^gitdir:\s*(.+)$/m.exec(said)?.[1]?.trim() : undefined;
      if (gitDir !== undefined) {
        const dir = resolve(at, gitDir);
        const commonSaid = readSmall(join(dir, "commondir"), 4096);
        const linked = commonSaid !== "absent" && commonSaid !== "too-large" && commonSaid !== "unreadable" && commonSaid.trim() !== "";
        let common = linked ? resolve(dir, commonSaid.trim()) : dir;
        try {
          common = realpathSync(common);
        } catch {
          // A worktree whose repository is gone: its own name stands for it.
        }
        found = { top: at, common, linked, gitDir: dir };
      }
      break;
    }
    const up = dirname(at);
    if (up === at) break;
    at = up;
  }
  for (const one of walked) known.set(one, found);
  return found ?? undefined;
}

/** The branch a checkout is on, from its HEAD file. */
function branchOf(repository: InRepository): string | undefined {
  const head = readSmall(join(repository.gitDir, "HEAD"), 4096);
  if (head === "absent" || head === "too-large" || head === "unreadable") return undefined;
  return text(/^ref:\s*refs\/heads\/(.+)$/m.exec(head)?.[1]);
}

/** What one repository's history is known by: its root commits, asked of git once, or the repository's own folder when git cannot say. */
function historyOf(common: string, known: Map<string, string>): string {
  let said = known.get(common);
  if (said === undefined) {
    const ran = spawnSync("git", ["--git-dir", common, "rev-list", "--max-parents=0", "HEAD"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] });
    const roots = ran.status === 0 ? ran.stdout.split("\n").map((line) => line.trim()).filter(Boolean).sort() : [];
    said = roots.length > 0 ? `roots:${roots.join(",")}` : `repo:${common}`;
    known.set(common, said);
  }
  return said;
}

/** The temporary folders of this machine, where a copy is scratch by where it sits. */
const TEMP_DIRS = (): string[] => {
  const dirs = new Set<string>();
  for (const dir of [tmpdir(), "/tmp", "/private/tmp", "/var/folders", "/private/var/folders"]) {
    dirs.add(dir);
    try {
      dirs.add(realpathSync(dir));
    } catch {
      // Not on this machine.
    }
  }
  return [...dirs];
};

/** Folder names a person gives a copy made to try something: a walk's, a batch's, a temporary one. */
const SCRATCH_NAMES: readonly { readonly test: RegExp; readonly said: string }[] = [
  { test: /walk\d+/i, said: "a walk's copy" },
  { test: /-batch-/i, said: "a batch's copy" },
  { test: /^tmp/i, said: "a temporary copy" },
];

/** Why a checkout looks like a scratch copy, by its folder's name, its checkout's name, or where it sits. */
function scratchOf(path: string, top: string | undefined, temps: readonly string[]): string | undefined {
  for (const name of new Set([basename(path), ...(top ? [basename(top)] : [])])) {
    const hit = SCRATCH_NAMES.find((one) => one.test.test(name));
    if (hit) return `Looks like a scratch copy: ${name} is named like ${hit.said}.`;
  }
  if (temps.some((dir) => path === dir || path.startsWith(`${dir}${sep}`))) return "Looks like a scratch copy: it sits in a temporary folder.";
  return undefined;
}

export interface ScanOptions {
  /** The folders to look in: the person's home folder unless told. `~` is the home folder. */
  readonly roots?: readonly string[];
  /** How many folders down from a root to look: 6 unless told, at most 12. */
  readonly depth?: number;
  /** The most folders read in all: 100,000 unless told. */
  readonly maxFolders?: number;
  /** The longest the scan runs: a minute unless told. */
  readonly maxMs?: number;
  readonly signal?: AbortSignal;
  /** The apps registered already, to say which a found one is. */
  readonly registry?: Registry;
  /** The person's home folder: the default root, and `~`. */
  readonly home?: string;
  /** How many folders between two progress events: 200 unless told. */
  readonly progressEvery?: number;
  /** The folders where a copy is scratch by where it sits: this machine's temporary folders unless told. */
  readonly tempDirs?: readonly string[];
}

/** One checkout of a found app, as the scan holds it while it walks. */
interface Member {
  readonly look: FolderLook;
  readonly linked: boolean;
  readonly branch?: string;
  readonly scratch?: string;
}

/** The checkout shown first: a repository's own before a linked worktree, then one registered already, then one not scratch, then the first found. */
const firstOf = (members: readonly Member[]): Member =>
  [...members].sort((a, b) => Number(a.linked) - Number(b.linked) || Number(a.look.registered === undefined) - Number(b.look.registered === undefined) || Number(a.scratch !== undefined) - Number(b.scratch !== undefined))[0]!;

/** An app found, as one `found` event says it: its first checkout, with the others beside it. */
function appOf(group: string, members: readonly Member[]): FolderLook {
  const first = firstOf(members);
  const others: FoundCheckout[] = members
    .filter((one) => one !== first)
    .map((one) => ({ path: one.look.path, worktree: one.linked, ...(one.branch ? { branch: one.branch } : {}), ...(one.look.registered ? { registered: one.look.registered } : {}), ...(one.scratch ? { scratch: one.scratch } : {}) }));
  return {
    ...first.look,
    group,
    ...(first.linked ? { worktree: true } : {}),
    ...(first.branch ? { branch: first.branch } : {}),
    ...(first.scratch ? { scratch: first.scratch } : {}),
    ...(others.length > 0 ? { checkouts: others } : {}),
  };
}

/** Folders of the system's own, refused as a root: no app of a person's is kept there. */
const SYSTEM_ROOTS = new Set(["System", "proc", "sys", "dev", "bin", "sbin", "usr", "etc", "boot", "Windows"]);

/** Whether a root is one a scan may start at: not the whole disk, nor a folder of the system's own. */
function rootRefused(path: string): string | undefined {
  const parts = path.split(/[\\/]/).filter(Boolean);
  if (parts.length === 0 || (parts.length === 1 && /^[A-Za-z]:$/.test(parts[0]!))) return "The whole disk is too much to look through: name a folder in it.";
  if (SYSTEM_ROOTS.has(parts[0]!)) return `${path} is the system's own folder, where no app of a person's is kept.`;
  return undefined;
}

/**
 * WALKS THE FOLDERS A PERSON NAMED FOR GRAVIEW APPS, saying where it looks,
 * how far it got, each app as it is found, and how it ended.
 */
export async function* scanForApps(options: ScanOptions = {}): AsyncGenerator<ScanEvent> {
  const home = options.home ?? homedir();
  const depth = Math.max(0, Math.min(12, Math.floor(options.depth ?? 6)));
  const maxFolders = Math.max(1, options.maxFolders ?? 100_000);
  const until = Date.now() + Math.max(0, options.maxMs ?? 60_000);
  const every = Math.max(1, options.progressEvery ?? 200);
  const registry = options.registry ?? { version: 1 as const, person: { id: "preview", name: "You" }, apps: {} };
  const roots: { readonly path: string; readonly dev: number }[] = [];
  for (const said of options.roots ?? [home]) {
    const asked = folderAsked(said, home);
    const refused = "refused" in asked ? asked.refused : rootRefused(asked.path);
    if (refused !== undefined) {
      yield { type: "refused", root: said, said: refused };
      continue;
    }
    const path = (asked as { path: string }).path;
    // A root inside another already named is looked through once.
    if (roots.some((one) => path === one.path || path.startsWith(`${one.path}${sep}`))) continue;
    for (let i = roots.length - 1; i >= 0; i--) if (roots[i]!.path.startsWith(`${path}${sep}`)) roots.splice(i, 1);
    roots.push({ path, dev: statSync(path).dev });
  }
  yield { type: "looking", roots: roots.map((one) => one.path), depth };

  let folders = 0;
  const temps = options.tempDirs ?? TEMP_DIRS();
  const repositories = new Map<string, InRepository | null>();
  const histories = new Map<string, string>();
  /** The apps found, by what makes two checkouts one app: shared history and the same place in it, or the folder itself outside a repository. */
  const groups = new Map<string, { readonly id: string; readonly members: Member[] }>();
  let stopped: "time" | "folders" | "canceled" | undefined;
  let lastProgress = Date.now();
  const seen = new Set<string>();
  /** Folders still to read; one `below` is false for is looked at as an app itself, and nothing under it is walked. */
  const queue: { readonly path: string; readonly depth: number; readonly dev: number; readonly below?: false }[] = roots.map((one) => ({ ...one, depth: 0 }));
  for (let at = 0; at < queue.length; at++) {
    if (options.signal?.aborted) {
      stopped = "canceled";
      break;
    }
    if (Date.now() > until) {
      stopped = "time";
      break;
    }
    if (folders >= maxFolders) {
      stopped = "folders";
      break;
    }
    const folder = queue[at]!;
    // Each folder once, by what it is on its disk: a folder reached twice (a mount inside a mount) is not walked again.
    let identity: string;
    try {
      const facts = lstatSync(folder.path);
      if (!facts.isDirectory() || facts.dev !== folder.dev) continue;
      identity = `${facts.dev}:${facts.ino}`;
    } catch {
      continue;
    }
    if (seen.has(identity)) continue;
    seen.add(identity);
    let entries;
    try {
      entries = await readdir(folder.path, { withFileTypes: true });
    } catch {
      continue;
    }
    folders++;
    if (entries.some((entry) => (entry.name === "package.json" || entry.name === "app.json") && entry.isFile())) {
      const look = lookAt(folder.path, { registry, home });
      if (!("refused" in look)) {
        const repository = repositoryOf(folder.path, repositories);
        const key = repository ? `${historyOf(repository.common, histories)}\u0000${relative(repository.top, folder.path)}` : `folder:${folder.path}`;
        const branch = repository ? branchOf(repository) : undefined;
        const scratch = scratchOf(folder.path, repository?.top, temps);
        const member: Member = { look, linked: repository?.linked ?? false, ...(branch ? { branch } : {}), ...(scratch ? { scratch } : {}) };
        let group = groups.get(key);
        if (!group) groups.set(key, (group = { id: folder.path, members: [] }));
        group.members.push(member);
        yield { type: "found", app: appOf(group.id, group.members) };
      }
    }
    if (folder.depth < depth && folder.below !== false) {
      for (const entry of entries) {
        // A link is never followed: isDirectory is false for one, whatever it points at.
        if (!entry.isDirectory()) continue;
        const name = entry.name;
        if (name.startsWith(".") || BUNDLE.test(name)) continue;
        if (folder.path === sep && SYSTEM.has(name)) continue;
        const skip = Object.hasOwn(SCAN_SKIPS, name) ? SCAN_SKIPS[name] : undefined;
        if (skip && !skip.itselfLookedAt) continue;
        queue.push({ path: join(folder.path, name), depth: folder.depth + 1, dev: folder.dev, ...(skip ? { below: false as const } : {}) });
      }
    }
    if (folders % every === 0 || Date.now() - lastProgress > 250) {
      lastProgress = Date.now();
      yield { type: "progress", folders, at: folder.path };
    }
    // What is walked already is let go of, so a wide tree holds only what is still to come.
    if (at > 4096) {
      queue.splice(0, at + 1);
      at = -1;
    }
  }
  const found = groups.size;
  const checkouts = [...groups.values()].reduce((sum, group) => sum + group.members.length - 1, 0);
  const counted = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const why = stopped === "canceled" ? " It was stopped." : stopped === "time" ? " It stopped at its time limit: name a folder nearer the apps to look further." : stopped === "folders" ? " It stopped at its limit of folders: name a folder nearer the apps to look further." : "";
  const beside = checkouts > 0 ? `, and ${counted(checkouts, "other checkout")} of ${found === 1 ? "it" : "them"}` : "";
  yield { type: "done", folders, found, ...(checkouts > 0 ? { checkouts } : {}), ...(stopped ? { stopped } : {}), said: `Looked in ${counted(folders, "folder")} and found ${counted(found, "Graview app")}${beside}.${why}` };
}
