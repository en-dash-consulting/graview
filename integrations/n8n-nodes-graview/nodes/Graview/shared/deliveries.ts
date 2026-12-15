import { createHmac, timingSafeEqual } from 'crypto';

/**
 * WHAT THE TRIGGER DOES WITH A DELIVERY: checks it came from the host that
 * holds the secret, drops one it already took (a retry carries the same
 * `Graview-Delivery`), drops a change older than one it already took for
 * the same record (delivery order is not guaranteed; `at` is), and says
 * whether it is what this trigger listens for.
 */

/** The events a host sends a hook. */
export type HookEvent = 'message.created' | 'record.created' | 'record.changed';

/** What a person chose the trigger to fire on. */
export interface TriggerChoice {
	readonly event: 'message' | 'recordAdded' | 'recordChanged' | 'fieldReaches';
	/** Only records of this kind; empty for any. */
	readonly kind?: string;
	/** Only messages in this room; empty for any. */
	readonly room?: string;
	/** On `fieldReaches`: the field, and the value it reaches. */
	readonly field?: string;
	readonly value?: string;
}

/** The events a hook asks its host for, for a choice. */
export function eventsFor(choice: TriggerChoice): HookEvent[] {
	switch (choice.event) {
		case 'message':
			return ['message.created'];
		case 'recordAdded':
			return ['record.created'];
		case 'recordChanged':
			return ['record.changed'];
		case 'fieldReaches':
			// A record made at the value has reached it too.
			return ['record.created', 'record.changed'];
	}
}

/** Most seconds a delivery's signature may be old: five minutes, as the hooks API says. */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

/**
 * Whether `Graview-Signature` (`t=<unix seconds>,v1=<hex>`) is the HMAC-SHA256
 * of `<t>.<raw body>` keyed with the secret, made no more than five minutes
 * from now. Over the raw bytes received, before any JSON parsing.
 */
export function signatureHolds(secret: string, header: string | undefined, raw: string | Buffer, nowSeconds = Math.floor(Date.now() / 1000), tolerance = SIGNATURE_TOLERANCE_SECONDS): boolean {
	if (!secret || !header) return false;
	const parts: Record<string, string> = {};
	for (const part of header.split(',')) {
		const at = part.indexOf('=');
		if (at > 0) parts[part.slice(0, at).trim()] = part.slice(at + 1).trim();
	}
	const t = Number(parts.t);
	if (!Number.isFinite(t) || Math.abs(nowSeconds - t) > tolerance) return false;
	const expected = createHmac('sha256', secret).update(`${parts.t}.`).update(raw).digest('hex');
	const given = parts.v1 ?? '';
	return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** What the trigger remembers between deliveries: the ids it took, and the latest change it took of each record. */
export interface DeliveryMemory {
	seen?: string[];
	latest?: Record<string, string>;
}

/** How many delivery ids are remembered: enough to cover a host's retries of the last while. */
export const REMEMBERED_DELIVERIES = 500;
/** How many records' latest change is remembered. */
export const REMEMBERED_RECORDS = 1000;

/** A delivery's body, as the trigger reads it. */
export interface DeliveryBody {
	readonly type?: string;
	readonly id?: string;
	readonly createdAt?: string;
	readonly at?: string;
	readonly record?: { readonly id?: string; readonly kind?: string; readonly fields?: Record<string, unknown> };
	readonly changed?: readonly string[];
	readonly before?: Record<string, unknown>;
	readonly message?: { readonly id?: string; readonly room?: string; readonly at?: string };
}

/**
 * Takes a delivery into memory: `repeat` for one already taken, `stale` for
 * a change to a record older than one already taken, `new` otherwise — and
 * only `new` is remembered.
 */
export function admit(memory: DeliveryMemory, delivery: string | undefined, body: DeliveryBody): 'new' | 'repeat' | 'stale' {
	const seen = (memory.seen ??= []);
	const id = delivery ?? body.id;
	if (id !== undefined && seen.includes(id)) return 'repeat';
	const record = body.type === 'record.changed' || body.type === 'record.created' ? body.record?.id : undefined;
	const at = body.at ?? body.createdAt;
	if (record !== undefined && at !== undefined) {
		const latest = (memory.latest ??= {});
		const had = latest[record];
		if (had !== undefined && Date.parse(at) < Date.parse(had)) return 'stale';
		delete latest[record];
		latest[record] = at;
		const keys = Object.keys(latest);
		for (const old of keys.slice(0, Math.max(0, keys.length - REMEMBERED_RECORDS))) delete latest[old];
	}
	if (id !== undefined) {
		seen.push(id);
		if (seen.length > REMEMBERED_DELIVERIES) seen.splice(0, seen.length - REMEMBERED_DELIVERIES);
	}
	return 'new';
}

/** A field's value as a person types it into the trigger: a string as it is, anything else as JSON. */
const typed = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));

/** Whether a delivery is one this trigger fires on. */
export function matches(choice: TriggerChoice, body: DeliveryBody): boolean {
	const kind = choice.kind?.trim();
	if (choice.event === 'message') {
		if (body.type !== 'message.created') return false;
		const room = choice.room?.trim();
		return !room || body.message?.room === room;
	}
	if (kind && body.record?.kind !== kind) return false;
	if (choice.event === 'recordAdded') return body.type === 'record.created';
	if (choice.event === 'recordChanged') return body.type === 'record.changed';
	// A field reaching a value: it holds the value now, and did not before this change.
	const field = choice.field?.trim();
	if (!field) return false;
	const now = body.record?.fields?.[field];
	if (now === undefined || typed(now) !== (choice.value ?? '')) return false;
	if (body.type === 'record.created') return true;
	if (body.type !== 'record.changed' || !body.changed?.includes(field)) return false;
	return typed(body.before?.[field]) !== (choice.value ?? '');
}
