import { askedArguments, isAiRoomAct, isArchived, labelOf, seatKeyOf, roomsOfferedIn, roomsOpenToPrincipal, type AnyMutationDefinition, type AnySchema, type GraviewApp, type KeptViews, type MutationCall, type Operation, type Principal, type Store } from "@graview/core";
import { argumentsNeverShown, mutationToolSchema, type JsonSchema } from "@graview/core/json-schema";
import { isFrameworkActName, isFrameworkRoom, MESSAGE_KIND } from "@graview/core/rooms";
import { search } from "@graview/core/search";
import { answerFrameView, FRAME_VIEW_MAX_BYTES, frameViewsHandedTo, type FrameViewDoor } from "./frame-views.js";

/**
 * THE HOST API (Graview HQ feature:f-n8n-node): the plain HTTP an
 * automation client — n8n now, Zapier and Make later — speaks to a Graview
 * host, so one client works against `graview serve` on this machine and
 * against Graview Cloud alike. Webhooks it makes for itself
 * (`/api/hooks`, the shape Cloud's hooks API has), the app's acts with
 * their arguments as JSON Schema, its records found, and an act run — each
 * as the asking seat may, and nothing a seat may not see.
 *
 *   GET    /api/apps                        the apps this host serves
 *   GET    /api/apps/{app}/acts             the acts this seat may run, each with its arguments' schema
 *   GET    /api/apps/{app}/records          records by kind, words (text) and exact values (where)
 *   POST   /api/apps/{app}/acts/{act}       { args } → the act, run as this seat
 *   POST   /api/apps/{app}/views            a frame view's page and manifest (multipart: html, manifest) → kept under its name; ?check=1 keeps nothing
 *   POST   /api/hooks                       { app, url, events } → 201, with the secret shown once
 *   GET    /api/hooks, /api/hooks/{id}      this seat's hooks
 *   DELETE /api/hooks/{id}                  204
 *
 * Every error is `{ error: "<code>", said: "<sentence>" }`. A delivery is a
 * POST carrying `Graview-Delivery`, `Graview-Webhook` and
 * `Graview-Signature: t=<unix seconds>,v1=<hex>` — the HMAC-SHA256 of
 * `<t>.<body>` keyed with the hook's secret — and its body is the event,
 * the record as the hook's owner reads it now.
 *
 * Off unless the host turns it on (`HandlerOptions.hostApi`): `graview
 * serve` does, keeping hooks in `hooks.json` beside the store.
 */

/** The events a hook may ask for. `message.created` is a new message in a room the app declared; the AI's conversations are never sent. */
export const HOOK_EVENTS = ["message.created", "record.created", "record.changed"] as const;
export type HookEvent = (typeof HOOK_EVENTS)[number];

/** At most this many hooks one seat makes on one app (Cloud's `HOOKS_PER_SCOPE`): each change is one POST per hook. */
export const HOOKS_PER_APP = 10;
/** At most this many hooks one seat makes on this host in all (Cloud's `HOOKS_PER_ACCOUNT`). */
export const HOOKS_PER_SEAT = 50;
/** How long a delivery waits for its answer before it counts as failed. */
export const DELIVERY_TIMEOUT_MS = 10_000;
/** When a failed delivery is tried again: a host on this machine gives up sooner than Cloud's day. */
export const DELIVERY_RETRIES_MS: readonly number[] = [1_000, 5_000, 30_000];

/** One hook as kept: whose it is, where it posts, what it asks for, and its secret. */
export interface StoredHook {
  readonly id: string;
  readonly app: string;
  readonly url: string;
  readonly events: readonly HookEvent[];
  /** The seat that made it: every delivery is judged as this seat sees the app. */
  readonly owner: Principal;
  readonly secret: string;
  readonly createdAt: string;
}

/** Where hooks are kept: memory unless the host says (`fileHooks` beside the store, for `graview serve`). */
export interface HookStore {
  all(): readonly StoredHook[];
  put(hook: StoredHook): void;
  remove(id: string): boolean;
}

/** Hooks kept for as long as the process runs. */
export function memoryHooks(): HookStore {
  const held = new Map<string, StoredHook>();
  return {
    all: () => [...held.values()],
    put: (hook) => void held.set(hook.id, hook),
    remove: (id) => held.delete(id),
  };
}

export interface HostApiOptions {
  /** Where frame views are pushed (`graview view push`), and their check. Unsaid, the route is not answered. */
  readonly frameViews?: FrameViewDoor;
  /** Where hooks are kept. Memory unless said. */
  readonly hooks?: HookStore;
  /** How a delivery is sent: `fetch` unless said (a test hands its own). */
  readonly fetch?: (url: string, init: RequestInit) => Promise<Response>;
  /** When a failed delivery is tried again, in milliseconds after the one before. `DELIVERY_RETRIES_MS` unless said. */
  readonly retriesMs?: readonly number[];
  /** Told when a delivery is given up on. Unsaid, it is said on the console. */
  readonly gaveUp?: (hook: StoredHook, event: HookEvent, reason: string) => void;
}

/** What the handler hands the API: the app it serves, and the store as each seat sees it. */
export interface HostApiContext {
  readonly app: GraviewApp<AnySchema>;
  readonly store: Store<AnySchema>;
  /** The store as a seat sees it. */
  readonly seenFor: (seat: Principal) => Store<AnySchema>;
  /** Ops as a seat may see them, withheld in place. */
  readonly shown: (seat: Principal, ops: readonly Operation[]) => readonly Operation[];
  /** Whether a seat may add a view: as who may hide and delete one is judged (`HandlerOptions.mayTidyViews`). Nobody may, unsaid. */
  readonly mayAddViews?: (seat: Principal) => boolean;
  /** The views the place menu tidies. */
  readonly views?: KeptViews;
  /** Run calls as a seat, through the wire, as a page's would be: judged, limited, made durable. */
  readonly post: (seat: Principal, body: string) => Promise<{ readonly status: number; readonly body: Readonly<Record<string, unknown>> }>;
}

export interface HostApi {
  /** Answers a request under `/api/`, as the seat; undefined for any other path. */
  answer(request: Request, seat: () => Promise<Principal>, context: HostApiContext): Promise<Response | undefined>;
  /** A commit landed: each hook it concerns is sent what its owner sees of it. */
  committed(ops: readonly Operation[], context: HostApiContext): void;
  /** The most a pushed frame view may weigh, where one is taken: what a server that refuses a body before it is read says. */
  readonly frameViewMax?: number;
  /** Stops every delivery waiting to be tried again. */
  close(): void;
  /** Where frame views are pushed here: whether a seat, kept from these kinds, is handed the view of a name — a pushed one it is handed, or one the app's own. */
  readonly frameViewHandedTo?: (seat: Principal, kept: ReadonlySet<string>) => (name: string) => boolean;
}

const JSON_HEADERS = { "content-type": "application/json", "access-control-allow-origin": "*" };
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const refuse = (status: number, error: string, said: string): Response => json(status, { error, said });

/** A record as the API says it: its id, kind and label, and its fields as the seat reads them. */
export interface ApiRecord {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  readonly fields: Readonly<Record<string, unknown>>;
}

const definitionOf = (schema: AnySchema, kind: string) => schema.definitions.find((definition) => definition.kind === kind);

function recordOf(store: Store<AnySchema>, node: { readonly id: string; readonly kind: string } & Record<string, unknown>): ApiRecord {
  const { id, kind, ...fields } = node;
  return { id, kind, label: labelOf(definitionOf(store.schema, kind) as never, node), fields };
}

/** Whether a node is a message the AI kept, which no client of this API is ever sent. */
const isAiMessage = (node: Record<string, unknown>): boolean => node["kind"] === MESSAGE_KIND && isFrameworkRoom(node["room"]);

/** The acts a seat may run, as the API lists them: each with its arguments as JSON Schema, without one its sight never shows it. */
export function actsFor(store: Store<AnySchema>, seat: Principal): readonly { readonly name: string; readonly title: string; readonly description: string; readonly destructive: boolean; readonly schema: JsonSchema }[] {
  const rooms = roomsOpenToPrincipal(store.schema, seat);
  const acts = store.permittedMutations(seat) as unknown as readonly AnyMutationDefinition[];
  return acts
    .filter((act) => !isFrameworkActName(act.name) && !isAiRoomAct(act.name))
    .flatMap((act) => {
      const tool = mutationToolSchema(act as never, askedArguments(store.schema, act as never));
      const input = roomsOfferedIn(act, tool.inputSchema, rooms);
      if (!input) return [];
      const kept = argumentsNeverShown(store.schema, store.policy, seat, act as never);
      const properties = Object.fromEntries(Object.entries((input["properties"] ?? {}) as Record<string, JsonSchema>).filter(([name]) => !kept.has(name)));
      const required = ((input["required"] ?? []) as string[]).filter((name) => !kept.has(name));
      return [
        {
          name: act.name,
          title: act.title ?? act.name,
          description: tool.description,
          destructive: act.destructive === true || (act.severs?.length ?? 0) > 0,
          schema: { ...input, properties, required },
        },
      ];
    });
}

/** Records a seat sees, found by kind, words and exact values, a page at a time. */
export function findRecords(
  seen: Store<AnySchema>,
  seat: Principal,
  asked: { readonly kind?: string; readonly text?: string; readonly where?: Readonly<Record<string, unknown>>; readonly limit?: number; readonly offset?: number },
): { readonly records: readonly ApiRecord[]; readonly total: number; readonly next?: number } {
  const limit = Math.min(Math.max(asked.limit ?? 25, 1), 200);
  const offset = Math.max(asked.offset ?? 0, 0);
  type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;
  let nodes: Node[];
  if (asked.text && asked.text.trim() !== "") {
    const found = search(seen, asked.text, { principal: seat, limit: 1, ...(asked.kind ? { kinds: [asked.kind] } : {}) });
    nodes = found.matched.map((id) => seen.graph.getNode(id) as Node | undefined).filter((node): node is Node => node !== undefined);
  } else {
    nodes = (seen.graph.allNodes() as unknown as Node[]).filter((node) => (asked.kind ? node.kind === asked.kind : node.kind !== MESSAGE_KIND));
  }
  const where = Object.entries(asked.where ?? {});
  const matching = nodes.filter((node) => !isArchived(node) && !isAiMessage(node) && where.every(([key, value]) => JSON.stringify(node[key]) === JSON.stringify(value)));
  const page = matching.slice(offset, offset + limit).map((node) => recordOf(seen, node));
  return { records: page, total: matching.length, ...(offset + limit < matching.length ? { next: offset + limit } : {}) };
}

/** What one commit says to a hook's owner: each record it made or changed that the owner sees, once. */
export interface CommitEvent {
  readonly type: HookEvent;
  readonly at: string;
  readonly by: { readonly kind: string; readonly id?: string; readonly name?: string };
  readonly record: ApiRecord;
  /** On `record.changed`: the fields it changed, and what each held before. */
  readonly changed?: readonly string[];
  readonly before?: Readonly<Record<string, unknown>>;
}

/** The events a commit makes for a seat: from the ops as it may see them, each record as it reads it now. */
export function eventsOf(ops: readonly Operation[], seen: Store<AnySchema>): readonly CommitEvent[] {
  const touched = new Map<string, { created: boolean; changed: Set<string>; before: Record<string, unknown>; at: string; by: CommitEvent["by"] }>();
  for (const op of ops) {
    if (op.withheld || op.undoes !== undefined) continue;
    const by = { kind: op.author.kind, ...(op.author.id !== undefined ? { id: op.author.id } : {}), ...(op.author.name !== undefined ? { name: op.author.name } : {}) };
    const entry = (id: string) => {
      const had = touched.get(id) ?? { created: false, changed: new Set<string>(), before: {}, at: op.at, by };
      had.at = op.at;
      touched.set(id, had);
      return had;
    };
    for (const primitive of op.primitives) {
      if (primitive.op === "add-node") entry(primitive.node.id).created = true;
      else if (primitive.op === "patch-node") {
        const had = entry(primitive.id);
        for (const key of Object.keys(primitive.after)) {
          if (!had.changed.has(key)) had.before[key] = primitive.before[key];
          had.changed.add(key);
        }
      } else if (primitive.op === "splice-text") {
        const had = entry(primitive.id);
        had.changed.add(primitive.field);
      }
    }
  }
  const events: CommitEvent[] = [];
  for (const [id, what] of touched) {
    const node = seen.graph.getNode(id) as ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
    if (!node || isAiMessage(node)) continue;
    const record = recordOf(seen, node);
    if (node.kind === MESSAGE_KIND) {
      if (what.created) events.push({ type: "message.created", at: what.at, by: what.by, record });
      continue;
    }
    if (what.created) {
      events.push({ type: "record.created", at: what.at, by: what.by, record });
      continue;
    }
    // Only what the seat reads changed: a field its sight keeps from it is neither said nor counted.
    const changed = [...what.changed].filter((key) => key in node || key in what.before);
    if (changed.length === 0) continue;
    const before = Object.fromEntries(changed.filter((key) => key in what.before).map((key) => [key, what.before[key]]));
    events.push({ type: "record.changed", at: what.at, by: what.by, record, changed, before });
  }
  return events;
}

/** A delivery's body, as a receiver reads it. A message is said as Cloud says one; a record with what changed. */
export function payloadOf(event: CommitEvent, delivery: string, app: { readonly id: string; readonly name: string; readonly url?: string }): Record<string, unknown> {
  const base = { type: event.type, id: delivery, createdAt: new Date().toISOString(), app };
  if (event.type === "message.created") {
    const fields = event.record.fields;
    const said = (key: string) => (fields[key] !== undefined ? { [key]: fields[key] } : {});
    return {
      ...base,
      message: { id: event.record.id, room: fields["room"], ...said("about"), ...said("replyTo"), author: fields["author"], ...said("authorName"), ...said("authorKind"), body: fields["body"], at: fields["at"] ?? event.at },
    };
  }
  return { ...base, at: event.at, by: event.by, record: event.record, ...(event.changed ? { changed: event.changed, before: event.before ?? {} } : {}) };
}

const HEX = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** `Graview-Signature` for a body: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">`, keyed with the hook's secret. */
export async function signatureOf(secret: string, body: string, at = Math.floor(Date.now() / 1000)): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `t=${at},v1=${HEX(await crypto.subtle.sign("HMAC", key, encoder.encode(`${at}.${body}`)))}`;
}

const minted = (prefix: string, bytes = 16): string => `${prefix}_${HEX(crypto.getRandomValues(new Uint8Array(bytes)).buffer)}`;

/** Whose a hook is: the seat that made it, keyed as its sight is (`seatKeyOf`): its kind, id, roles, whom it acts for, the seat bounding it and the credential it came in on. */
const ownerKey = (seat: Principal): string => seatKeyOf(seat);

/** The seat a hook keeps: what judging a delivery needs, nothing of the request. */
const ownerOf = (seat: Principal): Principal => ({
  kind: seat.kind,
  ...(seat.id !== undefined ? { id: seat.id } : {}),
  ...(seat.roles ? { roles: seat.roles } : {}),
  ...(seat.name !== undefined ? { name: seat.name } : {}),
  ...(seat.onBehalfOf ? { onBehalfOf: seat.onBehalfOf } : {}),
  // A seat bounded by another's sight keeps its bound: every delivery is judged as it would be read.
  ...(seat.boundBy ? { boundBy: seat.boundBy } : {}),
  // And the record it came in on (`Principal.credential`): a delivery is judged as that credential would read it, and stops when it no longer may.
  ...(seat.credential !== undefined ? { credential: seat.credential } : {}),
});

/** A hook as the API says it: never its secret, but on the answer that made it. */
const hookOut = (hook: StoredHook, app: { readonly id: string; readonly name: string; readonly url?: string }) => ({
  id: hook.id,
  url: hook.url,
  events: hook.events,
  enabled: true,
  offReason: null,
  app,
  createdAt: hook.createdAt,
});

/** The app as this host names it: its id is its declared name, the one app a `graview serve` serves. */
const appOf = (app: GraviewApp<AnySchema>, request?: Request) => ({ id: app.name, name: app.name, ...(request ? { url: originOf(request) } : {}) });

/** Where the request came to: its Host, since a Node server hands the handler a path on localhost. */
const originOf = (request: Request): string => {
  const host = request.headers.get("host");
  const url = new URL(request.url, "http://localhost");
  return host ? `${url.protocol}//${host}` : url.origin;
};

export function hostApi(options: HostApiOptions = {}): HostApi {
  const hooks = options.hooks ?? memoryHooks();
  const send = options.fetch ?? ((url: string, init: RequestInit) => fetch(url, init));
  const retries = options.retriesMs ?? DELIVERY_RETRIES_MS;
  const gaveUp = options.gaveUp ?? ((hook, event, reason) => console.error(`graview serve: a ${event} for hook ${hook.id} was not delivered: ${reason}`));
  const waiting = new Set<ReturnType<typeof setTimeout>>();
  let closed = false;
  /** Where deliveries say the app is: the address the last request came to. */
  let origin: string | undefined;

  async function deliver(hook: StoredHook, event: HookEvent, body: string, delivery: string, attempt: number): Promise<void> {
    let reason: string;
    try {
      const response = await send(hook.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "graview-serve-webhooks/1.0",
          "graview-delivery": delivery,
          "graview-webhook": hook.id,
          "graview-signature": await signatureOf(hook.secret, body),
        },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      });
      if (response.status >= 200 && response.status < 300) return;
      reason = `answered ${response.status}`;
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
    const wait = retries[attempt];
    // Gone since: a removed hook is sent nothing more.
    if (closed || wait === undefined || !hooks.all().some((one) => one.id === hook.id)) {
      if (!closed) gaveUp(hook, event, reason);
      return;
    }
    const timer = setTimeout(() => {
      waiting.delete(timer);
      void deliver(hook, event, body, delivery, attempt + 1);
    }, wait);
    (timer as { unref?: () => void }).unref?.();
    waiting.add(timer);
  }

  return {
    ...(options.frameViews ? { frameViewMax: options.frameViews.max ?? FRAME_VIEW_MAX_BYTES } : {}),
    ...(options.frameViews
      ? {
          frameViewHandedTo: (seat: Principal, kept: ReadonlySet<string>) => {
            const all = options.frameViews!.store.list();
            const pushed = new Set(all.map((view) => view.name));
            const names = new Set(frameViewsHandedTo(all, seat, kept).map((view) => view.name));
            // A view that is not pushed here is the app's own, handed with it.
            return (name: string) => !pushed.has(name) || names.has(name);
          },
        }
      : {}),
    async answer(request, seat, context) {
      const url = new URL(request.url, "http://localhost");
      if (!url.pathname.startsWith("/api/")) return undefined;
      origin = originOf(request);
      const parts = url.pathname.slice("/api/".length).split("/").map((part) => decodeURIComponent(part));
      const app = appOf(context.app, request);
      const method = request.method;
      const asking = await seat();

      if (parts[0] === "apps") {
        if (parts.length === 1 && method === "GET") return json(200, { apps: [app] });
        // By its id, or its address: the one it declares, or where this host answers.
        if (parts[1] !== app.id && parts[1] !== context.app.address && parts[1]?.replace(/\/$/, "") !== app.url) return refuse(404, "not_found", `This host serves one app, ${app.id}; there is no app ${parts[1] ?? ""} here.`);
        if (parts.length === 2 && method === "GET") return json(200, app);
        const seen = context.seenFor(asking);
        if (parts[2] === "acts" && parts.length === 3 && method === "GET") return json(200, { app, acts: actsFor(context.store, asking) });
        if (parts[2] === "records" && parts.length === 3 && method === "GET") {
          let where: Record<string, unknown> | undefined;
          const said = url.searchParams.get("where");
          if (said) {
            try {
              where = JSON.parse(said) as Record<string, unknown>;
            } catch {
              return refuse(400, "invalid_request", "where is a JSON object of exact field values, such as {\"status\":\"open\"}.");
            }
            if (!where || typeof where !== "object" || Array.isArray(where)) return refuse(400, "invalid_request", "where is a JSON object of exact field values.");
          }
          const number = (name: string) => (url.searchParams.has(name) ? Number(url.searchParams.get(name)) : undefined);
          const kind = url.searchParams.get("kind") ?? undefined;
          const text = url.searchParams.get("text") ?? undefined;
          const limit = number("limit");
          const offset = number("offset");
          return json(200, { app, ...findRecords(seen, asking, { ...(kind ? { kind } : {}), ...(text ? { text } : {}), ...(where ? { where } : {}), ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}), ...(offset !== undefined && Number.isFinite(offset) ? { offset } : {}) }) });
        }
        if (parts[2] === "views" && parts.length === 3 && options.frameViews) {
          if (method !== "POST") return refuse(405, "invalid_request", `${method} is not answered at ${url.pathname}: a view is pushed with POST.`);
          return answerFrameView(request, options.frameViews, { app: context.app, store: context.store, named: app, may: context.mayAddViews?.(asking) === true, ...(context.views ? { views: context.views } : {}) });
        }
        if (parts[2] === "acts" && parts.length === 4 && method === "POST") {
          const act = parts[3]!;
          let body: { args?: unknown };
          try {
            const text = await request.text();
            body = text.length === 0 ? {} : (JSON.parse(text) as { args?: unknown });
          } catch {
            return refuse(400, "invalid_request", "The body is one JSON object: { \"args\": { … } }.");
          }
          const args = body.args === undefined ? {} : body.args;
          if (!args || typeof args !== "object" || Array.isArray(args)) return refuse(400, "invalid_request", "args is a JSON object of the act's arguments.");
          if (!actsFor(context.store, asking).some((one) => one.name === act)) return refuse(404, "not_found", `There is no act ${act} this seat may run here. GET /api/apps/${app.id}/acts lists the ones it may.`);
          const calls: MutationCall[] = [{ name: act, args: args as Record<string, unknown> }];
          const answer = await context.post(asking, JSON.stringify({ calls }));
          if (answer.status !== 200) return refuse(answer.status, String(answer.body["reason"] ?? "refused"), String(answer.body["error"] ?? "The act was refused."));
          const ops = (answer.body["ops"] ?? []) as readonly Operation[];
          const after = context.seenFor(asking);
          const ids = [...new Set(ops.flatMap((op) => (op.withheld ? [] : op.primitives.flatMap((primitive) => ("node" in primitive ? [primitive.node.id] : "id" in primitive ? [primitive.id] : [])))))];
          const records = ids.flatMap((id) => {
            const node = after.graph.getNode(id) as ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
            return node ? [recordOf(after, node)] : [];
          });
          // How full the app's history is, as the wire said it to this seat alone (`historyFull`).
          const historyFull = answer.body["historyFull"];
          return json(200, { ok: true, act, batch: answer.body["batch"], records, ...(typeof historyFull === "string" ? { historyFull } : {}) });
        }
        return refuse(404, "not_found", `Nothing at ${url.pathname}.`);
      }

      if (parts[0] === "hooks") {
        const mine = () => hooks.all().filter((hook) => ownerKey(hook.owner) === ownerKey(asking));
        if (parts.length === 1 && method === "GET") return json(200, { hooks: mine().map((hook) => hookOut(hook, app)) });
        if (parts.length === 1 && method === "POST") {
          let body: { app?: unknown; workspace?: unknown; url?: unknown; events?: unknown };
          try {
            const text = await request.text();
            body = text.length === 0 ? {} : (JSON.parse(text) as typeof body);
          } catch {
            return refuse(400, "invalid_request", "The body is one JSON object: { app, url, events }.");
          }
          if ((body.app === undefined) === (body.workspace === undefined)) return refuse(400, "invalid_request", "Name exactly one of app or workspace.");
          if (body.workspace !== undefined || body.app !== app.id) return refuse(404, "not_found", `This host serves one app, ${app.id}, and no workspace.`);
          let target: URL;
          try {
            target = new URL(String(body.url));
          } catch {
            return refuse(400, "invalid_url", "url is the address to post each event to, http or https.");
          }
          if ((target.protocol !== "https:" && target.protocol !== "http:") || target.username !== "" || target.password !== "") return refuse(400, "invalid_url", "url is an http or https address, with no name or password in it.");
          const events = body.events === undefined ? (["message.created"] as HookEvent[]) : body.events;
          if (!Array.isArray(events) || events.length === 0 || events.some((event) => !(HOOK_EVENTS as readonly unknown[]).includes(event))) {
            return refuse(400, "invalid_events", `events is a list of ${HOOK_EVENTS.join(", ")}.`);
          }
          const own = mine();
          if (own.length >= HOOKS_PER_SEAT) return refuse(409, "too_many", `A seat has at most ${HOOKS_PER_SEAT} hooks on this host: remove one first.`);
          if (own.filter((hook) => hook.app === app.id).length >= HOOKS_PER_APP) return refuse(409, "too_many_here", `A seat has at most ${HOOKS_PER_APP} hooks on one app: remove one first.`);
          const hook: StoredHook = {
            id: minted("whk", 12),
            app: app.id,
            url: target.href,
            events: [...new Set(events as HookEvent[])],
            owner: ownerOf(asking),
            secret: minted("whsec", 24),
            createdAt: new Date().toISOString(),
          };
          hooks.put(hook);
          return json(201, { ...hookOut(hook, app), secret: hook.secret });
        }
        if (parts.length === 2) {
          const hook = mine().find((one) => one.id === parts[1]);
          if (!hook) return refuse(404, "not_found", "No hook of this seat's has that id.");
          if (method === "GET") return json(200, hookOut(hook, app));
          if (method === "DELETE") {
            hooks.remove(hook.id);
            return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*" } });
          }
        }
        return refuse(405, "invalid_request", `${method} is not answered at ${url.pathname}.`);
      }
      return refuse(404, "not_found", `Nothing at ${url.pathname}.`);
    },

    committed(ops, context) {
      if (closed) return;
      const all = hooks.all();
      if (all.length === 0 || ops.length === 0) return;
      const app = { ...appOf(context.app), ...(origin ? { url: origin } : {}) };
      // One judging per owner, however many hooks they made.
      const byOwner = new Map<string, StoredHook[]>();
      for (const hook of all) if (hook.app === app.id) byOwner.set(ownerKey(hook.owner), [...(byOwner.get(ownerKey(hook.owner)) ?? []), hook]);
      for (const owned of byOwner.values()) {
        const owner = owned[0]!.owner;
        let events: readonly CommitEvent[];
        try {
          events = eventsOf(context.shown(owner, ops), context.seenFor(owner));
        } catch (error) {
          console.error("graview serve: a commit could not be judged for its hooks:", error);
          continue;
        }
        for (const event of events) {
          for (const hook of owned) {
            if (!hook.events.includes(event.type)) continue;
            const delivery = minted("whd", 12);
            void deliver(hook, event.type, JSON.stringify(payloadOf(event, delivery, app)), delivery, 0);
          }
        }
      }
    },

    close() {
      closed = true;
      for (const timer of waiting) clearTimeout(timer);
      waiting.clear();
    },
  };
}
