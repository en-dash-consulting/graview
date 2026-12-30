import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z, type Sight, type AnySchema, type Operation, type Policy, type Principal, type StoreOptions } from "../../src/index.js";
import { nextFlipOf } from "../../src/permissions/conditions/time.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { portWindows } from "../../src/storage/windows.js";

/*
 * A SEAT SERVED THROUGH THE PORT IS JUDGED ON THE APP'S DAY. A sight whose
 * tests read the clock — a shift shown from its first day to its last, a
 * pass shown until it runs out — shows a seat served through a storage port,
 * on either side of the app's midnight, exactly what the same seat is shown
 * by the memory store opened with the same options: its list, its count, a
 * record read alone, and when an open list next turns. Each claim is held
 * with the runtime's own zone set to three in turn, and put back after.
 */

const RUNTIME_ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles"] as const;
const was = process.env.TZ;
afterEach(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

const shift = defineNode("shift", { fields: z.object({ label: z.string(), startsOn: z.string(), endsOn: z.string() }), plural: "Shifts" });
const pass = defineNode("pass", { fields: z.object({ label: z.string(), expiresAt: z.string() }), plural: "Passes" });
const schema = createSchema([shift, pass]) as unknown as AnySchema;
const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    // A window by day: from its first day to its last, today included.
    { name: "on today", roles: ["staff"], kinds: ["shift"], where: [{ field: "startsOn", before: "today+1d" }, { field: "endsOn", after: "today-1d" }] },
    // A date and time written with no zone, read on the app's wall.
    { name: "live", roles: ["staff"], kinds: ["pass"], where: [{ field: "expiresAt", after: "now" }] },
  ],
};
const staff: Principal = { kind: "human", id: "user:sam", roles: ["staff"] };
const RECORDS = [
  { id: "shift:26-30", kind: "shift", label: "All week", startsOn: "2026-12-26", endsOn: "2026-12-30" },
  { id: "shift:27", kind: "shift", label: "Sunday", startsOn: "2026-12-27", endsOn: "2026-12-27" },
  { id: "shift:28", kind: "shift", label: "Monday", startsOn: "2026-12-28", endsOn: "2026-12-28" },
  { id: "shift:29", kind: "shift", label: "Tuesday", startsOn: "2026-12-29", endsOn: "2026-12-29" },
  { id: "pass:early", kind: "pass", label: "Early", expiresAt: "2026-12-28T00:30" },
  { id: "pass:late", kind: "pass", label: "Late", expiresAt: "2026-12-28T12:30" },
  { id: "pass:far", kind: "pass", label: "Far", expiresAt: "2099-01-01T00:00" },
];

/** The app's zone as a host hands it: an app with `brand.timeZone`, one whose host hands only its zone, and apps with none. */
const APPS: Record<string, Pick<StoreOptions<AnySchema>, "timeZone" | "appTimeZone">> = {
  "an app in Auckland": { timeZone: "Pacific/Auckland", appTimeZone: "Pacific/Auckland" },
  "an app whose host hands only Auckland": { timeZone: "Pacific/Auckland" },
  "an app with no zone": {},
  "an app with no zone on a host in Los Angeles": { timeZone: "America/Los_Angeles", appTimeZone: null },
};

/** Both sides of Auckland's midnight into the 28th (11:00 UTC on the 27th), and of UTC's. */
const INSTANTS = ["2026-12-27T10:59:30Z", "2026-12-27T11:00:30Z", "2026-12-27T23:59:30Z", "2026-12-28T00:00:30Z"].map((at) => Date.parse(at));

const PORTS = { memory: () => memoryPort(), sqlite: () => sqlitePort({ database: new DatabaseSync(":memory:") }) } as const;

/** The app in memory and through a port, opened alike: on the clock given, else on the machine's. */
function opened(zone: (typeof APPS)[string], makePort: () => ReturnType<typeof memoryPort>, clock: { at: number } | undefined) {
  let n = 0;
  const options = () => ({ now: () => "2026-12-20T00:00:00.000Z", ids: () => `op${++n}`, ...(clock ? { sightClock: () => clock.at } : {}), ...zone });
  const memory = new Store<AnySchema>({ schema, policy, ...options() });
  const ops = memory.applyPrimitives(RECORDS.map((node) => ({ op: "add-node", node })) as never, { author: { kind: "system" } as never }).ops as Operation[];
  n = 0;
  const port = openPortStore<AnySchema>({ port: makePort(), app: { schema, policy }, ...options() });
  port.commitOps(ops);
  return { memory, port };
}

const ids = (nodes: readonly { readonly id: string }[]) => nodes.map((node) => node.id).sort();

/** What the seat is shown of a kind in memory and through the port: the list, its count, the count alone and each record read by its id. */
function shown(memory: Store<AnySchema>, port: PortStore<AnySchema>, kind: string) {
  const seen = memory.seenBy(staff).graph;
  const inMemory = seen.nodesOfKind(kind as never) as unknown as readonly { readonly id: string }[];
  const page = port.listPage(staff, { kind, limit: 50 });
  const ofKind = RECORDS.filter((node) => node.kind === kind);
  return {
    memory: { list: ids(inMemory), count: inMemory.length, counted: inMemory.length, read: ofKind.filter((node) => seen.getNode(node.id) !== undefined).map((node) => node.id) },
    port: {
      list: ids(page.items),
      count: page.count.count,
      counted: port.countSeen(staff, kind).count,
      read: ofKind.filter((node) => {
        const kept = port.node(node.id);
        return kept !== undefined && port.seesRecord(staff, kept) && port.served(staff, kept) !== undefined;
      }).map((node) => node.id),
    },
  };
}

describe("a seat served through the port is judged on the app's day", () => {
  for (const [portName, makePort] of Object.entries(PORTS))
    for (const [appName, zone] of Object.entries(APPS)) {
      it(`shows a restricted seat, on both sides of the app's midnight, what the memory store shows it, for ${appName} on the ${portName} port`, () => {
        for (const runtime of RUNTIME_ZONES) {
          process.env.TZ = runtime;
          for (const at of INSTANTS) {
            const { memory, port } = opened(zone, makePort, { at });
            for (const kind of ["shift", "pass"]) {
              const both = shown(memory, port, kind);
              expect(both.port, `${kind} at ${new Date(at).toISOString()}, runtime in ${runtime}`).toEqual(both.memory);
            }
          }
        }
      });

      it(`shows a restricted seat what the memory store shows it on the machine's clock where the host gives none, for ${appName} on the ${portName} port`, () => {
        for (const runtime of RUNTIME_ZONES) {
          process.env.TZ = runtime;
          const { memory, port } = opened(zone, makePort, undefined);
          for (const kind of ["shift", "pass"]) {
            const both = shown(memory, port, kind);
            expect(both.port, `${kind}, runtime in ${runtime}`).toEqual(both.memory);
          }
          // A pass that runs out far ahead is shown by both.
          expect(shown(memory, port, "pass").port.list, runtime).toContain("pass:far");
        }
      });

      it(`turns an open list when the memory store's next flip says, for ${appName} on the ${portName} port`, () => {
        for (const runtime of RUNTIME_ZONES) {
          process.env.TZ = runtime;
          for (let step = 0; step + 1 < INSTANTS.length; step++) {
            const clock = { at: INSTANTS[step]! };
            const { memory, port } = opened(zone, makePort, clock);
            const windows = (["shift", "pass"] as const).map((kind) => ({ kind, window: portWindows(port).openWindow(staff, { kind, limit: 50 }) }));
            const held = (portWindows(port) as unknown as { held: Map<string, { readonly flipAt: number }> }).held;
            const where = `from ${new Date(clock.at).toISOString()}, runtime in ${runtime}`;
            // The instant the port's open lists next turn at, all together, as the memory store says the seat's answers next flip.
            expect(Math.min(...[...held.values()].map((one) => one.flipAt)), where).toBe(memory.nextSightFlip() ?? Infinity);
            // And each list alone, where the memory store's zone says its own kind's records next flip.
            for (const { kind, window } of windows) {
              const sights = (policy.sees ?? []).filter((sight) => sight.kinds.includes(kind)) as readonly Sight[];
              const own = nextFlipOf(sights, (asked) => RECORDS.filter((node) => node.kind === asked), clock.at, memory.dayTimeZone);
              expect(held.get(window.id)!.flipAt, `${kind} ${where}`).toBe(own ?? Infinity);
            }
            // The clock moves to the next instant; each open list is read again where it turned.
            clock.at = INSTANTS[step + 1]!;
            portWindows(port).followClock();
            for (const { kind, window } of windows) {
              const inMemory = memory.seenBy(staff).graph.nodesOfKind(kind as never) as unknown as readonly { readonly id: string }[];
              expect(ids(window.page.items), `${kind} ${where} to ${new Date(clock.at).toISOString()}`).toEqual(ids(inMemory));
            }
          }
        }
      });
    }
});
