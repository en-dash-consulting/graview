import { describe, expect, it } from "vitest";
import { paceOf } from "../../src/host/present.js";

/**
 * A PRESENTER VIEW SAYS THE PACE AGAINST PLANNED MINUTES (Graview HQ
 * feature:f-present-lead-and-follow): each slide's `data-minutes`, summed up
 * to the slide shown, against the time since the timer started — ahead
 * before the slide's planned start, behind past its planned end, on pace
 * between, and nothing where no slide plans any.
 */
describe("the pace a presenter view says", () => {
  const minutes = [2, 1, 1, 1];
  const min = 60_000;
  it("is on pace while the time is within the slide's planned minutes", () => {
    expect(paceOf(minutes, 0, 1 * min)).toBe("On pace for 5 planned");
    expect(paceOf(minutes, 1, 2.5 * min)).toBe("On pace for 5 planned");
  });
  it("is ahead before the slide's planned start, and behind past its planned end", () => {
    expect(paceOf(minutes, 2, 1 * min)).toBe("2 min ahead of 5 planned");
    expect(paceOf(minutes, 0, 5 * min)).toBe("3 min behind 5 planned");
    expect(paceOf(minutes, 0, 2.2 * min)).toBe("1 min behind 5 planned");
  });
  it("is said by nobody where no slide plans any minutes", () => {
    expect(paceOf([0, 0], 1, 10 * min)).toBeNull();
    expect(paceOf([], 0, 0)).toBeNull();
  });
});
