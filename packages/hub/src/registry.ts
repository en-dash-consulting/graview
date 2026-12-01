import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { formatAddress, parseAddress, slugOf, suggestedAddress, type AppAddress } from "./address.js";
import { remoteOwner, type Checkout } from "./checkout.js";

/*
 * THE REGISTRY, `~/.graview/hub.json`: the apps a person registered with
 * this machine's hub, by address, each with the checkouts of it. Written
 * by `graview hub add` with no hub running, and by the hub when a page's
 * "Register with local hub" asks; the hub reads it again on every request,
 * so the two never disagree for long. Written whole, by rename, so a reader
 * never sees half of it.
 */

export interface RegisteredCheckout {
  /** The folder, real and absolute. */
  readonly path: string;
  readonly entry: string;
  readonly data: string;
  readonly added: string;
  /** The checkout chosen with `graview hub use` (or the first added): what is read when no serve or preview holds another. */
  readonly current?: true;
}

export interface RegisteredApp {
  readonly checkouts: readonly RegisteredCheckout[];
  /** False when the app declares no address and the hub gave it one from its folder (`--space`). */
  readonly declared: boolean;
  /** The seat a person sits in here: an id, and roles (every role the app declares when unsaid). */
  readonly as?: { readonly id?: string; readonly roles?: readonly string[] };
}

export interface Registry {
  readonly version: 1;
  /** The person this machine's hub sits everyone as: the one who registered the apps. */
  readonly person: { readonly id: string; readonly name: string };
  readonly apps: Readonly<Record<AppAddress, RegisteredApp>>;
}

/** Who a hub sits as until told otherwise: the same seat `graview preview` sits in, so both write as one author. */
export const HUB_PERSON = { id: "preview", name: "You" } as const;

export function emptyRegistry(): Registry {
  return { version: 1, person: { ...HUB_PERSON }, apps: {} };
}

/** The registry as written, or an empty one when there is none yet. */
export function readRegistry(file: string): Registry {
  if (!existsSync(file)) return emptyRegistry();
  const said = JSON.parse(readFileSync(file, "utf8")) as Partial<Registry>;
  return { version: 1, person: said.person ?? { ...HUB_PERSON }, apps: said.apps ?? {} };
}

export function writeRegistry(file: string, registry: Registry): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.${process.pid}.tmp`;
  writeFileSync(next, `${JSON.stringify(registry, null, 2)}\n`, { mode: 0o600 });
  renameSync(next, file);
}

/** A folder as the registry keeps it: real and absolute. */
export const realOf = (path: string): string => {
  const absolute = resolve(path);
  try {
    return existsSync(absolute) ? realpathSync(absolute) : absolute;
  } catch {
    return absolute;
  }
};

/** The app a checkout is registered under, by its folder. */
export function addressOfPath(registry: Registry, path: string): AppAddress | undefined {
  const real = realOf(path);
  return (Object.keys(registry.apps) as AppAddress[]).find((address) => registry.apps[address]!.checkouts.some((checkout) => checkout.path === real));
}

/** Whether two checkouts share history: one root commit in common. */
export const sharesHistory = (a: readonly string[] | undefined, b: readonly string[] | undefined): boolean => (a ?? []).some((root) => (b ?? []).includes(root));

/**
 * Folder names that say where code sits in a project, or which framework it
 * is written with, never which project: an app is never called by one of
 * these alone.
 */
export const GENERIC_FOLDERS: ReadonlySet<string> = new Set(["app", "src", "domain", "web", "client", "frontend", "graview"]);

const isGeneric = (slug: string): boolean => slug === "" || GENERIC_FOLDERS.has(slug);

/** Folder names that hold several projects: an app in one is named by its own folder, and one in a generic folder inside one by the repository. */
export const COLLECTION_FOLDERS: ReadonlySet<string> = new Set(["apps", "packages"]);

/** An app's part of an address made from a name: slugged, its scope and a `-graview` suffix taken off. */
const appPartOf = (name: string): string => slugOf(name.replace(/^@[^/]+\//, "")).replace(/-graview$/, "");

/** The folder of the repository `path` is in, by git's own `.git` (a folder or a worktree's file), walking up. */
function repositoryTopOf(path: string): string | undefined {
  for (let at = path; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return undefined;
  }
}

/** The name a package.json says, read without trusting it. */
function packageNameIn(folder: string): string | undefined {
  const file = join(folder, "package.json");
  try {
    if (!existsSync(file) || statSync(file).size > 256 * 1024) return undefined;
    const name = (JSON.parse(readFileSync(file, "utf8")) as { name?: unknown }).name;
    return typeof name === "string" ? name : undefined;
  } catch {
    return undefined;
  }
}

/** The nearest folder at or above `path` that holds a package.json, no higher than `top`. */
function nearestPackageOf(path: string, top: string): string | undefined {
  for (let at = path; ; at = dirname(at)) {
    if (existsSync(join(at, "package.json"))) return at;
    if (at === top || dirname(at) === at) return undefined;
  }
}

/**
 * Where a declaration's project is looked for from: the declaration's folder,
 * unless it sits in or below a generic folder of the package it is in, when
 * it is the highest such folder. Whatever is inside a package's `src/` is a
 * place in its code, never a project of its own
 * (`pele-dot-wiki/src/footballer/data` is pele-dot-wiki's). Only inside a
 * repository and a package, so a folder of projects called `src` names none.
 */
function startOf(path: string, top: string | undefined): string {
  if (top === undefined) return path;
  const pkg = nearestPackageOf(path, top);
  if (pkg === undefined) return path;
  let start = path;
  for (let at = path; at !== pkg && dirname(at) !== at; at = dirname(at)) if (isGeneric(slugOf(basename(at)))) start = at;
  // A generic folder that holds another app besides this one is a folder of apps: each keeps its own name (`src/kitchen`, `src/garden`).
  return start !== path && holdsAnotherApp(start, path) ? path : start;
}

/** Whether an `app.json` is a Graview document, read without trusting it. */
function isGraviewDocument(file: string): boolean {
  try {
    if (!existsSync(file) || statSync(file).size > 4 * 1024 * 1024) return false;
    return (JSON.parse(readFileSync(file, "utf8")) as { format?: unknown }).format === "graview-document";
  } catch {
    return false;
  }
}

/** The most folders `holdsAnotherApp` reads: past it, the folder is taken to hold another app, and nothing is hoisted. */
const LOOKED_AT_MOST = 400;

/**
 * Whether `folder` holds a Graview declaration (an `app.json` that is a
 * Graview document, or `src/domain/app.ts`) in any folder but `mine`, looked
 * for four folders deep and in at most `LOOKED_AT_MOST` folders.
 */
function holdsAnotherApp(folder: string, mine: string): boolean {
  let looked = 0;
  const walk = (at: string, depth: number): boolean => {
    if (++looked > LOOKED_AT_MOST) return true;
    if (at !== mine && (isGraviewDocument(join(at, "app.json")) || existsSync(join(at, "src", "domain", "app.ts")))) return true;
    if (depth === 0) return false;
    let names: string[];
    try {
      names = readdirSync(at, { withFileTypes: true })
        .filter((one) => one.isDirectory() && !one.name.startsWith(".") && one.name !== "node_modules")
        .map((one) => one.name);
    } catch {
      return false;
    }
    return names.some((name) => {
      const inner = join(at, name);
      return inner !== mine && walk(inner, depth - 1);
    });
  };
  return walk(folder, 4);
}

/**
 * THE PROJECT AN APP'S FOLDER BELONGS TO, which names the app: a declaration
 * in `src/domain`, `app/` or `src/<word>/data` is the project's, not a
 * project called `domain`, `app` or `data`, and one in `<name>/graview` is
 * `<name>`. Its package is the nearest folder up from where it is looked for
 * from (`startOf`) that holds a package.json, looked for only up through
 * folders with a generic name and no higher than the repository's top; its
 * root is that package's folder, or, when that folder's name is generic, the
 * first folder above it whose name is neither generic nor a folder of
 * projects, no higher than the repository's top (`homeflow-graview/app` →
 * `homeflow-graview`, `mono/apps/web` → `mono`).
 */
export function projectOf(path: string): { readonly root: string; readonly packageName?: string } {
  const top = repositoryTopOf(path);
  const start = startOf(path, top);
  let pkg: string | undefined;
  for (let at = start; ; at = dirname(at)) {
    if (existsSync(join(at, "package.json"))) {
      pkg = at;
      break;
    }
    if (at === top || !isGeneric(slugOf(basename(at))) || dirname(at) === at) break;
  }
  const packageName = pkg !== undefined ? packageNameIn(pkg) : undefined;
  const from = pkg ?? start;
  let root = from;
  // Up past a generic folder, and past a folder of projects only once a generic one was climbed (`mono/apps/web` is mono's, `mono/apps/kitchen` is kitchen).
  const climbs = (at: string) => isGeneric(slugOf(basename(at))) || (top !== undefined && at !== from && COLLECTION_FOLDERS.has(slugOf(basename(at))));
  while (climbs(root) && root !== top && dirname(root) !== root) root = dirname(root);
  return { root, ...(packageName !== undefined ? { packageName } : {}) };
}

/**
 * THE FOLDER AN APP IS SHOWN BY when a person asks to see apps by folder: the
 * name of its project's folder (`projectOf`), never the folder its
 * declaration happens to sit in (`homeflow-graview/app` is homeflow-graview).
 * Only shown: an address is never made from it here.
 */
export function folderNameOf(path: string, now = Date.now()): string {
  const kept = folderNames.get(path);
  if (kept && now - kept.at < FOLDER_NAME_KEPT_MS) return kept.name;
  const name = basename(projectOf(path).root);
  folderNames.set(path, { name, at: now });
  return name;
}

/** How long a folder's name is kept before it is read again: every list and describe asks, and a project's folders seldom move. */
const FOLDER_NAME_KEPT_MS = 60_000;
const folderNames = new Map<string, { readonly name: string; readonly at: number }>();

/**
 * The address a folder is given when its app declares none: `@<space>/<app>`.
 * The app is named by its project (see `projectOf`): the package.json's name
 * when it says one that is not generic, else the project's folder, a
 * `-graview` suffix taken off either, else the app's own name. The space is
 * as said, else the git remote's owner, else the name of the folder the
 * project sits in, else `local`.
 */
export function folderAddress(path: string, name: string, space?: string): { readonly address: AppAddress; readonly space: string } | undefined {
  const project = projectOf(path);
  const spaceSlug = slugOf(space ?? remoteOwner(project.root) ?? basename(dirname(project.root))) || (space === undefined ? "local" : "");
  const candidates = [project.packageName, basename(project.root), name].filter((one): one is string => one !== undefined).map(appPartOf);
  const app = candidates.find((one) => !isGeneric(one)) ?? candidates.find((one) => one !== "") ?? "";
  return spaceSlug && app ? { address: formatAddress(spaceSlug, app), space: spaceSlug } : undefined;
}

export interface AddOptions {
  /** The space for an app that declares no address. The git remote's owner, else the name of the folder its project sits in, when unsaid. */
  readonly space?: string;
  /** Register a folder whose history is not shared as another checkout of the same app (a copy). */
  readonly sameApp?: boolean;
  readonly as?: string;
  readonly roles?: readonly string[];
  /** The root commits of each checkout already registered, by folder: what decides "the same app". */
  readonly rootsOf?: (path: string) => readonly string[] | undefined;
  readonly now?: string;
}

export type Added = { readonly registry: Registry; readonly address: AppAddress; readonly said: string; readonly declared: boolean } | { readonly refused: string };

/**
 * ADDS A CHECKOUT. Its declared address keys it; an app that declares none
 * is given `@<space>/<project>` (`folderAddress`), marked undeclared, and told the line to add.
 * A second checkout of an address already here is added beside the first
 * when the two share git history (or `sameApp` says it is a copy), the
 * first staying current; without shared history it is refused, since two
 * apps cannot hold one address. A folder already registered is updated.
 */
export function addCheckout(registry: Registry, checkout: Checkout, options: AddOptions = {}): Added {
  const now = options.now ?? new Date().toISOString();
  let address: AppAddress;
  let declared: boolean;
  if (checkout.declared !== undefined) {
    const parsed = parseAddress(checkout.declared);
    if (!parsed) {
      const suggestion = suggestedAddress(checkout.declared);
      return { refused: `${checkout.path} declares the address ${JSON.stringify(checkout.declared)}, which is not @<space>/<app> in lower-case letters, digits and dashes${suggestion ? `; try ${suggestion}` : ""}.` };
    }
    address = parsed.address;
    declared = true;
  } else {
    const made = folderAddress(checkout.path, checkout.name, options.space);
    if (!made) return { refused: `${checkout.path} declares no address, and none could be made from its folder: say one with --space.` };
    address = made.address;
    declared = false;
  }
  const entry: RegisteredCheckout = { path: checkout.path, entry: checkout.entry, data: checkout.data, added: now };
  const apps: Record<AppAddress, RegisteredApp> = { ...registry.apps };
  const seat = options.as !== undefined || options.roles !== undefined ? { as: { ...(options.as !== undefined ? { id: options.as } : {}), ...(options.roles !== undefined ? { roles: [...options.roles] } : {}) } } : {};
  // A folder registered before, under this address or another (its declaration changed): updated in place, or moved.
  const before = addressOfPath(registry, checkout.path);
  if (before !== undefined && before !== address) {
    const left = apps[before]!.checkouts.filter((one) => one.path !== checkout.path);
    if (left.length === 0) delete apps[before];
    else apps[before] = { ...apps[before]!, checkouts: left.some((one) => one.current) ? left : [{ ...left[0]!, current: true }, ...left.slice(1)] };
  }
  const there = apps[address];
  if (!there) {
    apps[address] = { checkouts: [{ ...entry, current: true }], declared, ...seat };
    return {
      registry: { ...registry, apps },
      address,
      declared,
      said: declared
        ? `Registered ${address} at ${checkout.path}.`
        : `Registered ${checkout.path} as ${address}. It declares no address; add "address": "${address}" to its declaration so it is the same on every machine.`,
    };
  }
  const known = there.checkouts.find((one) => one.path === checkout.path);
  if (known) {
    apps[address] = { ...there, checkouts: there.checkouts.map((one) => (one.path === checkout.path ? { ...one, entry: entry.entry, data: entry.data } : one)), ...seat };
    return { registry: { ...registry, apps }, address, declared, said: `${address} is already registered at ${checkout.path}.` };
  }
  const first = there.checkouts.find((one) => one.current) ?? there.checkouts[0]!;
  const mine = checkout.git?.roots;
  const shared = there.checkouts.some((one) => sharesHistory(mine, options.rootsOf?.(one.path)));
  if (!shared && options.sameApp !== true) {
    return {
      refused:
        `${checkout.path} also declares ${address}, but shares no history with ${first.path}, so it looks like a different app. ` +
        `Give it its own address, or say --same-app if it is a copy.`,
    };
  }
  apps[address] = { ...there, checkouts: [...there.checkouts, entry], ...seat };
  const branch = checkout.git?.branch;
  return {
    registry: { ...registry, apps },
    address,
    declared,
    said:
      `${address} is already here at ${first.path}. Added ${checkout.path}${branch ? ` (${branch})` : ""} as another checkout; ${first.path} stays current. ` +
      `graview hub use ${checkout.path} switches.`,
  };
}

/** Removes an app by its address, or one checkout by its folder (the app with it, when it was the last). */
export function removeFrom(registry: Registry, target: string): { readonly registry: Registry; readonly said: string } | { readonly refused: string } {
  const apps: Record<AppAddress, RegisteredApp> = { ...registry.apps };
  const parsed = parseAddress(target);
  if (parsed) {
    if (!apps[parsed.address]) return { refused: `${parsed.address} is not registered with this hub.` };
    delete apps[parsed.address];
    return { registry: { ...registry, apps }, said: `Removed ${parsed.address} from the local hub. Its checkouts and data are untouched.` };
  }
  const real = realOf(target);
  const address = addressOfPath(registry, real);
  if (!address) return { refused: `${real} is not registered with this hub.` };
  const left = apps[address]!.checkouts.filter((one) => one.path !== real);
  if (left.length === 0) {
    delete apps[address];
    return { registry: { ...registry, apps }, said: `Removed ${address} (${real}) from the local hub. Its data is untouched.` };
  }
  apps[address] = { ...apps[address]!, checkouts: left.some((one) => one.current) ? left : [{ ...left[0]!, current: true }, ...left.slice(1)] };
  return { registry: { ...registry, apps }, said: `Removed the checkout ${real} of ${address}; ${(left.find((one) => one.current) ?? left[0]!).path} is current.` };
}

/** Makes a checkout the current one of its app. */
export function useCheckout(registry: Registry, path: string): { readonly registry: Registry; readonly said: string } | { readonly refused: string } {
  const real = realOf(path);
  const address = addressOfPath(registry, real);
  if (!address) return { refused: `${real} is not registered with this hub: graview hub add ${real} first.` };
  const apps: Record<AppAddress, RegisteredApp> = { ...registry.apps };
  apps[address] = { ...apps[address]!, checkouts: apps[address]!.checkouts.map(({ current: _current, ...one }) => (one.path === real ? { ...one, current: true as const } : one)) };
  return { registry: { ...registry, apps }, said: `${real} is now the current checkout of ${address}.` };
}
