import type { HostLinkJudge } from "../linked.js";
import type { Principal } from "../permissions/types.js";
import { isHostRef } from "../schema/linked.js";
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
