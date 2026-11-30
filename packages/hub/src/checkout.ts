import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { loadApp } from "@graview/core/cli";
import { sayFindings } from "@graview/core/compiled";
import { heldBy, holdFileOf, scopeDirectory, type StoreHolder } from "@graview/ship";
import { declaredAddressOf } from "./address.js";

/*
 * A CHECKOUT, AS THE HUB READS IT: where its declaration and its data are,
 * whether it is built, what it declares, and what git says of it. The
 * checkout's own facts are in its `package.json` (`"graview": { "entry",
 * "data", "seed" }`); a folder with an `app.json` and no such word is its
 * own entry.
 */

/** What git says of a checkout. */
export interface GitFacts {
  readonly repo: string;
  readonly branch?: string;
  /** The root commits: two checkouts that share one share history. */
  readonly roots: readonly string[];
  readonly remote: boolean;
  readonly uncommitted: number;
  readonly lastCommit?: string;
}

export interface Checkout {
  /** The folder, real and absolute. */
  readonly path: string;
  /** The declaration, relative to the folder. */
  readonly entry: string;
  readonly kind: "code" | "document";
  /** The data folder, relative to the folder. */
  readonly data: string;
  /** The seed a first install opens on, relative to the folder, when there is one. */
  readonly seed?: string;
  readonly built: boolean;
  /** The app, when it loads. */
  readonly app?: GraviewApp;
  /** The document as written, for an app declared as one. */
  readonly document?: Record<string, unknown>;
  /** The address the declaration says (unchecked), when it says one. */
  readonly declared?: unknown;
  /** The app's name: its declaration's, or the folder's. */
  readonly name: string;
  /** Why it could not be loaded, in a sentence. */
  readonly problem?: string;
  readonly git?: GitFacts;
  /** How the checkout builds: `pnpm build`, `npm run build`. */
  readonly build: string;
}

/** The checkout's own words in its package.json, read without trusting them. */
function packageWords(path: string): { readonly name?: string; readonly graview: { readonly entry?: string; readonly data?: string; readonly seed?: string } } | undefined {
  const file = join(path, "package.json");
  if (!existsSync(file)) return undefined;
  try {
    const manifest = JSON.parse(readFileSync(file, "utf8")) as { name?: unknown; graview?: Record<string, unknown> };
    const said = (key: string) => (typeof manifest.graview?.[key] === "string" ? (manifest.graview[key] as string) : undefined);
    const words = { entry: said("entry"), data: said("data"), seed: said("seed") };
    return { ...(typeof manifest.name === "string" ? { name: manifest.name } : {}), graview: Object.fromEntries(Object.entries(words).filter(([, value]) => value !== undefined)) };
  } catch {
    return { graview: {} };
  }
}

function git(path: string, args: readonly string[]): string | undefined {
  const ran = spawnSync("git", ["-C", path, ...args], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] });
  return ran.status === 0 ? ran.stdout.trim() : undefined;
}

/** What git says of a folder, or undefined when it is in no repository. */
export function gitFacts(path: string): GitFacts | undefined {
  const repo = git(path, ["rev-parse", "--show-toplevel"]);
  if (repo === undefined) return undefined;
  const roots = (git(path, ["rev-list", "--max-parents=0", "HEAD"]) ?? "").split("\n").filter(Boolean);
  const branch = git(path, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const remotes = git(path, ["remote"]) ?? "";
  const status = git(path, ["status", "--porcelain", "--", "."]) ?? "";
  const lastCommit = git(path, ["log", "-1", "--format=%cI"]);
  return {
    repo,
    ...(branch && branch !== "HEAD" ? { branch } : {}),
    roots,
    remote: remotes.length > 0,
    uncommitted: status.split("\n").filter(Boolean).length,
    ...(lastCommit ? { lastCommit } : {}),
  };
}

/** The owner a git remote names (`git@github.com:neumo/pricing.git` → `neumo`), when there is one. */
export function remoteOwner(path: string): string | undefined {
  const url = git(path, ["remote", "get-url", "origin"]);
  if (!url) return undefined;
  const match = /[:/]([^/:]+)\/[^/]+?(?:\.git)?\/?$/.exec(url);
  return match?.[1];
}

/** A seed beside the declaration, by the names the framework's own projects use. */
function seedIn(path: string, entry: string, said?: string): string | undefined {
  if (said !== undefined) return existsSync(resolve(path, said)) ? said : undefined;
  const stem = basename(entry).replace(/(\.gdd)?\.json$/, "");
  const candidates = [join(dirname(entry), `${stem}.seed.json`), "seed.json", join("src", "data", "seed.json")];
  return candidates.find((candidate) => existsSync(resolve(path, candidate)));
}

const realFolder = (path: string): string => {
  const absolute = resolve(path);
  if (!existsSync(absolute) || !statSync(absolute).isDirectory()) throw new Error(`${absolute} is not a folder.`);
  return realpathSync(absolute);
};

/** A path the hub was handed, relative to the checkout: absolute when it is outside. */
const within = (path: string, given: string): string => {
  const at = isAbsolute(given) ? given : resolve(path, given);
  const rel = relative(path, at);
  return rel.startsWith("..") || isAbsolute(rel) ? at : rel === "" ? "." : rel;
};

/**
 * Reads a checkout: its entry and data (as told, else as its package.json
 * says, else `app.json` or `dist/domain/app.js` and `data`), whether it is
 * built, and the app it declares when it loads. Refuses a folder that
 * holds no declaration, in a sentence.
 */
export async function readCheckout(folder: string, told: { readonly entry?: string; readonly data?: string } = {}): Promise<Checkout> {
  const path = realFolder(folder);
  const words = packageWords(path);
  const hasDocument = existsSync(join(path, "app.json"));
  if (!words && !hasDocument && told.entry === undefined) {
    throw new Error(`${path} holds no Graview declaration: no package.json and no app.json.`);
  }
  const entry = within(path, told.entry ?? words?.graview.entry ?? (hasDocument ? "app.json" : "dist/domain/app.js"));
  const kind = entry.endsWith(".json") ? "document" : "code";
  if (kind === "code" && words && !words.graview.entry && told.entry === undefined && !existsSync(resolve(path, entry)) && !existsSync(join(path, "src", "domain"))) {
    throw new Error(`${path} holds no Graview declaration: its package.json names no "graview" entry, and it has no app.json or src/domain.`);
  }
  const data = within(path, told.data ?? words?.graview.data ?? "data");
  const seed = seedIn(path, entry, words?.graview.seed);
  const built = existsSync(resolve(path, entry));
  const build = existsSync(join(path, "pnpm-lock.yaml")) ? "pnpm build" : existsSync(join(path, "yarn.lock")) ? "yarn build" : "npm run build";
  const facts = gitFacts(path);
  const base = { path, entry, kind, data, ...(seed ? { seed } : {}), built, build, ...(facts ? { git: facts } : {}) } as const;
  const fallbackName = words?.name?.replace(/^@[^/]+\//, "") ?? basename(path);
  // Not built, an app in code says nothing yet: it is registered at the address its folder gives until it is built and added again.
  if (!built) return { ...base, name: fallbackName };
  try {
    if (kind === "document") {
      const document = JSON.parse(readFileSync(resolve(path, entry), "utf8")) as Record<string, unknown>;
      // TODO(build/an-app-declares-its-address): once core's document takes `address`, compile the document as written.
      const { address: _address, ...compilable } = document;
      const compiled = compileDocument(compilable);
      const declared = declaredAddressOf(document);
      if (!compiled.ok) return { ...base, document, name: typeof document["name"] === "string" ? document["name"] : fallbackName, ...(declared !== undefined ? { declared } : {}), problem: `${entry} does not compile: ${sayFindings(compiled.findings).split("\n")[0]}` };
      return { ...base, document, app: compiled.app as GraviewApp, name: compiled.app.name, ...(declared !== undefined ? { declared } : {}) };
    }
    const app = await loadApp(resolve(path, entry));
    const declared = declaredAddressOf(app);
    return { ...base, app, name: app.name, ...(declared !== undefined ? { declared } : {}) };
  } catch (error) {
    return { ...base, name: fallbackName, problem: `${entry} could not be loaded: ${(error instanceof Error ? error.message : String(error)).split("\n")[0]}` };
  }
}

/** Where a checkout's store would be: its data folder, and the file that says who holds it. */
export function storeOf(checkout: Pick<Checkout, "path" | "data">): { readonly data: string; readonly holdFile: string } {
  const data = resolve(checkout.path, checkout.data);
  return { data, holdFile: holdFileOf(data, "folder") };
}

/** Whether the data folder holds a store for the app: what a `serve` or `preview --data` wrote. */
export function hasStore(checkout: Pick<Checkout, "path" | "data">, name: string): boolean {
  try {
    const folder = scopeDirectory(storeOf(checkout).data, name);
    return ["snapshot.json", "log.jsonl", "meta.json"].some((file) => existsSync(join(folder, file)));
  } catch {
    return false;
  }
}

/** Who holds the checkout's store right now: a running serve, preview or hub, or nobody. */
export function holderOf(checkout: Pick<Checkout, "path" | "data">): StoreHolder | null {
  return heldBy(storeOf(checkout).holdFile);
}

/** The states an app can be in, and what each says. */
export type AppState = "ready" | "seed-only" | "not-built" | "unreadable";

/** Whether the app can be read now, and when it cannot be read as a live store, why, in a sentence a person can act on. */
export function stateOf(checkout: Checkout): { readonly state: AppState; readonly said?: string } {
  if (!checkout.built) return { state: "not-built", said: `not built: run ${checkout.build} in ${checkout.path}` };
  if (checkout.problem) return { state: "unreadable", said: checkout.problem };
  if (!hasStore(checkout, checkout.name) && checkout.seed) return { state: "seed-only", said: `only a seed: no live store on this machine, so it is read from ${checkout.seed}` };
  return { state: "ready" };
}
