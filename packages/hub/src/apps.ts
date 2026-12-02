import type { AppAddress } from "./address.js";
import { holderOf, readCheckout, stateOf, type AppState, type Checkout, type GitFacts } from "./checkout.js";
import { folderNameOf, type RegisteredApp, type RegisteredCheckout, type Registry } from "./registry.js";

/*
 * THE APPS AS THE HUB LISTS THEM: each registered address with its state,
 * the checkout that is read, and the others beside it.
 */

export interface ListedCheckout {
  readonly path: string;
  readonly entry: string;
  readonly data: string;
  readonly branch?: string;
  readonly current: boolean;
  /** Who holds its store now: a running serve or preview, or the hub itself. */
  readonly held?: string;
}

export interface ListedApp {
  readonly address: AppAddress;
  readonly name: string;
  /** The name of its current checkout's project folder, for a page that shows apps by folder: only shown, never an address. */
  readonly folder: string;
  readonly declared: boolean;
  /** Where it opens on the hub. */
  readonly url: string;
  /** Its own tools on the hub, as `graview mcp` gives them. */
  readonly mcp: string;
  readonly state: AppState;
  readonly said?: string;
  readonly checkouts: readonly ListedCheckout[];
  readonly git?: Pick<GitFacts, "repo" | "remote" | "uncommitted" | "lastCommit">;
}

/** The path an app opens at on the hub: `/@neumo/pricing/`. */
export const hubPathOf = (address: AppAddress): string => `/${address}/`;

/**
 * THE CURRENT CHECKOUT: the one a running serve or preview holds, else the
 * one chosen with `use` (or the first added).
 */
export function currentOf(app: RegisteredApp): RegisteredCheckout {
  const held = app.checkouts.find((checkout) => {
    const holder = holderOf(checkout);
    return holder !== null && (holder.command === "serve" || holder.command === "preview");
  });
  return held ?? app.checkouts.find((checkout) => checkout.current) ?? app.checkouts[0]!;
}

/** The current checkout of an app, read. */
export async function currentCheckout(app: RegisteredApp): Promise<Checkout> {
  const current = currentOf(app);
  return readCheckout(current.path, { entry: current.entry, data: current.data });
}

/** Every registered app, with its state and checkouts, in address order. */
export async function listApps(registry: Registry): Promise<ListedApp[]> {
  const listed: ListedApp[] = [];
  for (const address of (Object.keys(registry.apps) as AppAddress[]).sort()) {
    const app = registry.apps[address]!;
    const current = currentOf(app);
    let read: Checkout | undefined;
    let problem: string | undefined;
    try {
      read = await readCheckout(current.path, { entry: current.entry, data: current.data });
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    const state = read ? stateOf(read) : { state: "unreadable" as const, said: problem ?? `${current.path} could not be read.` };
    const checkouts = await Promise.all(
      app.checkouts.map(async (checkout) => {
        const holder = holderOf(checkout);
        const branch = checkout.path === current.path ? read?.git?.branch : await readCheckout(checkout.path, { entry: checkout.entry, data: checkout.data }).then((one) => one.git?.branch, () => undefined);
        return { path: checkout.path, entry: checkout.entry, data: checkout.data, ...(branch ? { branch } : {}), current: checkout.path === current.path, ...(holder ? { held: holder.command } : {}) };
      }),
    );
    listed.push({
      address,
      name: read?.name ?? address,
      folder: folderNameOf(current.path),
      declared: app.declared,
      url: hubPathOf(address),
      mcp: `${hubPathOf(address)}mcp`,
      state: state.state,
      ...(state.said ? { said: state.said } : {}),
      checkouts,
      ...(read?.git ? { git: { repo: read.git.repo, remote: read.git.remote, uncommitted: read.git.uncommitted, ...(read.git.lastCommit ? { lastCommit: read.git.lastCommit } : {}) } } : {}),
    });
  }
  return listed;
}

/** An app's line in `list` and `status`. */
export function sayApp(app: ListedApp): string {
  const others = app.checkouts.filter((checkout) => !checkout.current);
  const current = app.checkouts.find((checkout) => checkout.current)!;
  return (
    `  ${app.address}  ${app.name} — ${app.state === "ready" ? "ready" : app.said ?? app.state}\n` +
    `    ${current.path}${current.branch ? ` (${current.branch})` : ""}${current.held ? `, held by a ${current.held}` : ""}${others.length > 0 ? ", current" : ""}\n` +
    others.map((checkout) => `    ${checkout.path}${checkout.branch ? ` (${checkout.branch})` : ""}${checkout.held ? `, held by a ${checkout.held}` : ""}\n`).join("")
  );
}
