// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, graviewSymbol, Store } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { GraviewProvider, createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { OneMenu, registerDefaultViews } from "../../src/index.js";

/**
 * A GRAVIEW SIGNATURE IS THE HOST'S TO ASK FOR.
 *
 * The kit's rule: an app leads with its own name and mark, and a Graview
 * signature, where there is one, is secondary. So the one menu carries
 * none unless the host asks — Graview's own examples do — and then it is one
 * quiet line at the menu's foot, never on the bar: "Built with" and a link
 * named "Graview" to graview.dev.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);

afterEach(() => {
  document.body.innerHTML = "";
});

/** The one menu, opened, once what is behind it has arrived: its markup. */
async function pane(signature?: boolean): Promise<string> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <GraviewProvider store={new Store({ schema, mutations: [], invariants: [] })} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
        <OneMenu name="Notes" brand={undefined} {...(signature === undefined ? {} : { signature })} />
      </GraviewProvider>,
    ),
  );
  act(() => host.querySelector<HTMLButtonElement>('[data-testid="app-menu-open"]')!.click());
  for (const end = Date.now() + 4000; !host.querySelector('[data-testid="profile-who"]'); ) {
    if (Date.now() > end) throw new Error("the menu drew nothing");
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  const html = host.innerHTML;
  act(() => root.unmount());
  return html;
}

describe("a Graview signature", () => {
  it("is not in the one menu unless the host asks for it", async () => {
    expect(await pane()).not.toContain('data-testid="graview-signature"');
    expect(await pane(false)).not.toContain('data-testid="graview-signature"');
  });

  it("is one line at the one menu's foot when asked for: built with, and a link named Graview to graview.dev", async () => {
    const html = await pane(true);
    const line = /<p[^>]*data-testid="graview-signature"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
    expect(line).toContain("Built with");
    const link = /<a([^>]*)>([\s\S]*?)<\/a>/.exec(line);
    expect(link?.[1]).toContain('href="https://graview.dev"');
    // The link's whole name is "Graview": the mark beside the word is decorative.
    expect(link?.[2]).toContain('data-testid="graview-mark"');
    expect(link?.[2]?.replace(/<[^>]+>/g, "").trim()).toBe("Graview");
    expect(link?.[2]).not.toContain("<title");
  });

  it("draws the kit's micro mark exactly as graviewSymbol does, decorative beside the word", async () => {
    const mark = /data-testid="graview-mark"[^>]*>([\s\S]*?<\/svg>)/.exec(await pane(true))?.[1];
    // Read back through the page, as the mark is: the same markup, serialized as the page serializes it.
    const drawn = document.createElement("div");
    drawn.innerHTML = graviewSymbol({ size: 14 });
    expect(mark).toBe(drawn.innerHTML);
  });
});
