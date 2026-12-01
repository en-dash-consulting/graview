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
  /** The address it lands at when added. */
  readonly address: AppAddress;
  /** Whether the declaration says that address; false when the hub makes it from the folder. */
  readonly declared: boolean;
  /** For an app that declares no address: the space it lands in, which a person may choose. */
  readonly space?: string;
  /** The app's name, when its manifest or document says one. */
  readonly name?: string;
  /** Whether an app in code is built: one that is not is added at the address its folder gives. */
  readonly built: boolean;
  /** The address it is registered under already, when it is. */
  readonly registered?: AppAddress;
  /** Another app already at this address, by its current checkout: this folder is added beside it. */
  readonly beside?: { readonly address: AppAddress; readonly path: string; readonly sharesHistory: boolean };
  /** What adding it does, in a sentence. */
  readonly said: string;
}

/** What a scan says as it walks: where it looks, how far it got, each app it finds, and how it ended. */
export type ScanEvent =
  | { readonly type: "looking"; readonly roots: readonly string[]; readonly depth: number }
  | { readonly type: "progress"; readonly folders: number; readonly at: string }
  | { readonly type: "found"; readonly app: FolderLook }
  | { readonly type: "refused"; readonly root: string; readonly said: string }
  | {
      readonly type: "done";
      readonly folders: number;
      readonly found: number;
      /** Why it ended before it had looked everywhere: its time, its folders, or a person's cancel. */
      readonly stopped?: "time" | "folders" | "canceled";
      readonly said: string;
    };
