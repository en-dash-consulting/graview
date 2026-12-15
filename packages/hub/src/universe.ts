import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { unseatedSnapshot, type AnySchema, type GraviewApp, type PersistenceAdapter, type Principal, type Store } from "@graview/core";
import { readSnapshot } from "@graview/core/snapshot";
import { createFileAdapter, openStore, previewPrincipal, scopeDirectory, seatHeaders, SERVE_KEY, type GraphSnapshot } from "@graview/ship";
import { parseAddress, type AppAddress } from "./address.js";
import { currentOf, hubPathOf } from "./apps.js";
import { hasStore, holderOf, readCheckout, stateOf, storeOf, type Checkout } from "./checkout.js";
import { folderNameOf, readRegistry, type RegisteredApp, type Registry } from "./registry.js";
import { askOverHttp } from "./runtime/http.js";
import { answerInApp } from "./runtime/in-app.js";
import { shapeOf, shapeRead, type AppShape } from "./runtime/shape.js";
import { LOCAL_LIMITS, type AppAnswerTo, type AppQuestion, type FarWrite, type FarWritten, type ReachedApp, type Refused, type UniverseHost, type UniverseLimits, type UniverseSeat } from "./runtime/types.js";
import { graverseAt } from "./graverse-app.js";

/*
 * THE UNIVERSE ON THIS MACHINE (FR-244 over FR-242): `UniverseHost` over the
 * hub's registry. Every app registered is in reach, since one person keeps
 * them all; the seat in each is the one the registry names for it (`--as`,
 * `--roles`), else the registry's person with every role the app declares;
 * each app's shape is kept under Graview's folder, by the hash of the
 * declaration it was built from; and a question reaches an app's store where
 * it is: the hub's own server for an app the hub holds, the `serve` or
 * `preview` that holds it (over its `POST /graview/universe`, as the seat),
 * or, when nobody holds it, the store read here, never written and never held.
 */

/** Where one app's store answers a question now. */
export type AnswersAt =
  | { readonly at: "here"; readonly store: Store<AnySchema>; readonly app: GraviewApp<AnySchema>; readonly live: boolean }
  | { readonly at: "server"; readonly url: string; readonly key?: string }
  | Refused;

export interface LocalUniverseOptions {
  /** Graview's folder: the registry is its `hub.json`, the kept shapes are under `hub/shapes/`. */
  readonly home: string;
  /** Limits other than the local ones (a test's slow app). */
  readonly limits?: Partial<UniverseLimits>;
  /**
   * Where an app the hub's server knows of answers: one it serves itself, or
   * one held by a `serve` or `preview` that told the hub where it answers. A
   * refusal for one held by a server that never said; undefined when nobody
   * holds it, and it is read here.
   */
  readonly answersAt?: (address: AppAddress, checkout: Checkout) => AnswersAt | undefined | Promise<AnswersAt | undefined>;
  /** How a question is carried to a server; `fetch` when unsaid. */
  readonly fetch?: typeof fetch;
  /** The app's today, for a test; each app's own clock when unsaid. */
  readonly today?: string;
  /**
   * WHERE AN ACT IN AN APP IS RUN (a plan's part, what the Graverse keeps):
   * the hub's server opens the app and runs it at its door (`actInApp`), as
   * the seat the registry names there. Without it, nothing is written
   * across apps here.
   */
  readonly act?: (address: AppAddress, principal: Principal, write: FarWrite) => Promise<FarWritten | Refused>;
}

/** The person the hub's registry sits everyone as. */
export const hubPerson = (registry: Registry): Principal => ({ kind: "human", id: registry.person.id, name: registry.person.name });

/** The seat one registered app gives the hub's person: the registry's `as`, else every role the app declares. */
export function seatInApp(registry: Registry, registered: RegisteredApp | undefined, app: GraviewApp<AnySchema>): Principal {
  const as = registered?.as;
  const seat = previewPrincipal(app, { as: as?.id ?? registry.person.id, ...(as?.roles ? { roles: as.roles } : {}) });
  return { ...seat, name: registry.person.name };
}

/** A file adapter that reads and never writes: the store of an app nobody holds, read for one question. */
function readOnly(adapter: PersistenceAdapter<string>): PersistenceAdapter<string> {
  const quiet = async () => {};
  const reads = adapter as PersistenceAdapter<string> & { loadMeta?: (scope: string) => Promise<unknown>; loadJournal?: (scope: string) => Promise<unknown> };
  return {
    name: `${adapter.name} (read only)`,
    load: (scope) => adapter.load(scope),
    save: quiet,
    delete: quiet,
    ...(adapter.loadLog ? { loadLog: (scope: string) => adapter.loadLog!(scope) } : {}),
    appendOps: quiet,
    ...(adapter.loadEpochs ? { loadEpochs: (scope: string) => adapter.loadEpochs!(scope) } : {}),
    saveEpochs: quiet,
    // Read as a writer would read them: the store's stamp (its format, its version, what was migrated) and a journal a writer left.
    ...(reads.loadMeta ? { loadMeta: (scope: string) => reads.loadMeta!(scope) } : {}),
    ...(reads.loadJournal ? { loadJournal: (scope: string) => reads.loadJournal!(scope) } : {}),
  } as PersistenceAdapter<string>;
}

const hashOf = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 16);

/** The newest write to an app's store, or its declaration's when it has none. */
function lastWrite(checkout: Checkout): string | undefined {
  const candidates: string[] = [];
  try {
    const folder = scopeDirectory(storeOf(checkout).data, checkout.name);
    for (const file of ["log.jsonl", "snapshot.json"]) candidates.push(join(folder, file));
  } catch {
    // A name the store cannot be kept under: no store.
  }
  candidates.push(resolve(checkout.path, checkout.entry));
  for (const file of candidates) {
    try {
      if (existsSync(file)) return statSync(file).mtime.toISOString();
    } catch {
      // Unreadable: the next.
    }
  }
  return undefined;
}

export class LocalUniverseHost implements UniverseHost {
  readonly limits: UniverseLimits;
  private readonly files: { readonly registry: string; readonly shapes: string };
  /**
   * Each checkout read once per declaration: by its path and the entry's
   * change time. An app in code is imported once per process, as Node keeps
   * a module, so one changed after the hub loaded it is read as it was until
   * the hub starts again; its kept shape is keyed by what was loaded.
   */
  private readonly checkouts = new Map<string, { readonly stamp: string; readonly checkout: Promise<Checkout> }>();

  constructor(private readonly options: LocalUniverseOptions) {
    this.limits = { ...LOCAL_LIMITS, ...options.limits };
    this.files = { registry: join(options.home, "hub.json"), shapes: join(options.home, "hub", "shapes") };
  }

  private registry(): Registry {
    return readRegistry(this.files.registry);
  }

  /** The current checkout of an app, read again only when its declaration changed. */
  private checkout(registered: RegisteredApp): Promise<Checkout> {
    const current = currentOf(registered);
    const entry = resolve(current.path, current.entry);
    let stamp = "absent";
    try {
      if (existsSync(entry)) stamp = String(statSync(entry).mtimeMs);
    } catch {
      // Unreadable: read again.
    }
    const at = `${current.path}\0${current.entry}\0${current.data}`;
    const kept = this.checkouts.get(at);
    if (kept && kept.stamp === stamp) return kept.checkout;
    const checkout = readCheckout(current.path, { entry: current.entry, data: current.data });
    this.checkouts.set(at, { stamp, checkout });
    checkout.catch(() => this.checkouts.delete(at));
    return checkout;
  }

  async admit(): Promise<{ readonly limits: UniverseLimits }> {
    // One person on their own machine: every call is admitted, held to the local limits.
    return { limits: this.limits };
  }

  async reach(): Promise<{ readonly apps: readonly ReachedApp[] }> {
    const registry = this.registry();
    const apps: ReachedApp[] = [];
    // A key that is no address (a registry edited by hand) is skipped: it names no app, and no file is kept for it.
    for (const address of (Object.keys(registry.apps) as AppAddress[]).filter((key) => parseAddress(key) !== null).sort()) {
      const registered = registry.apps[address]!;
      const current = currentOf(registered);
      let checkout: Checkout | undefined;
      let problem: string | undefined;
      try {
        checkout = await this.checkout(registered);
      } catch (error) {
        problem = error instanceof Error ? error.message : String(error);
      }
      const state = checkout ? stateOf(checkout) : { state: "unreadable" as const, said: problem ?? `${current.path} could not be read.` };
      const recent = checkout ? lastWrite(checkout) : undefined;
      apps.push({
        address,
        space: address.slice(1).split("/")[0]!,
        name: checkout?.name ?? address,
        url: hubPathOf(address),
        declared: checkout?.document ? hashOf(JSON.stringify(checkout.document)) : checkout?.app ? shapeOf(checkout.app).declared : "unbuilt",
        ...(recent ? { recent, changed: recent } : {}),
        state: state.state,
        ...(state.said ? { said: state.said } : {}),
        host: {
          kind: "local",
          folder: folderNameOf(current.path),
          checkouts: registered.checkouts.map((one) => {
            const holder = holderOf(one);
            return { path: one.path, current: one.path === current.path, ...(holder && (holder.command === "serve" || holder.command === "preview" || holder.command === "hub") ? { held: holder.command } : {}) };
          }),
          ...(checkout?.git ? { git: { repo: checkout.git.repo, remote: checkout.git.remote, uncommitted: checkout.git.uncommitted, ...(checkout.git.lastCommit ? { lastCommit: checkout.git.lastCommit } : {}) } } : {}),
        },
      });
    }
    return { apps };
  }

  /** The kept shapes: read from Graview's folder when built from this declaration, else built and kept. */
  async shapes(apps: readonly ReachedApp[]): Promise<ReadonlyMap<AppAddress, AppShape>> {
    const registry = this.registry();
    const shapes = new Map<AppAddress, AppShape>();
    let built = 0;
    for (const reached of apps) {
      const parsed = parseAddress(reached.address);
      if (!parsed) continue;
      const file = join(this.files.shapes, parsed.space, `${parsed.app}.json`);
      const kept = existsSync(file) ? shapeRead(readFileSync(file, "utf8")) : null;
      if (kept && kept.declared === reached.declared) {
        shapes.set(reached.address, kept);
        continue;
      }
      if (built >= this.limits.shapesBuiltPerCall) continue;
      const registered = registry.apps[reached.address];
      if (!registered) continue;
      const checkout = await this.checkout(registered).catch(() => undefined);
      if (!checkout?.app) continue;
      const shape = shapeOf(checkout.app, { ...(checkout.document ? { document: JSON.stringify(checkout.document) } : {}), declared: reached.declared });
      built++;
      shapes.set(reached.address, shape);
      try {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(`${file}.tmp`, `${JSON.stringify(shape)}\n`);
        renameSync(`${file}.tmp`, file);
      } catch {
        // Kept in memory for this call; built again on the next.
      }
    }
    return shapes;
  }

  /** The Graverse app in Graview's folder, made and registered the first time something is kept (Graview HQ feature:f-graverse-app-and-plans). */
  async graverse(_seat: UniverseSeat, asked: { readonly make: boolean }): Promise<AppAddress | Refused | null> {
    return graverseAt(this.options.home, this.files.registry, asked.make);
  }

  /** One person on their own machine consents to their own change: the seat the registry names in each app judges it there. */
  async mayChange(): Promise<"apply"> {
    return "apply";
  }

  async act(_seat: UniverseSeat, address: AppAddress, principal: Principal, write: FarWrite): Promise<FarWritten | Refused> {
    if (!this.registry().apps[address]) return { refused: `${address} is not registered with this hub.` };
    return this.options.act ? this.options.act(address, principal, write) : { refused: "This hub runs no act in an app." };
  }

  async seatIn(seat: UniverseSeat, address: AppAddress): Promise<Principal | Refused> {
    const registry = this.registry();
    const registered = registry.apps[address];
    if (!registered) return { refused: `${address} is not registered with this hub.` };
    const checkout = await this.checkout(registered).catch(() => undefined);
    if (!checkout?.app) return { refused: `${address}: ${checkout ? (stateOf(checkout).said ?? "its declaration could not be read") : "its checkout could not be read"}` };
    const person = seatInApp(registry, registered, checkout.app as GraviewApp<AnySchema>);
    // An agent asks for the person, and is judged as both.
    return seat.agent ? { ...seat.agent, ...(person.roles ? { roles: person.roles } : {}), onBehalfOf: person } : person;
  }

  async ask<Q extends AppQuestion>(_seat: UniverseSeat, address: AppAddress, principal: Principal, question: Q, signal: AbortSignal): Promise<AppAnswerTo<Q> | Refused> {
    const registered = this.registry().apps[address];
    if (!registered) return { refused: `${address} is not registered with this hub.` };
    const checkout = await this.checkout(registered);
    if (!checkout.app) return { refused: `${address}: ${stateOf(checkout).said ?? "its declaration could not be read"}` };
    const told = await this.options.answersAt?.(address, checkout);
    const today = this.options.today ? { today: this.options.today } : {};
    if (told && "refused" in told) return told;
    if (told?.at === "here") return answerInApp(told.store, told.app as GraviewApp, principal, question, { ...today, store: told.live ? "live" : "seed-only" });
    if (told?.at === "server") {
      return askOverHttp(told.url, question, { headers: { ...seatHeaders(principal), ...(told.key !== undefined ? { [SERVE_KEY.header]: told.key } : {}) }, signal, ...(this.options.fetch ? { fetch: this.options.fetch } : {}) });
    }
    const holder = holderOf(checkout);
    if (holder && holder.pid !== process.pid) {
      // A store another process holds is read only through that process, never a second reader beside its writer.
      return { refused: `${address} is held by a ${holder.command}${holder.url ? ` on ${holder.url}` : ""} that has not told this hub where it answers; choose Register with local hub in its page, or start graview serve with --hub.` };
    }
    const live = hasStore(checkout, checkout.name);
    const seed = checkout.seed && !live ? (unseatedSnapshot(readSnapshot(readFileSync(resolve(checkout.path, checkout.seed), "utf8")).snapshot as GraphSnapshot) as GraphSnapshot) : undefined;
    // Opened for this one question and closed after it: no clock ticking behind it, nothing kept.
    const opened = await openStore({ app: checkout.app as GraviewApp<AnySchema>, adapter: readOnly(createFileAdapter(storeOf(checkout).data) as PersistenceAdapter<string>) as never, ...(seed ? { seed } : {}), tick: false, onPersistError: () => {} });
    try {
      if (signal.aborted) return { refused: `${address} took too long to open.` };
      return answerInApp(opened.store as Store<AnySchema>, checkout.app as GraviewApp, principal, question, { ...today, store: live ? "live" : "seed-only" });
    } finally {
      opened.close();
    }
  }
}
