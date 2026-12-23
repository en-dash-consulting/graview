// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ASKING } from "../../src/asking.js";
import { createNoticeBoard, fetchNotices, Notices, TOAST_MS } from "../../src/frame.js";

beforeAll(() => fetchNotices());

/**
 * THE PAGE'S NOTICES WAIT WHILE A PERSON IS ASKED. While the page asks the
 * person to confirm what a view asked for (the dialog marks the page's root
 * element so), no toast or banner of the host's stands over part of it, and
 * none goes by unseen meanwhile: each is drawn once they have answered.
 */
let root: Root | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  document.documentElement.removeAttribute(ASKING);
  document.body.replaceChildren();
  vi.useRealTimers();
});

async function page() {
  const board = createNoticeBoard();
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<Notices board={board} anchor={() => host} />));
  return { board, toasts: () => document.querySelector('[data-testid="notices-toasts"]'), banners: () => document.querySelector('[data-testid="notices-banners"]') };
}
const asking = (on: boolean) => act(async () => void (on ? document.documentElement.setAttribute(ASKING, "graview-confirm-act-1") : document.documentElement.removeAttribute(ASKING)));

describe("while a person is asked", () => {
  it("draws no toast and no banner over what they are asked, and each once they answer", async () => {
    const one = await page();
    await act(async () => void one.board.notify({ kind: "toast", sentence: "Saved" }));
    expect(one.toasts()).not.toBeNull();
    await asking(true);
    expect(one.toasts()).toBeNull();
    await act(async () => void one.board.notify({ kind: "banner", sentence: "A newer version is here" }));
    expect(one.banners()).toBeNull();
    await asking(false);
    expect(one.toasts()?.textContent).toContain("Saved");
    expect(one.banners()?.textContent).toContain("A newer version is here");
  });

  it("lets no toast go by unseen while it waits", async () => {
    vi.useFakeTimers();
    const one = await page();
    await asking(true);
    await act(async () => void one.board.notify({ kind: "toast", sentence: "Saved" }));
    await act(async () => void vi.advanceTimersByTime(TOAST_MS * 3 - 100));
    expect(one.board.list().map((notice) => notice.sentence)).toEqual(["Saved"]);
    await asking(false);
    /* Its whole time from the answer, not what was left of a time begun meanwhile. */
    await act(async () => void vi.advanceTimersByTime(TOAST_MS - 500));
    expect(one.board.list().map((notice) => notice.sentence)).toEqual(["Saved"]);
    await act(async () => void vi.advanceTimersByTime(1_000));
    expect(one.board.list()).toEqual([]);
  });

  it("gives a toast shown before the ask its whole time again once they answer", async () => {
    vi.useFakeTimers();
    const one = await page();
    await act(async () => void one.board.notify({ kind: "toast", sentence: "Saved" }));
    await act(async () => void vi.advanceTimersByTime(TOAST_MS - 200));
    await asking(true);
    await act(async () => void vi.advanceTimersByTime(100));
    await asking(false);
    await act(async () => void vi.advanceTimersByTime(TOAST_MS - 500));
    expect(one.board.list().map((notice) => notice.sentence)).toEqual(["Saved"]);
  });

  it("says every notice that came while they were asked, once they answer", async () => {
    vi.useFakeTimers();
    const one = await page();
    await asking(true);
    await act(async () => void one.board.notify({ kind: "toast", sentence: "Saved" }));
    await act(async () => void one.board.notify({ kind: "toast", sentence: "Copied" }));
    await asking(false);
    await act(async () => void vi.advanceTimersByTime(100));
    const said = document.querySelector('[data-testid="notices-said"]')?.textContent ?? "";
    expect(said).toContain("Saved");
    expect(said).toContain("Copied");
  });
});
