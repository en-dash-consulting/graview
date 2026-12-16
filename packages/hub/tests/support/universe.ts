import "@graview/core/field-sight";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { actInApp } from "../../src/runtime/far.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import { shapeOf, type AppShape } from "../../src/runtime/shape.js";
import { LOCAL_LIMITS, type AppAddress, type CloudFacts, type FarWrite, type LinkedNotice, type Linker, type LocalFacts, type AppQuestion, type ReachedApp, type Refused, type TieBroken, type UniverseHost, type UniverseLimits, type UniverseSeat } from "../../src/runtime/types.js";

/*
 * A UNIVERSE HELD IN ONE PROCESS, for the tests: each app compiled from its
 * document, its store made from its seed, its shape built by `shapeOf`, and
 * every question answered by `answerInApp` as the principal the host names.
 * What the host does is recorded, so a test can say what was asked and when.
 */

export interface HeldApp {
  readonly address: AppAddress;
  readonly app: GraviewApp;
  readonly store: Store<AnySchema>;
  readonly name?: string;
  readonly recent?: string;
  readonly state?: ReachedApp["state"];
  readonly said?: string;
  /** Milliseconds the app takes to answer. */
  readonly delay?: number;
  /** The seat this app gives a person, or its refusal. */
  readonly seat?: (person: Principal) => Principal | Refused;
  readonly noShape?: boolean;
  /** What only the host knows of it; a local checkout when unsaid. */
  readonly facts?: LocalFacts | CloudFacts;
  /** Left out of `reach` (a public app opened by its link, an app of another workspace): found only by `appAt`. */
  readonly unlisted?: boolean;
  /** Whether the seat may change it, for a workflow's step there; `suggest` when unsaid. */
  readonly mayChange?: (person: Principal) => "apply" | "suggest" | Refused;
}

export function compiled(document: Record<string, unknown>): GraviewApp {
  const c = compileDocumentWithoutCheck(document);
  if (!c.ok) throw new Error(JSON.stringify(c.findings));
  return c.app as GraviewApp;
}

export function held(address: AppAddress, document: Record<string, unknown>, seed: { nodes: unknown[]; edges: unknown[] }, extra: Partial<HeldApp> = {}): HeldApp {
  const app = compiled(document);
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    ...(app.policy ? { policy: app.policy } : {}),
    ...(app.brand?.timeZone ? { timeZone: app.brand.timeZone } : {}),
    snapshot: seed as never,
  });
  return { address, app, store, ...extra };
}

export interface Recorded {
  readonly asked: { address: AppAddress; q: AppQuestion["q"]; at: number }[];
  /** Every question asked, whole, in the order asked. */
  readonly questions: AppQuestion[];
  readonly admitted: string[];
  maxAtOnce: number;
  readonly tieBreaks: { said: string; close: number; addresses: string[] }[];
  /** Every far write carried, by the host's address. */
  readonly writes: { address: AppAddress; write: FarWrite }[];
  /** Every notice handed a linking app. */
  readonly told: { linking: AppAddress; notice: LinkedNotice }[];
  /** How many times the Graverse app was made. */
  made: number;
}

export function host(
  apps: readonly HeldApp[],
  options: {
    readonly limits?: Partial<UniverseLimits>;
    readonly admit?: (seat: UniverseSeat, call: string) => Refused | null;
    readonly readOnly?: boolean;
    readonly tieBreak?: (said: string, close: readonly { app: { address: string; name: string } }[]) => TieBroken | Refused;
    readonly today?: string;
    /** Look apps up by address (`appAt`), unlisted ones too; reach alone when false. */
    readonly lookup?: boolean;
    /** Say a linked app is closed to the reader (`tellsDenied`). */
    readonly tellsDenied?: boolean;
    /** Who links whom, by the far app's address; with `writerSeat`, notices are carried. */
    readonly linkers?: Readonly<Record<string, readonly Linker[]>>;
    /** The seat a link's writer reads as, in the linking app. */
    readonly writerSeat?: (linking: AppAddress, writer: string) => UniverseSeat | null;
    /** The seat's Graverse app (one of `apps`): none until something is kept, then made (Graview HQ feature:f-graverse-app-and-plans). */
    readonly graverse?: AppAddress;
  } = {},
): UniverseHost & { readonly recorded: Recorded } {
  const recorded: Recorded = { asked: [], questions: [], admitted: [], maxAtOnce: 0, tieBreaks: [], writes: [], told: [], made: 0 };
  let atOnce = 0;
  const limits: UniverseLimits = { ...LOCAL_LIMITS, ...options.limits };
  const byAddress = new Map(apps.map((one) => [one.address, one]));
  const shapes = new Map<AppAddress, AppShape>(apps.filter((one) => !one.noShape).map((one) => [one.address, shapeOf(one.app)]));
  const reached = (one: HeldApp): ReachedApp => ({
    address: one.address,
    space: one.address.slice(1).split("/")[0]!,
    name: one.name ?? one.app.name,
    url: `/${one.address}/`,
    declared: "1",
    ...(one.recent ? { recent: one.recent } : {}),
    state: one.state ?? "ready",
    ...(one.said ? { said: one.said } : {}),
    host: one.facts ?? { kind: "local", checkouts: [{ path: "~", current: true }] },
  });
  return {
    recorded,
    async admit(seat, call) {
      recorded.admitted.push(call);
      const refused = options.admit?.(seat, call);
      return refused ?? { limits, ...(options.readOnly ? { readOnly: true } : {}) };
    },
    async reach() {
      return { apps: apps.filter((one) => !one.unlisted).map(reached) };
    },
    ...(options.tellsDenied ? { tellsDenied: true } : {}),
    ...(options.lookup
      ? {
          async appAt(seat: UniverseSeat, address: string) {
            const one = byAddress.get(address as AppAddress);
            if (!one) return null;
            const person = one.seat ? one.seat(seat.person) : seat.person;
            return "refused" in person ? person : reached(one);
          },
        }
      : {}),
    async mayChange(seat: UniverseSeat, address: AppAddress) {
      return byAddress.get(address)?.mayChange?.(seat.person) ?? "suggest";
    },
    async act(_seat: UniverseSeat, address: AppAddress, principal: Principal, write: FarWrite) {
      recorded.writes.push({ address, write });
      return actInApp(byAddress.get(address)!.store, principal, write);
    },
    ...(options.graverse
      ? {
          async graverse(_seat: UniverseSeat, asked: { readonly make: boolean }) {
            if (!asked.make && recorded.made === 0) return null;
            if (asked.make && recorded.made === 0) recorded.made = 1;
            return options.graverse!;
          },
        }
      : {}),
    ...(options.linkers && options.writerSeat
      ? {
          async linkers(far: AppAddress, kinds: readonly string[], most: number) {
            const all = options.linkers![far] ?? [];
            return { linkers: all.filter((one) => one.kinds.some((kind) => kinds.includes(kind))).slice(0, most), anybody: all.length > 0 };
          },
          async writerSeat(linking: AppAddress, writer: string) {
            return options.writerSeat!(linking, writer);
          },
          async tell(linking: AppAddress, notice: LinkedNotice) {
            recorded.told.push({ linking, notice });
          },
        }
      : {}),
    async shapes(list) {
      return new Map(list.flatMap((app) => (shapes.has(app.address) ? [[app.address, shapes.get(app.address)!] as const] : [])));
    },
    async seatIn(seat, address) {
      const one = byAddress.get(address)!;
      const person = one.seat ? one.seat(seat.person) : seat.person;
      if ("refused" in person) return person;
      return seat.agent ? { ...seat.agent, onBehalfOf: person } : person;
    },
    async ask(_seat, address, principal, question, signal) {
      const one = byAddress.get(address)!;
      recorded.asked.push({ address, q: question.q, at: Date.now() });
      recorded.questions.push(question);
      atOnce++;
      recorded.maxAtOnce = Math.max(recorded.maxAtOnce, atOnce);
      try {
        if (one.delay) {
          await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(resolve, one.delay);
            signal.addEventListener("abort", () => {
              clearTimeout(timer);
              reject(new Error("aborted"));
            });
          });
        }
        return answerInApp(one.store, one.app, principal, question, options.today ? { today: options.today } : {});
      } finally {
        atOnce--;
      }
    },
    ...(options.tieBreak
      ? {
          async tieBreak(_seat, said, _today, close) {
            recorded.tieBreaks.push({ said, close: close.length, addresses: close.map((c) => c.app.address) });
            return options.tieBreak!(said, close);
          },
        }
      : {}),
  } as UniverseHost & { readonly recorded: Recorded };
}

export const person: Principal = { kind: "human", id: "person:ada", roles: ["owner"] };
export const seatOf = (who: Principal = person): UniverseSeat => ({ person: who });
