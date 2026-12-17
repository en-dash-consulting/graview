import "@remote-dom/core/polyfill";
import { describe, expect, it } from "vitest";
import type { GuestProps, HostMessage } from "../../src/protocol.js";
import { createViewRuntime } from "../../src/worker/view-global.js";

/**
 * A VIEW IS NEVER HANDED A PLACE BEHIND THE ONE IT ASKED FOR. A view asks
 * to keep a place (`graview.here`) and is handed it back in a push, a
 * moment later. A push the host made before it heard the view's latest ask
 * says an older place: drawn, it would put back the tab the person just
 * left, or a search box a few letters behind what they typed. The host
 * says with each push how many of the view's asks it had heard (`heres`),
 * and until it has heard them all the view's runtime hands the view its own
 * latest. From then on the host's word stands, which is how Back, Forward
 * and a refusal reach the view.
 *
 * And the runtime says with each drawing how many events it had been told
 * of (`heard`), which is what lets the host leave what a person typed after
 * that (`a-view-a-beat-behind-never-puts-back-what-was-typed`).
 */
const io = (sent: { type: string; [key: string]: unknown }[]) => ({
  send: (request: unknown) => void sent.push(request as never),
  act: () => Promise.resolve({ type: "answer", id: 1, ok: true, intent: "" } as never),
  navigate: () => {},
  microtask: (task: () => void) => queueMicrotask(task),
  now: () => 0,
  threw: (error: unknown) => {
    throw error;
  },
  warn: () => {},
  hardening: () => ({ removed: [], stuck: [], sealed: false }),
});
const base = { view: "cars", edges: [], acts: [] } as unknown as GuestProps;
/* A drawing leaves the runtime a few turns after the view makes it. */
const settled = async () => {
  for (let turn = 0; turn < 4; turn += 1) await new Promise<void>((done) => setTimeout(done, 0));
};

describe("a worker view's runtime", () => {
  const made = () => {
    const sent: { type: string; [key: string]: unknown }[] = [];
    const runtime = createViewRuntime(io(sent) as never);
    const handed: (string | undefined)[] = [];
    runtime.view.onProps((props) => handed.push(props.here));
    const push = (here: string | undefined, heres?: number) => runtime.hear({ type: "props", props: here === undefined ? base : { ...base, here }, push: handed.length + 1, ...(heres !== undefined ? { heres } : {}) } as HostMessage);
    return { ...runtime, sent, handed, push };
  };

  it("hands the view the place it last asked for, where the host made the push before hearing of it", () => {
    const { view, handed, push } = made();
    push(undefined);
    view.here("s|t", { replace: true });
    view.here("s|th", { replace: true });
    view.here("s|the", { replace: true });
    // Made knowing of the first ask alone: two letters behind.
    push("s|t", 1);
    expect(handed.at(-1)).toBe("s|the");
    expect(view.props?.here).toBe("s|the");
    // And a push made before any of them, which says no place at all.
    push(undefined);
    expect(handed.at(-1)).toBe("s|the");
    // Asked to keep none: none, whatever the push still says.
    view.here(null);
    push("s|the", 3);
    expect(handed.at(-1)).toBeUndefined();
    expect("here" in view.props!).toBe(false);
  });

  it("takes the host's word once the host has heard every ask: Back, and a place it would not keep", () => {
    const { view, handed, push } = made();
    view.here("members");
    push("members", 1);
    expect(handed.at(-1)).toBe("members");
    // Back: the host says another place, having heard all the view asked.
    push(undefined, 1);
    expect(handed.at(-1)).toBeUndefined();
    push("overview", 1);
    expect(handed.at(-1)).toBe("overview");
    // More heard than asked is no reason to doubt it either.
    push("elsewhere", 9);
    expect(handed.at(-1)).toBe("elsewhere");
  });

  it("is never handed what it asked for that is no place: not a string, or longer than one may be", () => {
    const { view, handed, push } = made();
    push("members");
    view.here({ tab: "fees" } as never);
    push("members");
    expect(handed.at(-1)).toBe("members");
    view.here("x".repeat(600));
    push("members", 1);
    expect(handed.at(-1)).toBe("members");
  });

  it("says with each drawing how many events it had been told of, counting one whose element is gone", async () => {
    const { view, hear, sent } = made();
    view.onProps((props) => view.render(view.html`<input id="q" value="${props.here ?? ""}">`));
    hear({ type: "props", props: base, push: 1 } as HostMessage);
    await settled();
    const drawings = () => sent.filter((one) => one.type === "render").map((one) => one["heard"]);
    expect(drawings()).toEqual([0]);
    hear({ type: "dom-event", target: "gone", event: "input", value: "t" } as HostMessage);
    hear({ type: "dom-event", target: "gone", event: "input", value: "th" } as HostMessage);
    hear({ type: "props", props: { ...base, here: "th" }, push: 2 } as HostMessage);
    await settled();
    expect(drawings()).toEqual([0, 2]);
  });
});
