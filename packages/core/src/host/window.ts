import type { GraviewApp } from "../app.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { sees, sightOptions } from "../permissions/sight.js";
import type { Policy } from "../permissions/types.js";
import { hidesFrom, seatLens } from "../seen.js";
import { HOST_WINDOW_MOST, hostNodeOf, type HostWindowPart } from "./held.js";
import { compiledAsItsHostsOwn } from "./mark.js";
import type { HostRecord, KindHost } from "./types.js";

/*
 * THE HOST'S RECORDS, READ AS THE SEAT ASKING (Graview HQ
 * feature:f-host-backed-kinds). A host hands its `KindHost` to the framework
 * in code, and only for an app compiled under its mark for that app
 * (`bindKindHost`). Every read names the seat; a record is served only where
 * the host answered it for that seat AND the declaration's sight admits it,
 * its fields as that sight serves them. Nothing read is kept for another
 * seat, written to the store or its log. A host's, on no page.
 */

/** How long a call to the host is waited for when it says nothing (ms). */
export const HOST_DEADLINE_MS = 2_000;

/** How often an open page's host records are read again when the host says nothing (ms). */
export const HOST_REREAD_MS = 60_000;

/** One kind the host keeps, as a binding reads it: its collection and the fields its declaration names. */
interface BoundKind {
  readonly collection: string;
  readonly fields: ReadonlySet<string>;
}

/** A host handed to the one app compiled under its mark: what reads and acts go through. */
export interface HostBinding {
  readonly app: GraviewApp<AnySchema>;
  readonly host: KindHost;
  /** What the host is called where a person reads it ("Graview Cloud"): "the host" when unsaid. */
  readonly name: string;
  readonly kinds: ReadonlyMap<string, BoundKind>;
  readonly deadlineMs: number;
  readonly rereadEveryMs: number;
}

/**
 * HAND A HOST TO AN APP — only one compiled under its host's mark
 * (`compileDocument(raw, { system, app })`). Any other app, however it says
 * `host`, is refused here, so a builder's declaration can never reach the
 * host's records.
 */
export function bindKindHost(app: GraviewApp<AnySchema>, host: KindHost, options: { readonly name?: string } = {}): HostBinding {
  if (!compiledAsItsHostsOwn(app)) throw new TypeError("A host is handed only to the app compiled under its own mark for that app (systemDeclaration, @graview/core/host).");
  const kinds = new Map<string, BoundKind>();
  for (const definition of app.schema.definitions) {
    const collection = (definition as { readonly host?: string }).host;
    if (collection === undefined) continue;
    kinds.set(definition.kind, { collection, fields: new Set(Object.keys((definition.fields as { shape?: object }).shape ?? {})) });
  }
  const name = typeof options.name === "string" && options.name.trim().length > 0 ? options.name.trim() : "the host";
  const positive = (value: unknown, otherwise: number) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : otherwise);
  return { app, host, name, kinds, deadlineMs: positive(host.deadlineMs, HOST_DEADLINE_MS), rereadEveryMs: positive(host.rereadEveryMs, HOST_REREAD_MS) };
}

/** Asked of the host within its deadline: the answer, or a throw once it is past. */
export async function withinDeadline<T>(binding: HostBinding, ask: (signal: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  outer?.addEventListener("abort", stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      ask(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("deadline"));
        }, binding.deadlineMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", stop);
  }
}

/** The sentence a page says of a kind the host could not be read for. */
export const unreachedSentence = (binding: HostBinding, kind: string): string => {
  const definition = binding.app.schema.tryDefinition(kind) as { readonly plural?: string } | undefined;
  return `Couldn't reach ${binding.name} for your ${(definition?.plural ?? `${kind}s`).toLowerCase()}.`;
};

/** The store a seat's sight is judged in: what `seenBy` reads. */
type Judging = Parameters<typeof seatLens>[0];

/**
 * A HOST'S RECORD AS THIS SEAT IS SERVED IT, or nothing: only a field its
 * kind declares (a field the host keeps beyond it is not the app's to show),
 * then judged by the declaration's sight as any record is — a record the
 * sight does not reach is not served, and a field it keeps is cleared.
 */
export function servedHostRecord(binding: HostBinding, store: Judging, seat: Principal, kind: string, record: HostRecord | null | undefined): HostRecord | undefined {
  const bound = binding.kinds.get(kind);
  if (!bound || !record || typeof record.id !== "string" || record.id.length === 0 || typeof record.version !== "string") return undefined;
  const fields: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(record.fields ?? {})) if (bound.fields.has(field) && value !== undefined) fields[field] = value;
  const node = hostNodeOf(kind, { id: record.id, fields, version: record.version });
  if (!hidesFrom(store, seat)) return { id: record.id, fields, version: record.version };
  // The kind's sight first: a record the host answered is still no record the seat sees until a sight says it does.
  if (!sees((store as { readonly policy?: Policy }).policy, seat, node, store.graph as never, { ...sightOptions(store as never) })) return undefined;
  const served = seatLens(store, seat).served(node);
  if (!served) return undefined;
  const { id: _id, kind: _kind, ...kept } = served as unknown as Record<string, unknown>;
  return { id: record.id, fields: kept, version: record.version };
}

/**
 * EACH KIND'S WINDOW, AS THIS SEAT IS SERVED IT: up to `HOST_WINDOW_MOST`
 * records of each kind the host keeps, in the host's own order, asked of
 * the host as the seat. A kind the host does not answer in time, or throws
 * for, is `unreached` in a sentence, and the others are served as ever.
 * With `ids`, only those records of one kind are read again: each answered
 * is in `records`, each the host no longer answers for this seat in `gone`.
 */
export async function readHostWindow(binding: HostBinding, store: Judging, seat: Principal, asked: { readonly kind?: string; readonly ids?: readonly string[]; readonly signal?: AbortSignal } = {}): Promise<HostWindowPart[]> {
  const kinds = asked.kind !== undefined ? (binding.kinds.has(asked.kind) ? [asked.kind] : []) : [...binding.kinds.keys()];
  return Promise.all(
    kinds.map(async (kind): Promise<HostWindowPart> => {
      try {
        if (asked.ids !== undefined) {
          const ids = [...new Set(asked.ids.filter((id) => typeof id === "string" && id.length > 0))].slice(0, HOST_WINDOW_MOST);
          if (ids.length === 0) return { kind, records: [] };
          const answered = await withinDeadline(binding, (signal) => binding.host.read(seat, kind, ids, signal), asked.signal);
          const records: HostRecord[] = [];
          const gone: string[] = [];
          ids.forEach((id, at) => {
            const one = Array.isArray(answered) ? answered[at] : undefined;
            // Only the record asked for: an answer under another id is not one this read may serve.
            const served = one && one.id === id ? servedHostRecord(binding, store, seat, kind, one) : undefined;
            if (served) records.push(served);
            else gone.push(id);
          });
          return { kind, records, ...(gone.length > 0 ? { gone } : {}) };
        }
        const found = await withinDeadline(binding, (signal) => binding.host.find(seat, kind, { limit: HOST_WINDOW_MOST }, signal), asked.signal);
        const answered = Array.isArray(found?.records) ? found.records.slice(0, HOST_WINDOW_MOST) : [];
        const seen = new Set<string>();
        const records = answered.flatMap((record) => {
          const served = servedHostRecord(binding, store, seat, kind, record);
          if (!served || seen.has(served.id)) return [];
          seen.add(served.id);
          return [served];
        });
        const cut = found.records.length > HOST_WINDOW_MOST || found.next !== undefined || (typeof found.total === "number" && found.total > answered.length);
        return { kind, records, whole: true, ...(cut ? { cut: true as const } : {}) };
      } catch {
        return { kind, records: [], unreached: unreachedSentence(binding, kind) };
      }
    }),
  );
}
