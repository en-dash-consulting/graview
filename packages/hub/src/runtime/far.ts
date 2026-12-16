import type { AnySchema, MutationCall, Primitive, Principal, Store } from "@graview/core";
import { askLinks, FAR_BATCH, farMade, type FarMade } from "@graview/core/linked";
import { suggest, suggestions, withdrawSuggestion } from "@graview/core/tidying";
import type { FarActAnswer, FarApp, FarApps, FarOrigin, FarReached } from "@graview/tools/workflows";
import { admit, askWithin } from "./fan.js";
import { appFor, universeLinkedRecords } from "./linked.js";
import { isRefused, type AppAddress, type FarWrite, type FarWritten, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * A WORKFLOW'S STEP IN ANOTHER APP, OVER A HOST (HQ
 * feature:f-universe-host-carries-cross-app; `FarApps`,
 * `@graview/tools/workflows`). The run reaches the app at an address its
 * step names as the seat its host gives it (Cloud: the workflow app's owner,
 * as the host's own process, `via: "system"`), and the framework decides
 * what happens there:
 *
 *  - WHO MAY. An app the seat may not open, its own app, or none at that
 *    address is not reached: the runner says so by the address the step
 *    wrote, so a workflow learns nothing of an app its owner could not open.
 *    An app the seat may open but not change (`mayChange` refuses) is
 *    reached and denied: its records are not read and its acts are refused,
 *    in the host's sentence.
 *  - CONSENT THERE. An act is applied only where the seat consents there
 *    (`mayChange` says `apply`); elsewhere it waits in that app's Suggested
 *    tray for a person there. A dry run only previews.
 *  - SEEN THERE. Every act is said as "Workflow “<title>” in <source app>"
 *    (`workflow:<name>@<source>`), with the run's lineage, so that app's
 *    history and tray say where it came from.
 *  - THE PLAN. Each act in another app is a step of the run, previews too;
 *    past the plan's steps the act is refused in a sentence.
 *
 * The host carries the act to the far app's door (`UniverseHost.act`, which
 * a host holding the store answers with `actInApp`) and keeps what was
 * reached (`acted`) for the far apps' own pages.
 */

export interface FarRunOptions {
  /** The app the workflow runs in: never reached as another app, and named on every act it makes there. */
  readonly from: { readonly address: AppAddress; readonly id?: string; readonly name: string };
  /** The plan's bound on one run: the steps already taken, the most it allows, and the plan's name for the sentence past it. */
  readonly steps?: { readonly taken: number; readonly most: number; readonly plan: string };
}

/** What one act in another app came to, for that app's page of workflows that write there. */
export interface FarActed {
  readonly address: AppAddress;
  readonly id?: string;
  readonly as: "previewed" | "applied" | "suggested";
}

/** The sentence a far app says when its host could not be asked. */
const NOT_NOW = "it did not answer just now";
/** Why a far act's fate is unknown: the run stopped waiting, and the act carries its key, so it is made there at most once. */
const NOT_IN_TIME = "it did not answer in time, so it may yet be made there (once at most)";

/** `FarApps` over a host for one run, and what that run reached in other apps (`acted`). */
export function universeFarApps<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, options: FarRunOptions): FarApps & { readonly acted: () => readonly FarActed[] } {
  const reached = new Map<string, Promise<FarReached | undefined>>();
  const acted: FarActed[] = [];
  let acts = 0;
  // One draw per run's reach into other apps: each act's key is this, its step and its place, unguessable and never another run's.
  const nonce = drawnNonce();

  const reach = async (address: string): Promise<FarReached | undefined> => {
    const admitted = await admit(host, seat, "far");
    if (isRefused(admitted)) return { refused: admitted.refused };
    const app = await appFor(host, seat, address);
    // Not there, not open, or its own app: not reached (the runner says so, by the address).
    if (app === null || app.address === options.from.address || (app.id !== undefined && app.id === options.from.id)) return undefined;
    const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
    if (isRefused(principal)) return undefined;
    const got = await askWithin(host, seat, app, principal, { q: "acts", budget: admitted.limits.questionBudget }, admitted.limits.perAppMs);
    if (!("answer" in got)) throw new Error(NOT_NOW);
    const shape = got.answer;
    const may = host.mayChange ? await host.mayChange(seat, app.address, principal) : host.act ? "suggest" : ({ refused: "this host runs no act in another app" } satisfies Refused);
    if (isRefused(may)) {
      const sentence = may.refused;
      return { shape, read: async () => ({ denied: true as const }), act: async () => ({ as: "refused" as const, error: sentence }) } satisfies FarApp;
    }
    const reader = universeLinkedRecords(host, seat);
    return {
      shape,
      read: (kind, { limit }) => reader.find({ address, kinds: [kind], query: "", limit }, seat.person),
      async act(call): Promise<FarActAnswer> {
        // Each act in another app is a step of the run, previews too, so a dry run says what the plan would stop.
        acts += 1;
        if (options.steps && options.steps.taken + acts > options.steps.most) {
          return { as: "refused", error: `${options.steps.plan} runs at most ${options.steps.most} steps in one run, counting each act in another app, so “${call.act}” did not run there` };
        }
        if (!host.act) return { as: "refused", error: "this host runs no act in another app" };
        const as = call.as === "preview" || call.origin.dry ? "preview" : call.as === "apply" && may === "apply" ? "apply" : "suggest";
        const write: FarWrite = {
          // The step's own change key makes the same change one act in every run; without one, one key per act of this run. Either way the far door makes it at most once, however late or often it arrives.
          key: (await changeKey(options.from, seat.person.id, call)) ?? `${nonce}:${call.origin.step}:${acts}`,
          act: call.act,
          args: call.args,
          as,
          author: { id: `workflow:${call.origin.workflow}@${options.from.id ?? options.from.address}`, name: `Workflow “${call.origin.title}” in ${options.from.name}` },
          lineage: call.lineage,
          via: `workflow:${call.origin.workflow}`,
        };
        const control = new AbortController();
        const timer = setTimeout(() => control.abort(new Error("deadline")), Math.max(0, admitted.limits.perAppMs));
        let answer: FarWritten | Refused;
        try {
          answer = await Promise.race([
            host.act(seat, app.address, principal, write, control.signal),
            new Promise<never>((_, fail) => control.signal.addEventListener("abort", () => fail(control.signal.reason), { once: true })),
          ]);
        } catch {
          // Past the deadline, or lost on the way back: it may have been made there, so it is never said refused.
          return { as: "unknown", error: NOT_IN_TIME };
        } finally {
          clearTimeout(timer);
        }
        if (isRefused(answer)) return { as: "refused", error: answer.refused };
        if (answer.as === "applied" || answer.as === "previewed" || answer.as === "suggested") acted.push({ address: app.address, ...(app.id ? { id: app.id } : {}), as: answer.as });
        return answer;
      },
    } satisfies FarApp;
  };

  return {
    otherApp(address: string, _origin: FarOrigin) {
      let one = reached.get(address);
      if (!one) {
        // The runner says it in words: "<address> could not be reached: it did not answer just now".
        one = reach(address).catch(() => {
          throw new Error(NOT_NOW);
        });
        reached.set(address, one);
      }
      return one;
    },
    acted: () => [...acted],
  };
}

/** Twenty letters and digits no other run draws: what makes each far act's key its own, in any app, however its run was named. */
function drawnNonce(): string {
  const bytes = new Uint8Array(15);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(36).padStart(2, "0")).join("").slice(0, 20);
}

/**
 * THE KEY OF A STEP'S CHANGE IN ANOTHER APP, THE SAME IN EVERY RUN (Graview
 * HQ feature:f-far-act-made-once-everywhere): where the step says a key for
 * its change (`lineage.key`, an act step's `key`), the far act's key is drawn
 * from the source app, the person it runs for, the workflow, that key and
 * the act with its arguments, so a later run making the same change is the same act there,
 * made once; a different change under the same key is a new one. Undefined
 * where the step says no key.
 */
async function changeKey(from: FarRunOptions["from"], person: string | undefined, call: { readonly act: string; readonly args: Readonly<Record<string, unknown>>; readonly lineage: unknown; readonly origin: FarOrigin }): Promise<string | undefined> {
  const said = (call.lineage as { readonly key?: unknown } | undefined)?.key;
  if (typeof said !== "string" || said === "") return undefined;
  const text = JSON.stringify([from.id ?? from.address, person ?? null, call.origin.workflow, said, call.act, sortedArgs(call.args)]);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return `wf.${[...digest.slice(0, 20)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/** Arguments in one order however they were written, so the same change reads the same. */
const sortedArgs = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(sortedArgs) : typeof value === "object" && value !== null ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedArgs((value as Record<string, unknown>)[key])])) : value;

/** The batch a far act with this key is kept in there, or undefined for a key that is none. */
const keptBatch = (key: unknown): string | undefined => (typeof key === "string" && /^[A-Za-z0-9_.:-]{1,120}$/.test(key) ? `far:${key}` : undefined);

/** The records a change's primitives made and changed, each said only where there are some. */
function touched(primitives: readonly Primitive[]): { made?: string[]; changed?: string[] } {
  const made = new Set<string>();
  const changed = new Set<string>();
  for (const primitive of primitives) {
    if (primitive.op === "add-node") made.add(primitive.node.id);
    else if ((primitive.op === "patch-node" || primitive.op === "splice-text") && !made.has(primitive.id)) changed.add(primitive.id);
  }
  return { ...(made.size > 0 ? { made: [...made] } : {}), ...(changed.size > 0 ? { changed: [...changed] } : {}) };
}

/**
 * ONE FAR WRITE AT THE APP'S DOOR, WHERE THE STORE IS: run as `write.author`
 * — the workflow's system author on behalf of `seat`, so the store judges it
 * as no more than that seat may — previewed, applied or put in the Suggested
 * tray, with the run's lineage. What a host that holds the store answers
 * `UniverseHost.act` with; a host with its own door (a room that holds
 * writes, counts a plan's ops) keeps its own. Refused in the store's words.
 * Applied once per key: kept as the batch `far:<key>`, a write whose key
 * was already made here answers what it made then and makes nothing again.
 * The store's `refusesLinkTo` is awaited for every far record it links.
 */
export async function actInApp(store: Store<AnySchema>, seat: Principal, write: FarWrite): Promise<FarWritten> {
  if (seat.kind === "system" && !seat.onBehalfOf) return { as: "refused", error: "A workflow acts in another app on behalf of a person." };
  // A workflow's channel, a plan's (`plan:<id>`, Graview HQ feature:f-graverse-app-and-plans), or the Graverse's own; anything else is said as the system's.
  const via = (/^(?:workflow|plan):[A-Za-z0-9_:-]{1,80}$/.test(write.via) || write.via === "graverse" ? write.via : "system") as never;
  const author = { kind: "system", id: write.author.id.slice(0, 160), name: write.author.name.slice(0, 200), ...(seat.roles ? { roles: seat.roles } : {}), via, onBehalfOf: seat, automated: true } as unknown as Principal;
  const options = { author, via, lineage: write.lineage };
  if (write.undo !== undefined) return undoInApp(store, write.undo, write.as, options);
  const batch = keptBatch(write.key);
  if (write.as === "apply" && batch === undefined) return { as: "refused", error: "A change from another app carries its own key, so it is made once." };
  // Already made or suggested under this key (a late arrival, a retry, a later run of the same change): what it came to then, and nothing again.
  const made = batch !== undefined && write.as !== "preview" ? farMade(store, batch) : undefined;
  if (made) return madeAgain(store, made, batch!, options.author);
  const calls: MutationCall[] = [{ name: write.act, args: { ...write.args } }, ...(write.also ?? []).map((one) => ({ name: one.act, args: { ...one.args } }))];
  try {
    const preview = store.previewAll(calls, options);
    if (preview.ops.length === 0) return { as: "unchanged" };
    if (write.as === "preview") return { as: "previewed", ...touched(preview.primitives) };
    if (write.as === "suggest") {
      const op = suggest(store, calls, { ...options, ...(batch !== undefined ? { [FAR_BATCH]: batch } : {}) });
      // The batch only when it is this key's: the same change already waiting from another is theirs to withdraw, not this write's.
      return { as: "suggested", ...(op ? { op: op.id, ...(op.batch === batch ? { batch: op.batch } : {}) } : {}) };
    }
    const links = await askLinks(store, calls, options);
    // Made meanwhile under this key (the same write arrived twice at once): once.
    const meanwhile = farMade(store, batch!);
    if (meanwhile) return madeAgain(store, meanwhile, batch!, options.author);
    const result = store.applyAll(calls, { ...options, [FAR_BATCH]: batch!, links });
    return { as: "applied", ...touched(result.primitives), ...(result.ops[0] ? { op: result.ops[0].id } : {}), ...(result.batch ? { batch: result.batch } : {}) };
  } catch (error) {
    return { as: "refused", error: error instanceof Error ? error.message : String(error) };
  }
}

/** A key already made here, answered as it came to then — or refused, where it was made by another than this write's author for this seat. */
function madeAgain(store: Store<AnySchema>, made: FarMade, batch: string, author: Principal): FarWritten {
  if (made.author !== author.id || made.for !== author.onBehalfOf?.id) return { as: "refused", error: "That key is another change's: each change from another app carries a key of its own." };
  if (made.suggested) {
    if (made.ops.length === 0 || stillWaiting(store, made.op)) return { as: "suggested", op: made.op, batch };
    // Answered there since: accepted is applied (by the person who accepted it, so it is theirs to take back), else declined.
    const accepted = store.log.all().find((op) => (op.lineage as { readonly suggestion?: unknown } | undefined)?.suggestion === made.op);
    return accepted ? { as: "applied", op: accepted.id } : { as: "refused", error: "A person there declined it, or it was withdrawn." };
  }
  return { as: "applied", ...touched(made.ops.flatMap((op) => op.primitives)), op: made.op, batch };
}

/**
 * TAKES BACK WHAT THIS AUTHOR MADE HERE, as one change at the app's door:
 * only changes kept under a far key (`far:<key>`) that this same author
 * made for this same seat — a plan's own parts — each applied one undone,
 * each suggested one withdrawn from the Suggested tray. Anything else is
 * refused, as is one a later change rests on (in the store's words). A
 * preview keeps nothing.
 */
function undoInApp(store: Store<AnySchema>, batches: readonly string[], as: FarWrite["as"], options: { readonly author: Principal; readonly via: never; readonly lineage: FarWrite["lineage"] }): FarWritten {
  if (batches.length === 0) return { as: "unchanged" };
  try {
    if (as === "suggest") return { as: "refused", error: "A change is taken back here, never suggested." };
    const applied: string[] = [];
    const suggested: string[] = [];
    for (const batch of new Set(batches)) {
      const made = typeof batch === "string" && batch.startsWith("far:") ? farMade(store, batch) : undefined;
      if (!made || made.author !== options.author.id || made.for !== options.author.onBehalfOf?.id) return { as: "refused", error: "Only what this change itself made here is taken back by it." };
      if (made.ops.length === 0) return { as: "refused", error: "That change is too old to take back here: it is behind this app's history." };
      (made.suggested ? suggested : applied).push(batch);
    }
    // Each suggestion withdrawn from the tray, as who made it: every one must still wait, or nothing is taken back.
    const withdrawn = suggested.map((batch) => farMade(store, batch)!.op);
    for (const op of withdrawn) if (!stillWaiting(store, op)) return { as: "refused", error: "That suggestion is no longer waiting: a person there already accepted or declined it." };
    let undo = applied;
    if (applied.length > 0) {
      const may = store.mayUndo(applied, options.author);
      // Taken back already (a late arrival, a retry whose answer did not come): done, and nothing again.
      const already = !may.ok && may.check && !may.check.ok && may.check.reason === "missing";
      if (already) undo = [];
      else if (!may.ok) return { as: "refused", error: (may.check && !may.check.ok ? may.check.message : undefined) ?? String((may.refusal as { message?: unknown } | undefined)?.message ?? "This change cannot be taken back here.") };
    }
    if (as === "preview") {
      if (undo.length === 0) return { as: "previewed" };
      const preview = store.previewUndo(undo);
      if (!preview.ok) return { as: "refused", error: preview.check.ok ? "This change cannot be taken back on its own." : preview.check.message };
      return { as: "previewed", ...touched(preview.primitives) };
    }
    const undone = undo.length > 0 ? store.undo(undo, options) : undefined;
    const last = withdrawn.map((op) => withdrawSuggestion(store, op, options)).at(-1) ?? undone;
    return { as: "applied", ...touched(undone?.primitives ?? []), ...(last?.ops[0] ? { op: last.ops[0].id } : {}), ...(last?.batch ? { batch: last.batch } : {}) };
  } catch (error) {
    return { as: "refused", error: error instanceof Error ? error.message : String(error) };
  }
}

/** Whether a suggestion still waits in the tray: neither accepted, declined nor withdrawn. */
const stillWaiting = (store: Store<AnySchema>, op: string): boolean => suggestions(store).some((one) => one.id === op);
