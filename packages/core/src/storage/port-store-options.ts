import type { AnySchema } from "../schema/schema.js";
import type { StoreOptions } from "../store.js";
import { talkedParts } from "../rooms/talk.js";

/*
 * WHAT OF A STORE'S OPTIONS AN APP SERVED THROUGH ITS PORT TAKES (Graview HQ
 * feature:f-port-store-options). An act on the port runs on a `Store` the
 * size of its working set (`PortStore.storeOver`), so every option a host
 * hands the memory store reaches that store too. Each option is named
 * below, once, as one of three:
 *
 *   - "passed": handed to every store an act runs on, as the host gave it;
 *   - "the port's": what the port itself says — the app's declaration, the
 *     working set, the log and its horizon — never a host's to hand in;
 *   - "judged by the port": taken from the host and held by the port itself
 *     against the whole app, never handed to a store an act runs on, which
 *     holds only the act's working set;
 *   - "refused": an option the port cannot honor yet, refused when it is
 *     handed, so nothing it guards is let go of without a word.
 *
 * The map is typed over every key of `StoreOptions`: a field added to the
 * store and named nowhere here fails the build, and a test hands each one
 * the port passes and finds it on the store an act runs on.
 */
export type StoreOptionRoute = "passed" | "the port's" | "judged by the port" | "refused";

export const STORE_OPTION_ROUTES = {
  schema: "the port's",
  mutations: "the port's",
  invariants: "the port's",
  policy: "the port's",
  snapshot: "the port's",
  // A port keeps every value whole: nothing it opens on is a preview.
  deferred: "the port's",
  log: "the port's",
  epochs: "the port's",
  horizon: "the port's",
  // A store of the past is `pastOf`'s, never one an act runs on.
  past: "the port's",
  ids: "passed",
  batchIds: "passed",
  now: "passed",
  sightClock: "passed",
  validate: "passed",
  invariantOptions: "passed",
  fanOut: "passed",
  timeZone: "passed",
  appTimeZone: "passed",
  publishing: "passed",
  tidying: "passed",
  workflows: "passed",
  seatNow: "passed",
  votes: "passed",
  authorsApartKey: "passed",
  knownSeats: "passed",
  modules: "passed",
  enabledModules: "passed",
  chat: "passed",
  readOnly: "passed",
  talk: "passed",
  mayAttach: "passed",
  seatMarks: "passed",
  refusesLinkTo: "passed",
  // A page's own store's alone, and a port's store is served to others.
  hostLinksJudgedByServer: "refused",
  intelligence: "passed",
  principal: "passed",
  pastEvery: "passed",
  // Held against the whole app, from the totals the port keeps (`PortStore.written`): an act's working set is not the app.
  limits: "judged by the port",
} as const satisfies { readonly [K in keyof StoreOptions<AnySchema>]-?: StoreOptionRoute };

/** The store options a host may hand a port: every one the port passes, or refuses with a sentence. */
export type PortStoreOptionsPassed<S extends AnySchema> = Omit<StoreOptions<S>, { [K in keyof StoreOptions<S>]-?: (typeof STORE_OPTION_ROUTES)[K] extends "the port's" ? K : never }[keyof StoreOptions<S>]>;

const PASSED = (Object.keys(STORE_OPTION_ROUTES) as (keyof StoreOptions<AnySchema>)[]).filter((key) => STORE_OPTION_ROUTES[key] === "passed");

/** The options a host handed the port that every store an act runs on is opened with. */
export function passedStoreOptions<S extends AnySchema>(options: Partial<StoreOptions<S>>): Partial<StoreOptions<S>> {
  const passed: Record<string, unknown> = {};
  for (const key of PASSED) if (options[key] !== undefined) passed[key] = options[key];
  return passed as Partial<StoreOptions<S>>;
}

/** Why the port refuses an option it was handed, or nothing. */
export function refusedStoreOption(options: { readonly hostLinksJudgedByServer?: boolean }): string | undefined {
  if (options.hostLinksJudgedByServer === true) return "hostLinksJudgedByServer is a page's own store's, and an app served through its port is served to others: a link to the host's records is judged here as on any server.";
  return undefined;
}

/** The app as the port serves it: the host's rooms folded in where it supplied talk, as the memory store folds them (`talkedParts`). */
export function talkedApp<A extends { readonly schema: AnySchema; readonly mutations?: unknown; readonly policy?: unknown }>(app: A, talk: StoreOptions<AnySchema>["talk"]): A {
  if (talk === undefined || talk === false) return app;
  const folded = talkedParts({ schema: app.schema, ...(app.mutations ? { mutations: app.mutations as never } : {}), ...(app.policy ? { policy: app.policy as never } : {}), talk });
  return { ...app, schema: folded.schema, ...(folded.mutations ? { mutations: folded.mutations } : {}), ...(folded.policy ? { policy: folded.policy } : {}) };
}
