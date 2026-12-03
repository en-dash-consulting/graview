// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { Intent, IntentContext, IntentGuesser } from "@graview/core/rooms";
import { intentFor } from "@graview/core/rooms";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOST_GUESS_PAUSE_MS, HOST_GUESS_WITHIN_MS, useIntentGuess } from "../../src/intent-guess.js";

/*
 * TALK ASKS THE HOST'S INTENT GUESSER AND NEVER WAITS FOR IT (Graview HQ
 * feature:f-talk-host-intent-guesser). A host lends Talk's composer a
 * guesser (`intentGuesser` on `mount`); once the words stand still it is
 * asked, and its answer chooses the intent. Until then — and where it
 * declines, throws or takes too long — the app's own guess stands, at once.
 */

const CONTEXT: IntentContext = { acts: [{ name: "add-task", title: "Add a task" }] };
let root: Root | undefined;
let host: HTMLElement | undefined;
let shown: Intent | undefined;

function Composer({ text, guesser }: { readonly text: string; readonly guesser?: IntentGuesser }) {
  shown = useIntentGuess(text, CONTEXT, guesser);
  return null;
}

async function draw(text: string, guesser?: IntentGuesser) {
  await act(async () => {
    root!.render(<Composer text={text} {...(guesser ? { guesser } : {})} />);
  });
}

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  shown = undefined;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  vi.useRealTimers();
});

describe("a host's intent guesser in Talk's composer", () => {
  it("is asked once the words stand still, and its answer picks the intent", async () => {
    const guesser = vi.fn<IntentGuesser>(async (): Promise<Intent> => "report");
    await draw("Nice find", guesser);
    // At once, before the host is asked: the app's own guess.
    expect(shown).toBe("discussion");
    expect(guesser).not.toHaveBeenCalled();
    await wait(HOST_GUESS_PAUSE_MS);
    expect(guesser).toHaveBeenCalledWith("Nice find", CONTEXT);
    expect(shown).toBe("report");
  });

  it("is asked about the words as they stand, and an answer about words since changed is not taken", async () => {
    let answer: ((intent: Intent) => void) | undefined;
    const guesser: IntentGuesser = () => new Promise<Intent>((resolve) => (answer = resolve));
    await draw("Nice find", guesser);
    await wait(HOST_GUESS_PAUSE_MS);
    await draw("Who has the van keys?", guesser);
    await act(async () => answer!("report"));
    expect(shown).toBe("answer");
  });

  it("leaves the app's own guess where it declines, throws or takes too long", async () => {
    for (const guesser of [async () => undefined, async () => "nonsense" as never, () => Promise.reject(new Error("no model")), () => {
      throw new Error("no model");
    }] as IntentGuesser[]) {
      await draw("Who has the van keys?", guesser);
      await wait(HOST_GUESS_PAUSE_MS);
      expect(shown).toBe("answer");
      await draw("", guesser);
    }
    const slow: IntentGuesser = () => new Promise<Intent>((resolve) => setTimeout(() => resolve("report"), HOST_GUESS_WITHIN_MS * 4));
    await draw("Who has the van keys?", slow);
    await wait(HOST_GUESS_PAUSE_MS + HOST_GUESS_WITHIN_MS + 1);
    expect(shown).toBe("answer");
  });

  it("never holds the composer: the guess is there at once, whatever the host does", async () => {
    const never: IntentGuesser = () => new Promise<Intent>(() => {});
    await draw("Please add a map", never);
    expect(shown).toBe("request");
    await wait(HOST_GUESS_PAUSE_MS + HOST_GUESS_WITHIN_MS * 2);
    expect(shown).toBe("request");
  });

  it("is not there unless the host lends one: the app's own guess alone", async () => {
    await draw("Please add a map");
    await wait(HOST_GUESS_PAUSE_MS * 2);
    expect(shown).toBe("request");
  });
});

describe("intentFor", () => {
  it("waits for a host's guess only as long as it is told", async () => {
    const asked = intentFor("Who has the van keys?", {}, () => new Promise<Intent>(() => {}), { within: 100 });
    await vi.advanceTimersByTimeAsync(100);
    await expect(asked).resolves.toBe("answer");
    await expect(intentFor("Nice find", {}, async (): Promise<Intent> => "report", { within: 100 })).resolves.toBe("report");
  });
});
