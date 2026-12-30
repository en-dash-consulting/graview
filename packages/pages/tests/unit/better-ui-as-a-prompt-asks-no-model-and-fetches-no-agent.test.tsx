// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { stubFast } from "@graview/tools/inline-ai";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { betterButton, menu, openMenuOnTheList, promptPanel, rendered, until, wait } from "./better-ui-fixture.js";

/*
 * BETTER UI AS A PROMPT TO COPY (`ai.betterUi: "prompt"`, Graview HQ
 * feature:f-menu-quiet-outline-and-copy-prompt): the panel Better UI opens
 * is a prompt in the page's own words, with Copy, and asks no model — its
 * agent never fetched. Alone in its file, so nothing before it fetched the
 * agent.
 */
const fetched = vi.hoisted(() => ({ outline: 0, agent: 0 }));
vi.mock("../../../primitives/src/section-outline.js", async (actual) => {
  fetched.outline += 1;
  return await actual();
});
vi.mock("../../../primitives/src/section-better.js", async (actual) => {
  fetched.agent += 1;
  return await actual();
});

describe("betterUi prompt", () => {
  it("prompt: Better UI opens a panel with a prompt in the page's own words to copy, asks no model and fetches no agent", async () => {
    let asked = 0;
    const stub = stubFast();
    const fast = { ...stub, decide: ((state, questions) => (asked += 1, stub.decide(state, questions))) as typeof stub.decide };
    const agentBefore = fetched.agent;
    const written: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void written.push(text) } });
    const host = await rendered({ fast, betterUi: "prompt" });
    await openMenuOnTheList(host);
    // The menu's own box is as it always was.
    expect(menu()!.querySelector<HTMLInputElement>('[data-testid="menu-type"]')!.placeholder).toBe("Tell Graview what you want…");
    expect(menu()!.querySelector('[data-menu-mode="chat"]')).not.toBeNull();
    await wait(300);
    const askedBefore = asked;

    await act(async () => betterButton()!.click());
    await until(() => promptPanel() !== null);
    const panel = promptPanel()!;
    const prompt = panel.querySelector('[data-testid="better-prompt"]')!.textContent!;
    expect(prompt).toBe("Improve the UI of the “Features” page, in its list of “Features”. Make it easier to understand, and beautiful.");
    // Said in the names a person sees: no id.
    expect(prompt).not.toContain("feature:");
    expect(panel.textContent).toContain("Inline AI is coming soon.");
    expect(panel.querySelector('[data-testid="better-prompt-how"]')!.textContent).toMatch(/paste it into your own AI/);
    const copy = panel.querySelector<HTMLButtonElement>('[data-testid="better-prompt-copy"]')!;
    expect(copy.textContent).toBe("Copy");
    await act(async () => copy.click());
    await wait(20);
    expect(written).toEqual([prompt]);
    expect(copy.textContent).toBe("Copied");

    await wait(200);
    expect(asked).toBe(askedBefore);
    expect(fetched.agent).toBe(agentBefore);
    expect(document.querySelector('[data-testid="better-panel"]')).toBeNull();
  });

  it("prompt: offered with no model given, since nothing is asked of one, and the menu's field stays a filter", async () => {
    const host = await rendered({ betterUi: "prompt" });
    await openMenuOnTheList(host);
    expect(betterButton()).not.toBeNull();
    expect(menu()!.querySelector<HTMLInputElement>('[data-testid="menu-type"]')!.placeholder).toBe("Type to filter…");
  });

  it("prompt: words typed in the menu are never put to a model as about how the page looks", async () => {
    let lookAsked = 0;
    const stub = stubFast();
    const fast = {
      ...stub,
      decide: ((state, questions) => {
        if (String((questions as Record<string, { instructions?: string }>)["about"]?.instructions ?? "").includes("Is it about how")) lookAsked += 1;
        return stub.decide(state, questions);
      }) as typeof stub.decide,
    };
    const host = await rendered({ fast, betterUi: "prompt" });
    await openMenuOnTheList(host);
    const box = menu()!.querySelector<HTMLInputElement>('[data-testid="menu-type"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "make the rows bigger");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await wait(1200);
    expect(lookAsked).toBe(0);
  });

});
