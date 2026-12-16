// @vitest-environment jsdom
import type { ViewerState } from "@graview/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { roomReadsFor } from "../../src/room-reads.js";

/*
 * A ROOM READ ELSEWHERE SHOWS READ ON A PAGE LEFT OPEN (Graview HQ
 * feature:f-room-reads-follow-other-pages). The markers were read from the
 * host's viewer state once, when a page made its store, so a phone's app
 * kept open across a switch, or a browser tab, showed a room unread after
 * the person read it on another device. A page shown again reads them
 * again, merged forward, once for the several events a show fires.
 */

const ROOMS = "graview:rooms";

/** One person's viewer state as a host keeps it, seen from one device: every device reads and writes the same values. */
function hostKept(kept: Record<string, Record<string, string>>): ViewerState & { reads: number } {
  const device = {
    reads: 0,
    async read(view: string) {
      device.reads++;
      return { ...(kept[view] ?? {}) };
    },
    async write(view: string, key: string, value: string | null) {
      const held = (kept[view] ??= {});
      if (value === null) delete held[key];
      else held[key] = value;
      return { ok: true as const };
    },
  };
  return device;
}

const settled = () => new Promise<void>((done) => setTimeout(done, 0));
let visibility: DocumentVisibilityState = "visible";
const show = (event: "visibilitychange" | "pageshow" | "focus" | "online") => {
  if (event === "visibilitychange") document.dispatchEvent(new Event("visibilitychange"));
  else window.dispatchEvent(new Event(event));
};
/** Time passing on the page, past the moment of its last read. */
const later = (ms = 60_000) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a room read on another page or device, by the same person", () => {
  it("shows read on a page already open within one show event, with no reload", async () => {
    const kept: Record<string, Record<string, string>> = { [ROOMS]: { household: "2026-12-16T08:00:00.000Z" } };
    const phone = roomReadsFor(hostKept(kept), "nora");
    const unsubscribe = phone.subscribe(() => undefined);
    await settled();
    expect(phone.get().household).toBe("2026-12-16T08:00:00.000Z");

    // Away from the app, Nora reads the room on her laptop.
    visibility = "hidden";
    show("visibilitychange");
    const laptop = roomReadsFor(hostKept(kept), "nora");
    laptop.mark("household", "2026-12-16T09:30:00.000Z");
    await settled();
    expect(phone.get().household).toBe("2026-12-16T08:00:00.000Z");

    later();
    visibility = "visible";
    show("visibilitychange");
    await settled();
    expect(phone.get().household).toBe("2026-12-16T09:30:00.000Z");
    unsubscribe();
    laptop.dispose();
  });

  for (const event of ["pageshow", "focus", "online"] as const) {
    it(`is read again on ${event}`, async () => {
      const kept: Record<string, Record<string, string>> = {};
      const phone = roomReadsFor(hostKept(kept), "nora");
      const told = vi.fn();
      phone.subscribe(told);
      await settled();
      roomReadsFor(hostKept(kept), "nora").mark("household@task-1", "2026-12-16T09:30:00.000Z");
      later();
      show(event);
      await settled();
      expect(phone.get()["household@task-1"]).toBe("2026-12-16T09:30:00.000Z");
      expect(told).toHaveBeenCalled();
      phone.dispose();
    });
  }
});

describe("a marker never moves backward", () => {
  it("keeps what this page marked later than what the host answers", async () => {
    const kept: Record<string, Record<string, string>> = { [ROOMS]: { household: "2026-12-16T08:00:00.000Z", garden: "2026-12-16T07:00:00.000Z" } };
    const host = hostKept(kept);
    const phone = roomReadsFor(host, "nora");
    phone.subscribe(() => undefined);
    await settled();
    // This page reads the room further; its write is lost, so the host still says the earlier instant.
    vi.spyOn(host, "write").mockResolvedValue({ ok: true });
    phone.mark("household", "2026-12-16T10:00:00.000Z");
    // Another device read the garden further meanwhile.
    kept[ROOMS]!.garden = "2026-12-16T09:00:00.000Z";
    later();
    show("focus");
    await settled();
    expect(phone.get()).toEqual({ household: "2026-12-16T10:00:00.000Z", garden: "2026-12-16T09:00:00.000Z" });
    phone.dispose();
  });

  it("does not tell its listeners when a read moves nothing", async () => {
    const kept: Record<string, Record<string, string>> = { [ROOMS]: { household: "2026-12-16T08:00:00.000Z" } };
    const phone = roomReadsFor(hostKept(kept), "nora");
    const told = vi.fn();
    phone.subscribe(told);
    await settled();
    const before = phone.get();
    told.mockClear();
    later();
    show("pageshow");
    await settled();
    expect(told).not.toHaveBeenCalled();
    expect(phone.get()).toBe(before);
    phone.dispose();
  });
});

describe("a host that answers nothing", () => {
  it("leaves the markers as they were", async () => {
    const host = hostKept({});
    vi.spyOn(host, "read").mockResolvedValue(null as never);
    const rejected = vi.fn();
    process.on("unhandledRejection", rejected);
    const phone = roomReadsFor(host, "nora");
    phone.mark("household", "2026-12-16T09:30:00.000Z");
    await settled();
    await settled();
    process.off("unhandledRejection", rejected);
    expect(rejected).not.toHaveBeenCalled();
    expect(phone.get()).toEqual({ household: "2026-12-16T09:30:00.000Z" });
    phone.dispose();
  });
});

describe("one show is one read", () => {
  it("reads once for the several events a show fires together", async () => {
    const host = hostKept({});
    const phone = roomReadsFor(host, "nora");
    phone.subscribe(() => undefined);
    await settled();
    const first = host.reads;
    later();
    show("visibilitychange");
    show("pageshow");
    show("focus");
    show("online");
    await settled();
    expect(host.reads).toBe(first + 1);
    phone.dispose();
  });

  it("reads again on a show soon after the last read answered", async () => {
    const kept: Record<string, Record<string, string>> = {};
    const phone = roomReadsFor(hostKept(kept), "nora");
    phone.subscribe(() => undefined);
    await settled();
    // Back from a window beside this one, a moment after the last read answered.
    roomReadsFor(hostKept(kept), "nora").mark("household", "2026-12-16T09:30:00.000Z");
    later(400);
    show("focus");
    await settled();
    expect(phone.get().household).toBe("2026-12-16T09:30:00.000Z");
    phone.dispose();
  });

  it("does not read while the page is hidden", async () => {
    const host = hostKept({});
    const phone = roomReadsFor(host, "nora");
    phone.subscribe(() => undefined);
    await settled();
    const first = host.reads;
    later();
    visibility = "hidden";
    show("visibilitychange");
    await settled();
    expect(host.reads).toBe(first);
    phone.dispose();
  });
});

describe("listeners are removed", () => {
  it("removes the page's listeners when the store is disposed, and a show reads nothing after", async () => {
    const added = vi.spyOn(window, "addEventListener");
    const removed = vi.spyOn(window, "removeEventListener");
    const docRemoved = vi.spyOn(document, "removeEventListener");
    const host = hostKept({});
    const phone = roomReadsFor(host, "nora");
    phone.subscribe(() => undefined);
    await settled();
    const listened = added.mock.calls.map(([event]) => event);
    expect(listened).toEqual(expect.arrayContaining(["pageshow", "focus", "online"]));
    phone.dispose();
    for (const event of ["pageshow", "focus", "online"]) expect(removed.mock.calls.map(([name]) => name)).toContain(event);
    expect(docRemoved.mock.calls.map(([name]) => name)).toContain("visibilitychange");
    const reads = host.reads;
    later();
    show("visibilitychange");
    show("focus");
    await settled();
    expect(host.reads).toBe(reads);
  });

  it("forgets a disposed store, so the next page part is handed a fresh one", async () => {
    const host = hostKept({});
    const phone = roomReadsFor(host, "nora");
    phone.dispose();
    expect(roomReadsFor(host, "nora")).not.toBe(phone);
    roomReadsFor(host, "nora").dispose();
  });

  it("removes them when the last listener leaves", async () => {
    const host = hostKept({});
    const phone = roomReadsFor(host, "nora");
    const one = phone.subscribe(() => undefined);
    const two = phone.subscribe(() => undefined);
    await settled();
    one();
    const reads = host.reads;
    later();
    show("focus");
    await settled();
    expect(host.reads).toBe(reads + 1);
    two();
    later();
    show("focus");
    await settled();
    expect(host.reads).toBe(reads + 1);
  });
});
