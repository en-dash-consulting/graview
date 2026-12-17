// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, type Policy, type PresenceChannel, type Principal, type SignIn } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { OneMenu, registerDefaultViews } from "../../src/index.js";
import { MenuPart } from "../../src/menu-pane.js";

/**
 * THE ACCOUNT PANE SAYS A VISITOR IS NOT SIGNED IN (Graview HQ
 * f-profile-pane-says-signed-out). A host hands `signIn` only while the
 * reader is a visitor (FR-183), and the pane told them "Signed in as A
 * visitor", "No role in particular", with no way in. With it, the pane says
 * they are not signed in and its first control is the host's sign-in, drawn
 * as the menu's is; without it, the pane is what it was. Who you are is
 * the one menu's now, under Global (Graview HQ feature:f-one-menu-top-right).
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const policy: Policy = { roles: ["member"], grants: [{ roles: ["member"], mutations: "*" }] };
const visitor: Principal = { kind: "human", id: "anonymous", name: "A visitor" };
/** A channel that hears nobody else: enough for the seat to share where it is. */
const alone: PresenceChannel = { here() {}, leave() {}, onWho: () => () => undefined };

let unmount: (() => Promise<void>) | undefined;
afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  document.body.innerHTML = "";
});

async function pane(signIn?: SignIn, presence?: PresenceChannel) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = new Store({ schema, mutations: [], invariants: [], policy });
  const close = vi.fn();
  await act(async () => {
    root.render(
      <GraviewProvider store={store} principal={visitor} {...(signIn ? { signIn } : {})} {...(presence ? { presence } : {})} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
        <MenuPart which="person" appName="Notes" history={false} appItems={[]} searchIn={null} actions={[]} who="A visitor" me={undefined} close={close} />
      </GraviewProvider>,
    );
  });
  unmount = async () => act(async () => root.unmount());
  return { host, close };
}

describe("the account pane, for a visitor the host offers a way in", () => {
  it("says the person is not signed in, and draws no Signed in as line and no role line", async () => {
    const { host } = await pane({ label: "Sign in to make changes", run: () => {} });
    const text = host.textContent ?? "";
    expect(text).toContain("Not signed in");
    expect(text).not.toContain("Signed in as");
    expect(text).not.toContain("A visitor");
    expect(text).not.toContain("No role in particular");
    expect(text).not.toContain("This app has no sign-in");
  });

  it("makes the host's sign-in its first control, and pressing it runs the host's sign-in and closes the pane", async () => {
    const run = vi.fn();
    const { host, close } = await pane({ label: "Sign in to make changes", run });
    const first = host.querySelector("button, a, input, select, textarea") as HTMLElement;
    expect(first.textContent).toBe("Sign in to make changes");
    expect(first.getAttribute("data-testid")).toBe("profile-sign-in");
    await act(async () => first.click());
    expect(run).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("the account pane, for a visitor others here can see", () => {
  it("says others see them as a visitor, never the seat's id or A visitor as a name", async () => {
    const { host } = await pane({ label: "Sign in to make changes", run: () => {} }, alone);
    const seen = host.querySelector('[data-testid="profile-seen-as"]');
    expect(seen?.textContent).toBe("Others here see you as a visitor");
    expect(host.textContent).not.toContain("anonymous");
    expect(host.textContent).not.toContain("A visitor");
  });
});

describe("the one menu's control, for a visitor the host offers a way in", () => {
  async function button(signIn?: SignIn) {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const store = new Store({ schema, mutations: [], invariants: [], policy });
    await act(async () => {
      root.render(
        <GraviewProvider store={store} principal={visitor} {...(signIn ? { signIn } : {})} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
          <OneMenu name="Notes" brand={undefined} />
        </GraviewProvider>,
      );
    });
    unmount = async () => act(async () => root.unmount());
    return host.querySelector('[data-testid="app-menu-open"]')!;
  }

  it("is named Not signed in, and its indicator's tile is empty rather than holding a letter", async () => {
    const found = await button({ label: "Sign in to make changes", run: () => {} });
    expect(found.getAttribute("aria-label")).toBe("Not signed in — menu: Notes");
    expect(found.getAttribute("aria-label")).not.toMatch(/A visitor|anonymous/);
    const mark = found.querySelector('[data-testid="profile-mark"]')!;
    expect(mark.querySelector("svg[data-graview-indicator]")).not.toBeNull();
    expect(mark.querySelector("text, image")).toBeNull();
    expect(mark.textContent).toBe("");
  });

  it("without a way in, is named for the person and holds their first initial in its tile, one being what reads at the opener's size", async () => {
    const found = await button();
    expect(found.getAttribute("aria-label")).toBe("A visitor — menu: Notes");
    expect(found.querySelector('[data-testid="profile-mark"] svg text')!.textContent).toBe("A");
  });
});

describe("the account pane, without a way in", () => {
  it("is unchanged: Signed in as, the name, and the role line", async () => {
    const { host } = await pane();
    const text = host.textContent ?? "";
    expect(text).toContain("Signed in as");
    expect(text).toContain("A visitor");
    expect(text).toContain("This app has no sign-in; everything here is yours.");
    expect(host.querySelector('[data-testid="profile-sign-in"]')).toBeNull();
  });
});
