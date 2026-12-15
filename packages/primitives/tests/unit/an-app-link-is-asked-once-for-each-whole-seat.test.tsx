// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { appLinkField, createSchema, defineNode, Store, type Principal, type ResolveApp } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { GraviewProvider, createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { registerDefaultViews, Shell } from "../../src/index.js";

/*
 * AN APP LINK IS ASKED ONCE FOR EACH WHOLE SEAT. The host answers which app
 * an address names as the viewer may see it, so what one seat was answered
 * is never drawn for another: the same account with other roles, or viewing
 * the app bounded by another seat's sight, is asked again.
 */
const scenario = defineNode("scenario", { fields: z.object({ label: z.string(), house: appLinkField().optional() }), plural: "scenarios" });
const schema = createSchema([scenario]);
const seeded = () => new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [{ id: "outright", kind: "scenario", label: "Buy it outright", house: "@nick/house" }], edges: [] } as never });

const member: Principal = { kind: "human", id: "person:mia", roles: ["member"] };
const owner: Principal = { kind: "human", id: "person:olive", roles: ["owner"] };

const asked: string[] = [];
// The house is the member's to open; viewed as the member bounded by the owner's sight, it is not.
const resolver = (): ResolveApp => async (address, viewer) => {
  const bound = (viewer as Principal).boundBy !== undefined;
  asked.push(bound ? "bounded" : (viewer.roles ?? []).join(","));
  return address === "@nick/house" && !bound && (viewer.roles ?? []).includes("member") ? { name: "12 Elm Street", icon: "🏠", headline: "3 bed", href: "/a/nick/house" } : null;
};

const roots: { unmount(): void }[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = "";
  asked.length = 0;
});

async function open(principal: Principal, resolveApp: ResolveApp) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(
      <GraviewProvider store={seeded()} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, focusId: "outright" }} principal={principal}>
        <Shell<typeof schema> scheme="light" onScheme={() => {}} pagesHref={null} resolveApp={resolveApp} />
      </GraviewProvider>,
    );
  });
  for (let i = 0; i < 100; i++) {
    const link = host.querySelector("[data-graview-app-link]");
    if (link && link.getAttribute("data-graview-app-state") !== "asking") break;
    await act(async () => void (await new Promise((done) => setTimeout(done, 10))));
  }
  return host.querySelector<HTMLElement>("[data-graview-app-link]")?.getAttribute("data-graview-app-state");
}

describe("an app link", () => {
  it("is asked again for the same account bounded by another seat, and drawn as that seat is answered", async () => {
    const resolveApp = resolver();
    expect(await open(member, resolveApp)).toBe("found");
    expect(await open({ ...member, boundBy: owner }, resolveApp)).not.toBe("found");
    expect(asked).toEqual(["member", "bounded"]);
  });

  it("is asked again for the same account with other roles", async () => {
    const resolveApp = resolver();
    expect(await open(member, resolveApp)).toBe("found");
    expect(await open({ ...member, roles: ["guest"] }, resolveApp)).not.toBe("found");
    expect(asked).toEqual(["member", "guest"]);
  });
});
