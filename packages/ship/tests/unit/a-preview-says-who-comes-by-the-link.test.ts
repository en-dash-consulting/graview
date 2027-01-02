import { describe, expect, it } from "vitest";
import { linkSeatHanded } from "../../src/serve-preview.js";

/*
 * A PREVIEW SAYS WHO COMES BY THE LINK (Graview HQ feature:f-chat-rooms).
 * The page's composer says where people who open the app's link read a
 * room; the preview hands the page who they are. The host's word is
 * handed as said; a preview only this machine reaches, believing no other
 * seat, says nobody; one other machines reach says nothing, and the
 * framework's own rule — the link's people read by default — holds.
 */
describe("a preview's word on who comes by the link", () => {
  it("hands the host's word as it is, a seat, a list or nobody", () => {
    const seat = { kind: "human" as const, id: "anonymous", roles: [], shared: true as const };
    expect(linkSeatHanded({ linkSeat: seat })).toEqual({ linkSeat: seat });
    expect(linkSeatHanded({ host: "0.0.0.0", linkSeat: [seat] })).toEqual({ linkSeat: [seat] });
    expect(linkSeatHanded({ host: "0.0.0.0", linkSeat: null })).toEqual({ linkSeat: null });
  });

  it("says nobody on this machine alone, and nothing where others reach it or their seats are believed", () => {
    expect(linkSeatHanded({})).toEqual({ linkSeat: null });
    expect(linkSeatHanded({ host: "localhost" })).toEqual({ linkSeat: null });
    expect(linkSeatHanded({ host: "0.0.0.0" })).toEqual({});
    expect(linkSeatHanded({ host: "127.0.0.1", trustSeatHeaders: true })).toEqual({});
  });
});
