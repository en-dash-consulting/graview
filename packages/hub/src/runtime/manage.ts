import type { AppAddress } from "./types.js";

/*
 * WHAT THE HUB SAYS OF THE APPS ON THIS MACHINE (Graview HQ
 * feature:f-hub-manages-its-apps): the apps registered with it and their
 * checkouts, a folder looked at before it is added, and the apps a scan
 * found. Shapes only, so the Graverse page reads them as the hub writes them
 * and nothing here reaches a `node:` builtin.
 */

/** One checkout of a registered app, as the hub lists it. */
export interface ManagedCheckout {
  readonly path: string;
  readonly branch?: string;
  readonly current: boolean;
  /** Who holds its store now: a running serve or preview, or the hub itself. */
  readonly held?: string;
}

/** A registered app, as `GET /hub/apps` lists it. */
export interface ManagedApp {
  readonly address: AppAddress;
  readonly name: string;
  /** The name of its project's folder, for a page that shows apps by folder: only shown, never an address. */
  readonly folder?: string;
  readonly declared: boolean;
  readonly state: string;
  readonly said?: string;
  readonly checkouts: readonly ManagedCheckout[];
}

/**
 * A FOLDER, LOOKED AT BEFORE IT IS ADDED: what it holds and the address it
 * would land at, read from its manifests alone (its `package.json`, its
 * `app.json`, and the declaration's text), never by running it.
 */
export interface FolderLook {
  /** The folder, real and absolute. */
  readonly path: string;
  /** `code` for an app declared in TypeScript, `document` for one declared as JSON. */
  readonly kind: "code" | "document";
  /** The address it lands at when added; for a folder registered already, the address the hub keeps it under. */
  readonly address: AppAddress;
  /** Whether the declaration says that address; false when the hub makes it from the folder. */
  readonly declared: boolean;
  /** For an app that declares no address: the space it lands in, which a person may choose. */
  readonly space?: string;
  /** The app's name, when its manifest or document says one. */
  readonly name?: string;
  /** The name of its project's folder, for a page that shows apps by folder: only shown, never an address. */
  readonly folder?: string;
  /** Whether an app in code is built: one that is not is added at the address its folder gives. */
  readonly built: boolean;
  /** The address it is registered under already, when it is. */
  readonly registered?: AppAddress;
  /** Another app already at this address, by its current checkout: this folder is added beside it. */
  readonly beside?: { readonly address: AppAddress; readonly path: string; readonly sharesHistory: boolean };
  /** What adding it does, in a sentence. */
  readonly said: string;
  /**
   * In a scan, the app this folder is one checkout of: the same for every
   * `found` event of it, so a later event (another checkout found) replaces
   * the earlier one rather than adding a second app.
   */
  readonly group?: string;
  /** Whether this folder is a linked git worktree rather than a repository's own checkout. */
  readonly worktree?: boolean;
  /** The branch its checkout is on, read from git's own files. */
  readonly branch?: string;
  /** Why it looks like a scratch copy (a walk's, a batch's, a temporary folder's): said quietly, never hidden. */
  readonly scratch?: string;
  /** The other checkouts of the same app a scan found: other worktrees or clones of one repository (shared history), at the same place in it. */
  readonly checkouts?: readonly FoundCheckout[];
}

/** Another checkout of an app a scan found. */
export interface FoundCheckout {
  readonly path: string;
  readonly worktree: boolean;
  readonly branch?: string;
  readonly registered?: AppAddress;
  readonly scratch?: string;
}

/** What a scan says as it walks: where it looks, how far it got, each app it finds, and how it ended. */
export type ScanEvent =
  | { readonly type: "looking"; readonly roots: readonly string[]; readonly depth: number }
  | { readonly type: "progress"; readonly folders: number; readonly at: string }
  /** An app found, or found again in another checkout: an event whose `app.group` was said before replaces that app. */
  | { readonly type: "found"; readonly app: FolderLook }
  | { readonly type: "refused"; readonly root: string; readonly said: string }
  | {
      readonly type: "done";
      readonly folders: number;
      /** The apps found, each counted once however many checkouts of it there are. */
      readonly found: number;
      /** The checkouts beside them: other worktrees and clones of an app counted once. */
      readonly checkouts?: number;
      /** Why it ended before it had looked everywhere: its time, its folders, or a person's cancel. */
      readonly stopped?: "time" | "folders" | "canceled";
      readonly said: string;
    };
