import type { LinkedRecord, LinkedRecordRef, Principal } from "@graview/core";
import { admit, askWithin } from "./fan.js";
import { appFor } from "./linked.js";
import { MOST_READ } from "./budget.js";
import { isRefused, type AppAddress, type FarChange, type LinkedNotice, type Linker, type ReachedApp, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * A RECORD CHANGED IN AN APP OTHERS LINK, SAID HOST TO HOST (FR-171; HQ
 * feature:f-universe-host-carries-cross-app). When records of an app change,
 * each app whose relations reach their kinds is told which records changed
 * and which of their fields, read as that linking app's reader may see them
 * there; and when a link is set, the far records it names are read the same
 * way for the linking app's rules. The host keeps who links whom (`linkers`),
 * names each linking app's reader (`linkerSeat`) and carries the notice
 * (`tell`); the framework reads, filters and bounds.
 *
 * WHAT CROSSES. The far app learns nothing of the apps that link it: it
 * hands over which of its records changed, and is answered only whether
 * anybody links it. Its records leave it only as the linker's reader may see
 * them; a field kept from that reader is never named; a record kept from
 * them, or an app they may no longer open, is forgotten by the linking app,
 * never said. No value is in a notice's `fields`.
 */

/** The most linking apps one burst of changes is said to. */
export const MOST_LINKERS = 25;
/** The most far apps one link set reads from at once. */
export const MOST_LINKED_APPS = 10;

/** What the far app's own store reads, where the changes are said from inside it: each record as `principal` may see it there, in order. */
export type ReadHere = (principal: Principal, refs: readonly LinkedRecordRef[]) => readonly (LinkedRecord | null)[];

export interface TellOptions {
  /** Read the changed records here rather than asking the far app again (a room saying its own changes). */
  readonly read?: ReadHere;
  /** At most this many linking apps; `MOST_LINKERS` when unsaid. */
  readonly most?: number;
}

/** A failure telling one linking app is that app's alone: the others are still told. */
const quietly = async (work: () => Promise<void>): Promise<void> => {
  try {
    await work();
  } catch {
    // The host logs what it carries; one linking app's failure stops none of the rest.
  }
};

/** The far records as `seat`'s principal there reads them: here, or by asking the far app. */
async function readAs<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, far: ReachedApp, principal: Principal, address: string, refs: readonly LinkedRecordRef[], read: ReadHere | undefined, ms: number): Promise<readonly (LinkedRecord | null)[]> {
  const asked = refs.slice(0, MOST_READ);
  if (read) return read(principal, asked);
  const got = await askWithin(host, seat, far, principal, { q: "linked", address, refs: asked.map((ref) => ({ kind: ref.kind, id: ref.id })), budget: { records: asked.length } }, ms);
  return "answer" in got ? (got.answer.records ?? []) : asked.map(() => null);
}

/** The reader a linking app reads `far` as, admitted and seated there; null when it has none, Refused when it may not open `far`. */
async function readerAt<H>(host: UniverseHost<H>, linking: AppAddress, far: AppAddress): Promise<{ readonly seat: UniverseSeat<H>; readonly principal: Principal; readonly ms: number } | { readonly seat: UniverseSeat<H>; readonly refused: string } | null> {
  const seat = await host.linkerSeat!(linking);
  if (!seat) return null;
  const admitted = await admit(host, seat, "linked");
  if (isRefused(admitted)) return { seat, refused: admitted.refused };
  const principal = await host.seatIn(seat, far).catch((): Refused => ({ refused: "could not be opened" }));
  if (isRefused(principal)) return { seat, refused: principal.refused };
  return { seat, principal, ms: admitted.limits.perAppMs };
}

/** The reader's id, as a notice says whose reading it is. */
const readerId = (seat: UniverseSeat<unknown>): string => seat.person.id ?? "";

/**
 * RECORDS OF `far` CHANGED: each app that links their kinds is told, at most
 * `MOST_LINKERS`, one notice each — every record read as that app's reader
 * may see it in `far`, and of its changed fields only those in that reading.
 * A linking app whose reader may no longer open `far` is told to forget what
 * it kept of those records, and nothing else. Answers whether anybody links
 * `far` at all, so its store may stop saying its changes for a while. A host
 * without `linkers`, `linkerSeat` and `tell` carries no notices: false.
 */
export async function tellLinkers<H>(host: UniverseHost<H>, far: AppAddress, changes: readonly FarChange[], options: TellOptions = {}): Promise<boolean> {
  if (!host.linkers || !host.linkerSeat || !host.tell || changes.length === 0) return false;
  const kinds = [...new Set(changes.map((change) => change.kind))].slice(0, 50);
  const { linkers, anybody } = await host.linkers(far, kinds, Math.max(0, Math.min(options.most ?? MOST_LINKERS, MOST_LINKERS)));
  const farApp: ReachedApp = { address: far, space: far.slice(1).split("/")[0] ?? "", name: far, url: "/", declared: "", state: "ready", host: { kind: "local", checkouts: [] } };
  await Promise.all(
    linkers.slice(0, MOST_LINKERS).map((linker: Linker) =>
      quietly(async () => {
        const mine = changes.filter((change) => linker.kinds.includes(change.kind)).slice(0, MOST_READ);
        if (mine.length === 0) return;
        const reader = await readerAt(host, linker.app, far);
        if (reader === null) return;
        // The reader may no longer open this app: whatever the linking app kept of these records goes, and nothing is said.
        if ("refused" in reader) return host.tell!(linker.app, { address: linker.address, reader: readerId(reader.seat), records: mine.map((change) => ({ kind: change.kind, id: change.id, fields: [], record: null })) });
        const refs = mine.map((change) => ({ address: linker.address, kind: change.kind, id: change.id }));
        const records = await readAs(host, reader.seat, farApp, reader.principal, linker.address, refs, options.read, reader.ms);
        await host.tell!(linker.app, {
          address: linker.address,
          reader: readerId(reader.seat),
          records: mine.map((change, at) => {
            const record = records[at] ?? null;
            // Only the fields this reader may see there are named; a record kept from them is forgotten, not said.
            return { kind: change.kind, id: change.id, fields: record ? change.fields.filter((name) => Object.hasOwn(record.fields, name)) : [], record };
          }),
        });
      }),
    ),
  );
  return anybody || linkers.length > 0;
}

/**
 * A LINK IN `linking` WAS JUST SET: the far records it names, read as that
 * app's reader in each far app (at most `MOST_LINKED_APPS` apps, `MOST_READ`
 * records each), as the notices its store keeps for its rules — nothing
 * named as changed. A far app not there, its own app, or one the reader may
 * not open gives no notice. Read only: nothing is told here; the caller
 * keeps what it answers.
 */
export async function readForLinks<H>(host: UniverseHost<H>, linking: AppAddress, refs: readonly LinkedRecordRef[]): Promise<readonly LinkedNotice[]> {
  if (!host.linkerSeat || refs.length === 0) return [];
  const seat = await host.linkerSeat(linking);
  if (!seat) return [];
  const admitted = await admit(host, seat, "linked");
  if (isRefused(admitted)) return [];
  const byAddress = new Map<string, LinkedRecordRef[]>();
  for (const ref of refs) byAddress.set(ref.address, [...(byAddress.get(ref.address) ?? []), ref]);
  const notices: LinkedNotice[] = [];
  for (const [address, wanted] of [...byAddress].slice(0, MOST_LINKED_APPS)) {
    await quietly(async () => {
      const far = await appFor(host, seat, address);
      if (far === null || far === "denied" || far.address === linking) return;
      const principal = await host.seatIn(seat, far.address).catch((): Refused => ({ refused: "could not be opened" }));
      if (isRefused(principal)) return;
      const asked = wanted.slice(0, MOST_READ);
      const records = await readAs(host, seat, far, principal, address, asked, undefined, admitted.limits.perAppMs);
      notices.push({ address, reader: readerId(seat), records: asked.map((ref, at) => ({ kind: ref.kind, id: ref.id, fields: [], record: records[at] ?? null })) });
    });
  }
  return notices;
}
