import type { GraviewApp } from "../app.js";
import type { AnyMutationDefinition } from "../mutations/types.js";
import type { Policy } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { foldedAppOfSchema, foldRooms, isRoomsOwn, unfoldedApp } from "./kind.js";
import { ANY_RECORD, type AppRooms } from "./shape.js";
import type { TalkOptions, TalkSettings, TalkSwitch } from "./talk-shape.js";

/*
 * HOST-SUPPLIED ROOMS (Graview HQ feature:f-talk-to-the-app): the standard
 * set a host turns on with one switch, merged with whatever rooms the app
 * declares, and folded in where the store is opened — so a store, the
 * server's and the page's alike, has the message kind, the acts and the
 * sights for them without the app declaring a room.
 */

/** The room for everybody in the app. */
export const EVERYONE_ROOM = "everyone";
/** The thread on any record. */
export const COMMENTS_ROOM = "comments";
/** The room to the owners: requests and problem reports, each seen by whoever sent it and the owners. */
export const OWNERS_ROOM = "owners";

/** The standard set: a room for everybody, a thread on any record, and a room to the owners. */
export const STANDARD_ROOMS: AppRooms = {
  [EVERYONE_ROOM]: { title: "Everyone", description: "One room for everybody in the app." },
  [COMMENTS_ROOM]: { title: "Comments", about: ANY_RECORD },
  [OWNERS_ROOM]: { title: "To the owners", description: "Requests and problem reports, seen by you and the app's owners.", to: "owners" },
};

/** The switch said in full, or undefined where talk is off: `true` is the standard set, visitors kept out. */
export function talkOptionsOf(talk: TalkSwitch | undefined): TalkOptions | undefined {
  if (talk === undefined || talk === false) return undefined;
  return talk === true ? {} : talk;
}

/** What a store keeps of a switch that is on. */
export const talkSettingsOf = (options: TalkOptions): TalkSettings => ({ visitors: options.visitors === "limited" ? "limited" : false, ...(options.visitorPictures === true ? { visitorPictures: true as const } : {}) });

/**
 * THE ROOMS AN APP HAS WITH ITS HOST'S: the app's own first, as declared,
 * then the host's — each but one whose word the app already uses, and of the
 * standard set, the room for everybody only where the app has no room for
 * the whole app of its own, and the room to the owners only where it has no
 * such room. A thread on any record stands only where a kind has no thread
 * of its own (`threadRoomsFor`).
 */
export function talkRooms(declared: AppRooms | undefined, options: TalkOptions): AppRooms {
  const own = declared ?? {};
  const host = options.rooms === undefined || options.rooms === "standard" ? STANDARD_ROOMS : options.rooms;
  const standard = host === STANDARD_ROOMS;
  const ownValues = Object.values(own);
  const out: Record<string, AppRooms[string]> = { ...own };
  for (const [id, room] of Object.entries(host)) {
    if (id in own) continue;
    if (standard && id === EVERYONE_ROOM && ownValues.some((one) => !one.about && one.to === undefined)) continue;
    if (standard && id === OWNERS_ROOM && ownValues.some((one) => one.to === "owners")) continue;
    out[id] = room;
  }
  return out;
}

/** Each app's folds with its host's talk, by what was said: one schema for one switch, so every store opened with it agrees. */
const TALKED = new WeakMap<object, Map<string, GraviewApp<AnySchema>>>();

/**
 * AN APP WITH ITS HOST'S ROOMS FOLDED IN: the app as declared, folded with
 * the rooms `talkRooms` says. Talk off, it is the app as it was. Asked
 * twice with the same switch, the same app comes back.
 */
export function withTalk<A extends GraviewApp<AnySchema>>(app: A, talk: TalkSwitch | undefined): A {
  const options = talkOptionsOf(talk);
  if (!options || !app.schema?.tryDefinition) return app;
  const base = unfoldedApp(app) as A;
  const rooms = talkRooms(base.rooms, options);
  const settings = talkSettingsOf(options);
  const key = JSON.stringify([rooms, settings]);
  let made = TALKED.get(base);
  if (!made) TALKED.set(base, (made = new Map()));
  const held = made.get(key);
  if (held) return held as A;
  const folded = foldRooms(base, rooms, settings);
  made.set(key, folded);
  return folded;
}

/** A policy with the framework's grants and sights swapped for another fold's. */
function refolded(policy: Policy, from: Policy | undefined): Policy {
  const sees = [...(policy.sees ?? []).filter((sight) => !isRoomsOwn(sight)), ...(from?.sees ?? []).filter((sight) => isRoomsOwn(sight))];
  return { ...policy, grants: [...policy.grants.filter((grant) => !isRoomsOwn(grant)), ...(from?.grants ?? []).filter((grant) => isRoomsOwn(grant))], ...(sees.length > 0 ? { sees } : {}) };
}

/** What a store is opened from: its schema, acts and policy. */
interface StoreParts {
  readonly schema: AnySchema;
  readonly mutations?: readonly AnyMutationDefinition<AnySchema>[] | undefined;
  readonly policy?: Policy | undefined;
  readonly talk?: TalkSwitch | undefined;
}

/**
 * A STORE'S PARTS WITH ITS HOST'S TALK FOLDED IN: the schema, acts and
 * policy of `withTalk` for the app the schema was folded for, where the
 * store was opened with talk on. The acts and policy the host handed are
 * kept, the framework's own in them swapped for the fold's. A schema no
 * fold made, or talk off, comes back as handed.
 */
export function talkedParts<P extends StoreParts>(parts: P): P {
  if (!talkOptionsOf(parts.talk)) return parts;
  const app = foldedAppOfSchema(parts.schema);
  if (!app) return parts;
  const talked = withTalk(app, parts.talk);
  if (talked === app) return parts;
  const mutations = parts.mutations === undefined ? undefined : parts.mutations === app.mutations ? talked.mutations : [...parts.mutations.filter((act) => !isRoomsOwn(act)), ...(talked.mutations ?? []).filter((act) => isRoomsOwn(act))];
  // A store handed no policy takes the fold's, so Talk's own door is there beside what the app's members may do.
  const policy = parts.policy === undefined ? talked.policy : parts.policy === app.policy ? talked.policy : refolded(parts.policy, talked.policy);
  return { ...parts, schema: talked.schema, ...(mutations ? { mutations } : {}), ...(policy ? { policy } : {}) };
}
