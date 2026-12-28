import { isBounded, isLinkVisitor, isVisitorSeat, type AnySchema, type Principal, type Store } from "@graview/core";
import { historyWords, limitsUsage, type LimitsUsage } from "@graview/core/limits";
import { keepsTheApp } from "./views.js";

/**
 * HOW FULL THE APP'S HISTORY IS, FOR ONE SEAT (Graview HQ
 * feature:f-factory-agents-see-how-full): the sentence `historyWords` says
 * once the log the host keeps is three quarters of its limit, handed only
 * to a seat that may change the app — the host's word (`mayChange`) where
 * it has one, else whoever keeps the app (`keepsTheApp`) — and never to
 * somebody who came by the link, a visitor, or a seat bounded by
 * another's, whatever the host says. Undefined for everybody else, and
 * below three quarters.
 *
 * Read from the count the store keeps of its log — a port's totals, or
 * what `limitsUsage` counted as the log grew — never the log measured
 * whole at each change. A port that keeps no totals says nothing.
 */
export function historyFullFor(store: Store<AnySchema>, seat: Principal, mayChange?: (seat: Principal) => boolean): string | undefined {
  if (isBounded(seat) || isVisitorSeat(seat) || isLinkVisitor(seat)) return undefined;
  // A hint on a change that has landed: whatever goes wrong working it out, the answer goes out without it.
  try {
    if (!(mayChange ? mayChange(seat) : keepsTheApp(store, seat))) return undefined;
    const port = store as unknown as { limitsUsage?: () => LimitsUsage; keepsTotals?: () => boolean };
    if (typeof port.limitsUsage === "function") return port.keepsTotals?.() === false ? undefined : historyWords(port.limitsUsage());
    return historyWords(limitsUsage(store as never));
  } catch {
    return undefined;
  }
}
