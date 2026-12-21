import type { HostLinkJudge } from "../linked.js";
import type { Principal } from "../permissions/types.js";
import { HOST_ADDRESS, isHostRef, type LinkedRecords } from "../schema/linked.js";
import { heldHostRecords, hostLinkedRecords } from "./held.js";
import { linkWriteKey, type LinkWrite } from "../store.js";
import { readHostWindow, type HostBinding } from "./window.js";

/*
 * A LINK TO A RECORD THE HOST KEEPS, JUDGED AT THE HOST'S END (Graview HQ
 * feature:f-host-backed-kinds). A record kept here may link records of a
 * kind its host keeps: the link is a value on the record here (`app:a1`),
 * judged at this end as any field is. At the host's end, a record is linked
 * only where the host answers it for the seat writing the link, read by its
 * id as that seat, AND the declaration's sight admits it — the same judge
 * that serves the seat its window. One the host does not answer, answers
 * for another seat, or that does not exist is refused in one sentence, so a
 * refusal says nothing of which. A host's, on no page.
 */

/** The sentence a link to a record the seat is not served is refused in: the same whether it is gone, never was, or is somebody else's. */
export const HOST_LINK_NOT_SERVED = "it is not a record you can see";

/**
 * HOW THE SERVER THAT HOLDS THE HOST JUDGES THE LINKS TO ITS RECORDS A
 * CHANGE WRITES, as `seat` — handed to `askLinks` (`{ host }`). Each record
 * is read again as the seat, never from what any page holds.
 */
export function hostLinkJudge(binding: HostBinding, store: Parameters<typeof readHostWindow>[1], seat: Principal, signal?: AbortSignal): HostLinkJudge {
  return async (links: readonly LinkWrite[]) => {
    const answers = new Map<string, string | undefined>();
    const byKind = new Map<string, LinkWrite[]>();
    for (const link of links) {
      if (!isHostRef(link.ref)) continue;
      if (!binding.kinds.has(link.ref.kind)) {
        answers.set(linkWriteKey(link), HOST_LINK_NOT_SERVED);
        continue;
      }
      byKind.set(link.ref.kind, [...(byKind.get(link.ref.kind) ?? []), link]);
    }
    await Promise.all(
      [...byKind].map(async ([kind, written]) => {
        const [part] = await readHostWindow(binding, store, seat, { kind, ids: written.map((link) => link.ref.id), ...(signal ? { signal } : {}) }).catch(() => []);
        const served = new Set((part?.records ?? []).map((record) => record.id));
        for (const link of written) answers.set(linkWriteKey(link), part?.unreached !== undefined ? part.unreached : served.has(link.ref.id) ? undefined : HOST_LINK_NOT_SERVED);
      }),
    );
    return answers;
  };
}

/**
 * A LINK TO THE HOST'S RECORDS, READ ON A SERVER AS A PAGE READS IT (Graview
 * HQ feature:f-host-links-after-0-3-5): where no page holds the seat's
 * window — an agent's `find_linked` on the server — each record is read
 * from the host by its id as `seat` and judged by the declaration's sight,
 * the same judge that serves the seat its window, and answered by the
 * page's own reader: its name where served, "no access" where not, not read
 * where the host can't be reached. A find lists the seat's window, as the
 * page's picker does. Nothing read is kept past the reader. A host's, on no page.
 */
export function hostLinksAsSeat(binding: HostBinding, store: Parameters<typeof readHostWindow>[1], seat: Principal, signal?: AbortSignal): LinkedRecords {
  // Each answer reads into a window of its own, so one host read that is not reached says nothing of another.
  const read = async (asked: { readonly kind?: string; readonly kinds?: readonly string[]; readonly ids?: readonly string[]; readonly linked?: boolean }) => {
    const held = heldHostRecords(binding.kinds.keys());
    const kinds = asked.kinds ?? (asked.kind !== undefined ? [asked.kind] : []);
    await Promise.all(
      kinds.map(async (kind) => {
        for (const part of await readHostWindow(binding, store, seat, { kind, ...(asked.ids ? { ids: asked.ids } : {}), ...(asked.linked ? { linked: true } : {}), ...(signal ? { signal } : {}) })) held.fold(part);
      }),
    );
    return hostLinkedRecords({ schema: binding.app.schema }, undefined, held);
  };
  return {
    async resolve(ref) {
      if (!isHostRef(ref)) return null;
      return (await read(binding.kinds.has(ref.kind) ? { kind: ref.kind, ids: [ref.id], linked: true } : {})).answerNow(ref);
    },
    async find(search, viewer) {
      if (search.address !== HOST_ADDRESS) return [];
      return (await read({ kinds: search.kinds.filter((kind) => binding.kinds.has(kind)) })).find(search, viewer);
    },
  };
}
