import type { AnySchema, HostWindowPart, Operation, Principal, Store } from "@graview/core";
import { limitsHeldBy } from "@graview/core/limits";
import type { HostBinding, PastTheCut } from "@graview/core/host";
import type { LiveServerMessage } from "../live.js";
import type { LivePeer, LiveProtocolOptions } from "./shape.js";

/*
 * THE HOST'S RECORDS, AS EACH SOCKET'S SEAT IS SERVED THEM (Graview HQ
 * feature:f-host-backed-kinds): the window read from the host, sent as
 * what changed, and a record linked past a seat's cut read by its id.
 * Moved whole from `liveProtocol`'s closure as `hostWindowsOf`, which it
 * makes once.
 */

/** `liveProtocol`'s reads of the host's window, over its options, store and `say`: what each socket was sent is kept while the socket is. */
export function hostWindowsOf<S extends AnySchema>({ options, served, say, store }: { readonly options: LiveProtocolOptions<S>; readonly served: Store<AnySchema>; readonly say: (peer: LivePeer, message: LiveServerMessage) => void; readonly store: Store<S> }) {
  /*
   * THE HOST'S RECORDS, AS EACH SOCKET'S SEAT IS SERVED THEM (Graview HQ
   * feature:f-host-backed-kinds): what each socket was last sent of each
   * kind, by version, so a read again sends only what changed. Kept while
   * the socket is, never across seats.
   */
  const hostSent = new WeakMap<object, { readonly seat: string; readonly kinds: Map<string, { readonly versions: Map<string, string>; readonly cut: boolean; readonly outside: Set<string> }> }>();
  /*
   * ONE READ AT A TIME FOR EACH SOCKET: the welcome's, the timer's, a
   * change the host told and the read again before an act's ack each wait
   * for the one before, so a read begun earlier never lands after a newer
   * one and puts back what a press had just changed.
   */
  const hostReading = new WeakMap<object, Promise<void>>();
  /*
   * WHAT EACH SOCKET LAST READ PAST ITS SEAT'S CUT (Graview HQ
   * feature:f-host-window-rereads-bounded): a read of the window asks the
   * host again for at most `pastCut` (the tier's, `HOST_PAST_CUT_MOST` by default) of the records its served
   * records link past the cut, and judges the rest again from this, as the
   * seat. Kept while the socket is, for its one seat, and begun again by a
   * hello.
   */
  const hostPast = new WeakMap<object, PastTheCut>();
  const keptPastTheCut = (binding: HostBinding, peer: LivePeer): PastTheCut => {
    let kept = hostPast.get(peer);
    if (!kept) hostPast.set(peer, (kept = binding.door.pastTheCut()));
    return kept;
  };
  const sendHost = (peer: LivePeer, seat: Principal, asked: { readonly kind?: string; readonly ids?: readonly string[]; readonly linked?: boolean } = {}, afresh = false): Promise<void> => {
    const next = (hostReading.get(peer) ?? Promise.resolve())
      .then(() => {
        if (afresh) {
          hostSent.delete(peer);
          hostPast.delete(peer);
        }
        return sendHostNow(peer, seat, asked);
      })
      .catch(() => undefined);
    hostReading.set(peer, next);
    return next;
  };
  const sendHostNow = async (peer: LivePeer, seat: Principal, asked: { readonly kind?: string; readonly ids?: readonly string[]; readonly linked?: boolean }): Promise<void> => {
    const binding = options.kindHost;
    if (!binding) return;
    /*
     * Read whole, past a cut the records the seat's own records link are
     * read too, by id as the seat (Graview HQ
     * feature:f-host-links-after-0-3-5); read by ids, only those a change
     * linked on a record the seat is served (`readLinkedPastTheCut`).
     */
    const linked = asked.ids === undefined || asked.linked === true;
    // The host said a whole kind changed (`hostChanged`, an act's answer): what was kept of it past the cut is asked again first, not served as it was (Graview HQ feature:f-host-window-rereads-bounded).
    if (asked.kind !== undefined && asked.ids === undefined) binding.door.touchPastTheCut(keptPastTheCut(binding, peer), seat, asked.kind);
    const parts = await binding.door.readWindow(binding, served, seat, { ...(asked.kind !== undefined ? { kind: asked.kind } : {}), ...(asked.ids !== undefined ? { ids: asked.ids } : {}), ...(linked ? { linked: true } : {}), kept: keptPastTheCut(binding, peer) }).catch(() => [] as HostWindowPart[]);
    // What was sent is the seat's: a socket whose seat changed is sent its window whole again.
    const seatKey = JSON.stringify(seat);
    let sent = hostSent.get(peer);
    if (!sent || sent.seat !== seatKey) hostSent.set(peer, (sent = { seat: seatKey, kinds: new Map() }));
    const kinds = sent.kinds;
    for (const part of parts) {
      // A socket that is gone, or not yet welcomed, is sent nothing.
      if (peer.cursor === undefined) return;
      if (part.unreached !== undefined) {
        // The next read that reaches the host is sent whole, which is what says it was reached again.
        kinds.delete(part.kind);
        say(peer, { t: "host", ...part });
        continue;
      }
      const had = kinds.get(part.kind);
      if (part.whole) {
        const versions = new Map(part.records.map((record) => [record.id, record.version]));
        const cut = part.cut === true;
        const outside = new Set(part.outside ?? []);
        // What was read past the cut changed: sent whole, so the page says "no access" of exactly what was read and not served.
        if (!had || had.cut !== cut || had.outside.size !== outside.size || [...outside].some((id) => !had.outside.has(id))) {
          kinds.set(part.kind, { versions, cut, outside });
          say(peer, { t: "host", ...part });
          continue;
        }
        const records = part.records.filter((record) => had.versions.get(record.id) !== record.version);
        const gone = [...had.versions.keys()].filter((id) => !versions.has(id));
        kinds.set(part.kind, { versions, cut, outside });
        if (records.length > 0 || gone.length > 0) say(peer, { t: "host", kind: part.kind, records, ...(gone.length > 0 ? { gone } : {}) });
        continue;
      }
      const versions = had?.versions ?? new Map<string, string>();
      const outside = had?.outside ?? new Set<string>();
      const records = part.records.filter((record) => versions.get(record.id) !== record.version);
      const gone = (part.gone ?? []).filter((id) => versions.has(id));
      // Read past the cut by id for the first time: said, so one not served reads "no access" there.
      const newlyOutside = had?.cut ? (part.outside ?? []).filter((id) => !outside.has(id)) : [];
      for (const record of records) versions.set(record.id, record.version);
      for (const id of gone) versions.delete(id);
      for (const id of newlyOutside) outside.add(id);
      kinds.set(part.kind, { versions, cut: had?.cut ?? false, outside });
      if (records.length > 0 || gone.length > 0 || newlyOutside.length > 0) say(peer, { t: "host", kind: part.kind, records, ...(gone.length > 0 ? { gone } : {}), ...(newlyOutside.length > 0 ? { outside: newlyOutside } : {}) });
    }
  };
  /*
   * A LINK MADE TO A HOST'S RECORD PAST A SEAT'S CUT (Graview HQ
   * feature:f-host-links-after-0-3-5): the window the socket holds stops at
   * the most, so a record a change now links, that the seat is served the
   * linking record of, is read by its id as that seat and sent, and reads
   * by its name or "no access" as one within the window does.
   */
  const readLinkedPastTheCut = (peer: LivePeer, seat: Principal, ops: readonly Operation[]): void => {
    const binding = options.kindHost;
    if (!binding) return;
    const sent = hostSent.get(peer);
    if (!sent || sent.seat !== JSON.stringify(seat)) return;
    const cutKinds = [...sent.kinds].filter(([, kind]) => kind.cut);
    if (cutKinds.length === 0) return;
    const written = binding.door.idsWrittenFor(served, seat, ops);
    for (const [kind, had] of cutKinds) {
      const all = [...(written.get(kind) ?? [])];
      // Linked again by a changed record: asked again at the next read of the window, whatever its age (Graview HQ feature:f-host-window-rereads-bounded).
      binding.door.touchPastTheCut(keptPastTheCut(binding, peer), seat, kind, all.filter((id) => had.outside.has(id)));
      // Within the bound: what is left is read at the next read of the window, never read first.
      const ids = all.filter((id) => !had.versions.has(id) && !had.outside.has(id)).slice(0, limitsHeldBy(store).pastCut);
      if (ids.length > 0) void sendHost(peer, seat, { kind, ids, linked: true });
    }
  };
  return { sendHost, readLinkedPastTheCut };
}
