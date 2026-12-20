/*
 * WHERE A PAGE KEEPS ITS COPY OF THE APP (Graview HQ
 * feature:f-page-keeps-its-copy, part 3).
 *
 * A served store's page keeps what its seat was last served — the graph,
 * the log tail, which long text it still holds back — in the browser's
 * IndexedDB, one entry per app and person, and opens on it again by asking
 * the server only for the ops since (`openRemote({ copy })`). The copy says
 * what it is of: the declaration version, the key of what the seat was
 * judged under, and where it ends. The page draws from it only once the
 * server's answer says it still holds; any other answer is the whole state,
 * and the copy is written over with it.
 *
 * A copy is kept for one person: the key the host gives (its app, say) is
 * joined to the seat's kind and id, so a second person on the same browser
 * never opens on the first one's copy, whatever the host's key. A host drops
 * every copy when its person signs out (`forget`). Never localStorage: an
 * app is far larger than it allows, and it blocks the page while it writes.
 */
import type { Principal } from "@graview/core";
import { indexedEntries, type IDBFactoryLike, type IndexedEntries } from "./indexed-entries.js";

/** Copies kept under keys: read, written (`null` drops one), and every one dropped at once. */
export interface KeptCopies {
  read(key: string): Promise<string | null>;
  write(key: string, value: string | null): Promise<void>;
  /** Drops every copy this browser keeps here: on sign-out, in any tab. A store opened before it, in any tab, keeps nothing again. */
  forget(): Promise<void>;
  /** Which sign-out the copies are kept since, as the database says it: a store that opened under another keeps nothing. */
  generation?(): Promise<string>;
}

/** The database a page's copies are kept in, apart from the browser adapter's own. */
export const KEPT_COPIES_DB = "graview-copies";

/**
 * THE PAGE'S COPIES IN INDEXEDDB: `indexedDB` in a page unless another is
 * handed (a test's fake). Answers `undefined` where there is none, and the
 * page then keeps no copy and opens as before.
 */
export function keptCopies(factory: IDBFactoryLike | undefined = (globalThis as { indexedDB?: IDBFactoryLike }).indexedDB, name: string = KEPT_COPIES_DB): KeptCopies | undefined {
  if (!factory) return undefined;
  return copiesIn(indexedEntries(factory, name));
}

/** Copies over any entries read and written a transaction at a time. */
export function copiesIn(entries: IndexedEntries): KeptCopies {
  return {
    read: async (key) => (key === GENERATION ? null : ((await entries.read([key]))[0] ?? null)),
    write: (key, value) => (key === GENERATION ? Promise.resolve() : entries.write(new Map([[key, value]]))),
    // The copies dropped and the new sign-out written in one transaction: no store reads the database between them. Kept in the database itself, so every tab's store reads it before it writes.
    forget: () => entries.clear(new Map([[GENERATION, fresh()]])),
    // Never "": a browser that never signed out has one written the first time a store opens.
    generation: async () => (entries.claim ? entries.claim(GENERATION, fresh()) : ((await entries.read([GENERATION]))[0] ?? "")),
  };
}

/** A sign-out nobody else has. */
const fresh = (): string => `${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}`;

/** The entry that says which sign-out the copies are kept since. */
const GENERATION = "\u0000generation";

/** The entry one person's copy of one app is kept under: the host's key and the seat, never only the host's key. */
export function copyKeyOf(key: string, principal: Principal): string {
  return `${key}\u0000${principal.kind}\u0000${principal.id ?? ""}`;
}
