import { HOST_ADDRESS, MOST_WALKED, type LinkedRecordRef, type LinkedRecords, type LinkedSearch, type LinkedWalk } from "@graview/core";

/*
 * RECORDS OF ANOTHER APP, ASKED OF AN APP'S OWN SERVER (HQ
 * feature:f-linked-records-in-views).
 *
 * A page whose app links another app's records asks its own server, at
 * `LINKED_DOOR_PATH`, for one record, a search, or one step on from a
 * record; the server answers as the page's seat, or asks whoever holds the
 * other apps — on this machine, the local hub (`HUB_LINKED_PATH`) — and
 * never as anyone else. Here: the question as it is carried both ways, read
 * from what a sender sent, and the page's end (`linkedRecordsAt`). No
 * `node:` builtin: `@graview/ship/browser` carries it.
 */

/** Where a page asks its own server for a record of another app. */
export const LINKED_DOOR_PATH = "/graview/linked";

/** Where an app's server asks the local hub for one. */
export const HUB_LINKED_PATH = "/universe/linked";

/** One question about records of another app: exactly one of a record, a search and a walk. */
export interface LinkedQuestion {
  readonly ref?: LinkedRecordRef;
  readonly search?: LinkedSearch;
  readonly walk?: LinkedWalk;
}

const word = (value: unknown, most: number): string | undefined => (typeof value === "string" && value.length > 0 && value.length <= most ? value : undefined);

function refOf(value: unknown): LinkedRecordRef | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { address, kind, id } = value as Record<string, unknown>;
  const ref = { address: word(address, 300), kind: word(kind, 80), id: word(id, 200) };
  return ref.address && ref.kind && ref.id ? (ref as LinkedRecordRef) : undefined;
}

/** A question as a sender sent it, held to its shape; a refusal in a sentence for anything else. */
export function linkedQuestionOf(body: unknown): LinkedQuestion | { readonly refused: string } {
  const read = linkedQuestionRead(body);
  // The records the app's own host keeps are never another app's: read on the host's own door, as the seat (Graview HQ feature:f-host-backed-kinds).
  const addressed = "ref" in read ? read.ref?.address : "walk" in read ? read.walk?.from.address : "search" in read ? read.search?.address : undefined;
  return addressed === HOST_ADDRESS ? { refused: "Those records are kept by the app's host, and read only as the window it serves this seat." } : read;
}

function linkedQuestionRead(body: unknown): LinkedQuestion | { readonly refused: string } {
  const sent = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const asked = ["ref", "search", "walk"].filter((key) => sent[key] !== undefined);
  if (asked.length !== 1) return { refused: "Ask for one of a record (ref), a search or a walk." };
  if (sent["ref"] !== undefined) {
    const ref = refOf(sent["ref"]);
    return ref ? { ref } : { refused: "A record is { address, kind, id }." };
  }
  if (sent["walk"] !== undefined) {
    const walk = sent["walk"] as Record<string, unknown>;
    const from = refOf(walk?.["from"]);
    const relation = word(walk?.["relation"], 80);
    const direction = walk?.["direction"];
    if (!from || !relation || (direction !== "out" && direction !== "in")) return { refused: "A walk is { from: { address, kind, id }, direction: out or in, relation }." };
    return { walk: { from, direction, relation } };
  }
  const search = sent["search"] as Record<string, unknown>;
  const address = word(search?.["address"], 300);
  const kinds = Array.isArray(search?.["kinds"]) ? (search["kinds"] as unknown[]).flatMap((kind) => (word(kind, 80) ? [kind as string] : [])).slice(0, 20) : [];
  const query = typeof search?.["query"] === "string" ? (search["query"] as string).slice(0, 200) : "";
  const limit = typeof search?.["limit"] === "number" && Number.isFinite(search["limit"]) ? Math.max(0, Math.min(50, Math.floor(search["limit"] as number))) : 10;
  if (!address || kinds.length === 0) return { refused: "A search is { address, kinds, query, limit }." };
  return { search: { address, kinds, query, limit } };
}

/**
 * THE PAGE'S END: a host's `LinkedRecords` that asks the page's own server
 * (`LINKED_DOOR_PATH` at `url`), which answers as the page's seat. Every
 * answer is what that server said, or nothing: a failure reads as no
 * record. The viewer is the seat the server holds for the page; the one a
 * call names is not sent.
 */
export function linkedRecordsAt(url: string, options: { readonly fetch?: typeof fetch; readonly headers?: Readonly<Record<string, string>> } = {}): LinkedRecords {
  const send = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const ask = async (question: LinkedQuestion): Promise<unknown> => {
    try {
      const answered = await send(`${url.replace(/\/$/, "")}${LINKED_DOOR_PATH}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", ...options.headers }, body: JSON.stringify(question) });
      if (!answered.ok) return null;
      return ((await answered.json()) as { answer?: unknown }).answer ?? null;
    } catch {
      return null;
    }
  };
  return {
    resolve: async (ref) => (await ask({ ref: { address: ref.address, kind: ref.kind, id: ref.id } })) as Awaited<ReturnType<LinkedRecords["resolve"]>>,
    find: async (search) => {
      const found = await ask({ search: { address: search.address, kinds: search.kinds, query: search.query, limit: search.limit } });
      return (Array.isArray(found) || (found && typeof found === "object" && "denied" in found) ? found : []) as Awaited<ReturnType<LinkedRecords["find"]>>;
    },
    walk: async (walk) => {
      const found = await ask({ walk: { from: { address: walk.from.address, kind: walk.from.kind, id: walk.from.id }, direction: walk.direction, relation: walk.relation } });
      return (Array.isArray(found) ? found.slice(0, MOST_WALKED) : found) as Awaited<ReturnType<NonNullable<LinkedRecords["walk"]>>>;
    },
  };
}
