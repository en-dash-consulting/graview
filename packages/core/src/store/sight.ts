import { isPlaceless } from "../rooms/kind.js";
import { isSystem, seatsOf } from "../permissions/policy.js";
import { fieldsJudged, partialSight, sightReaches } from "../permissions/sight.js";
import { nextFlipOf } from "../permissions/conditions/time.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { PUBLISHING } from "../publish.js";
import type { Store } from "../store.js";
import { HUMAN, KEPT_KINDS_SEATS, keptKindsSeat } from "./common.js";

/*
 * SIGHT AND SERVING: the kinds a seat is kept from, and the sight clock
 * that moves what a seat sees with time alone (`kindsKeptFrom`,
 * `nextSightFlip`, `tickSight`). Each is a `Store` method, moved
 * here whole, its `this` the store.
 */

export const SIGHT_METHODS = {
  kindsKeptFrom<S extends AnySchema>(this: Store<S>, principal: Principal = HUMAN): ReadonlySet<string> {
    // Kept for the seat as it is bound now (`seatedIn`): a binding, and its undo, is another seat's answer.
    principal = this.seated(principal);
    const all = this.log.all();
    const state = `${this.told}|${this.log.length}|${all.at(-1)?.id ?? ""}|${fieldsJudged(this) ? 1 : 0}|${PUBLISHING.act ? 1 : 0}`;
    if (this.keptKinds?.state !== state) this.keptKinds = { state, seats: new Map() };
    const seats = this.keptKinds.seats;
    const seat = keptKindsSeat(principal);
    if (seat === undefined) return this.kindsKeptNow(principal);
    let kept = seats.get(seat);
    if (!kept) {
      kept = this.kindsKeptNow(principal);
      if (seats.size >= KEPT_KINDS_SEATS) seats.clear();
      seats.set(seat, kept);
    }
    return new Set(kept);
  },

  kindsKeptNow<S extends AnySchema>(this: Store<S>, principal: Principal): ReadonlySet<string> {
    const kept = new Set<string>();
    // The framework's own kinds — a room's messages — stand on no list, district, home or export: they are read in their room (Graview HQ feature:f-chat-rooms).
    for (const definition of this.schema.definitions) if (isPlaceless(definition)) kept.add(definition.kind);
    for (const [name, module] of this.modules.administered) {
      if (this.mayAdminister(name, principal)) continue;
      for (const kind of module.kinds ?? []) kept.add(kind);
    }
    /*
     * A KIND THE POLICY SAYS THIS SEAT SEES NONE OF, and may not begin: no
     * district, no tab, no "none yet". Somebody browsing a showroom has no
     * test drives to see and none to book, and a Test drives page that said
     * "none yet — waiting for shoppers" was a page about other people.
     */
    const sights = this.policy?.sees ?? [];
    if (sights.length > 0 && !isSystem(principal)) {
      // What the policy offers, read-only or not: a read-only store keeps nothing more from a seat.
      const creatable = new Set((this.readOnly ? this.offeredTo(principal) : this.permittedMutations(principal)).flatMap((mutation) => mutation.creates ?? []));
      // A sight that shows only some fields shows nothing until they can be judged, as `sees` says (Roadmap f-field-sight).
      const judged = fieldsJudged(this);
      // Every kind: once a policy says who sees what, a kind no sight names is seen by nobody.
      for (const kind of this.schema.kinds as readonly string[]) {
        // Bounded by another seat's sight: a kind both seats may see some record of (Graview HQ feature:f-seat-bounded-by-another-seat).
        const seeing = seatsOf(principal).every((seat) => isSystem(seat) || sights.some((sight) => sight.kinds.includes(kind) && sightReaches(this.policy, sight, seat, kind) && ((!sight.own && !sight.via && !sight.heldIn) || seat.id !== undefined) && (judged || !partialSight(sight))));
        if (!seeing && !creatable.has(kind)) kept.add(kind);
      }
    }
    return kept;
  },

  nextSightFlip<S extends AnySchema>(this: Store<S>): number | undefined {
    if (!this.readsClock()) return undefined;
    const revision = this.graph.revision;
    if (this.flipAt?.revision !== revision || this.flipAt.at !== this.sightAt) {
      const graph = this.graph as unknown as { nodesOfKind(kind: string, options?: { archived: "all" }): readonly { readonly id: string; readonly kind: string }[] };
      const next = nextFlipOf(this.policy?.sees ?? [], (kind) => graph.nodesOfKind(kind, { archived: "all" }), this.sightAt, this.dayTimeZone);
      this.flipAt = { revision, at: this.sightAt, next };
    }
    return this.flipAt.next;
  },

  /** Moves the sight clock to the wall clock when it has passed the next flip; told to subscribers once the read that found it is done. */
  sightClockDue<S extends AnySchema>(this: Store<S>): void {
    // Asked before the graph is made (a getter read while the store is built): nothing judged yet.
    if (this.graph === undefined || !this.readsClock()) return;
    const next = this.nextSightFlip();
    if (next === undefined) return;
    const wall = this.wallClock();
    if (wall < next) return;
    this.moveSight(wall);
    if (this.sightToTell) return;
    this.sightToTell = true;
    queueMicrotask(() => {
      if (!this.sightToTell) return;
      this.sightToTell = false;
      this.tellSightMoved();
    });
  },

  /** The clock moved to `at`: every reading moves with it (`version`), and the epoch a kept served log is checked against. */
  moveSight<S extends AnySchema>(this: Store<S>, at: number): void {
    this.sightAt = at;
    this.sightEpoch += 1;
    this.told += 1;
    this.flipAt = undefined;
  },

  tickSight<S extends AnySchema>(this: Store<S>, now: Date | string | number = this.wallClock()): boolean {
    const at = typeof now === "number" ? now : new Date(now).getTime();
    if (Number.isNaN(at) || !this.readsClock()) return false;
    const next = this.nextSightFlip();
    // Forward past the next flip, or back past any: back is judged as a clock never seen, every reading moved.
    const moved = at < this.sightAt ? true : next !== undefined && at >= next;
    if (!moved) {
      this.sightAt = at;
      this.flipAt = undefined;
      return false;
    }
    this.moveSight(at);
    this.sightToTell = false;
    this.tellSightMoved();
    return true;
  },
} satisfies Pick<Store<AnySchema>, "kindsKeptFrom" | "kindsKeptNow" | "nextSightFlip" | "sightClockDue" | "moveSight" | "tickSight">;
