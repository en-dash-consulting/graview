/*
 * A THREAD ASKED FOR (Graview HQ feature:f-conversations-in-the-graph): a
 * talk badge on a record in the city, or a conversation in the list of
 * them, opens the record's page and asks for the thread under it. The
 * thread, once drawn, takes the ask and brings itself into sight. Small on
 * purpose: the city carries it, and the thread is fetched later.
 */

let wanted: string | null = null;

/** Ask for the thread under this record's page, the next time it is drawn. */
export function wantThread(record: string): void {
  wanted = record;
}

/** Whether the thread under this record's page was asked for: once, and then the ask is spent. */
export function threadWanted(record: string): boolean {
  if (wanted !== record) return false;
  wanted = null;
  return true;
}
