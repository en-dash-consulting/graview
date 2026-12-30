import { boundsMade, MOST_BOUNDS, NO_SEAT, seatsOf, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { seatOfTab } from "../../src/live/sockets.js";

/**
 * A SEAT MADE AGAIN MAKES AT MOST ITS BOUNDS (`Principal.boundBy`). A seat
 * bounded by another's sight is made again — without its tab, or as another
 * app reads it — bound by bound through one helper (`boundsMade`), which
 * makes `MOST_BOUNDS` of them at most and makes one past them as the seat
 * that sees nothing. However deep the bounds it is handed, what is made is
 * judged as the least it could be, as the seat it was made from is.
 */
const deep = (depth: number): Principal => {
  let seat: Principal = { kind: "human", id: "user:last", roles: ["member"] };
  for (let at = 0; at < depth; at += 1) seat = { kind: "human", id: `user:${at}`, roles: ["member"], session: `tab:${at}`, boundBy: seat } as Principal;
  return seat;
};
const boundsIn = (seat: Principal | undefined): number => {
  let count = 0;
  for (let at = seat?.boundBy; at !== undefined && count <= 100; at = at.boundBy) count += 1;
  return count;
};

describe("a seat made again", () => {
  it("is made whole, its bounds and all, where they are no deeper than the most", () => {
    const seat = deep(3);
    const made = boundsMade(seat, (one, below, bound) => ({ ...one, ...(below ? { onBehalfOf: below } : {}), ...(bound ? { boundBy: bound } : {}) }));
    expect(made).toEqual(seat);
    expect(seatOfTab(seat)).toEqual(JSON.parse(JSON.stringify(seat, (key, value) => (key === "session" ? undefined : value))));
  });

  it("makes no more than the most bounds of a seat bounded however deep, and is judged as the seat that sees nothing", () => {
    for (const depth of [MOST_BOUNDS + 1, 50, 100_000]) {
      const seat = deep(depth);
      const tab = seatOfTab(seat);
      expect(boundsIn(tab)).toBeLessThanOrEqual(MOST_BOUNDS + 1);
      expect(seatsOf(tab)).toEqual([NO_SEAT]);
      expect(seatsOf(seat)).toEqual([NO_SEAT]);
    }
  });

  it("makes a bound said as anything but a seat as the seat that sees nothing, and keeps the seat bounded", () => {
    for (const odd of ["user:x", 1, true]) {
      const seat = { kind: "human", id: "user:odd", roles: ["member"], boundBy: odd } as unknown as Principal;
      const tab = seatOfTab(seat);
      expect(tab.boundBy).toEqual(NO_SEAT);
      expect(seatsOf(tab)).toContainEqual(NO_SEAT);
    }
  });

  it("makes a seat whose bound comes back to it, and judges it as the seat that sees nothing", () => {
    const seat = { kind: "human", id: "user:loop", roles: ["member"] } as { -readonly [K in keyof Principal]: Principal[K] };
    seat.boundBy = { kind: "human", id: "user:other", roles: ["member"], boundBy: seat } as Principal;
    const tab = seatOfTab(seat as Principal);
    expect(boundsIn(tab)).toBeLessThanOrEqual(MOST_BOUNDS + 1);
    expect(seatsOf(tab)).toEqual([NO_SEAT]);
  });
});
