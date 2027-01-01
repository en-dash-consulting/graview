// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z, type Principal } from "@graview/core";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mount, preload, type EmbedHandle, type EmbedOptions } from "../../src/index.js";
import { mount as mountPages, type PagesEmbedHandle, type PagesEmbedOptions } from "../../src/pages.js";

beforeAll(() => preload());
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};

/**
 * A MOUNT TAKES THE SITE ITS HOST SERVES (Graview HQ
 * feature:f-embed-mount-takes-site). `PagesApp` reads `pages.site` from the
 * declaration unless it is handed one, but `mount` took no `site`, so a host
 * that serves no site for an app (a private or held app, or a workspace whose
 * site was turned off after it was declared) could not say so, and its
 * visitors got the design alone. And the embed drew the theme's stylesheet
 * whatever `siteFaceFor(…).themed` said, over a visitor's design.
 * `mount({ site })` is handed to the routed face, `false` for no site, and a
 * seat the site's face is not themed for is drawn no theme stylesheet.
 */
const house = defineNode("item", { fields: z.object({ label: z.string().min(1) }), plural: "Items", label: (node) => node.label });
const schema = createSchema([house]);
const declaredSite = defineApp({ name: "Harbor Homes", schema, mutations: [], pages: { site: { desk: "/desk" } } });
const plain = defineApp({ name: "Harbor Homes", schema, mutations: [] });
const seed = { nodes: [{ id: "i1", kind: "item", label: "The harbor house" }], edges: [] };
const visitor: Principal = { kind: "visitor", id: "visitor", roles: ["visitor"] };
const owner: Principal = { kind: "human", id: "owner", roles: ["owner"] };

async function settled(holds: () => void): Promise<void> {
  for (const end = Date.now() + 3000; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    try {
      holds();
      return;
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

const opened: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const done of opened.splice(0)) await done();
});

type Mount = "embed" | "pages";
async function open(how: Mount, options: Partial<EmbedOptions>): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: EmbedHandle | PagesEmbedHandle | undefined;
  const given = { app: plain, seed, fonts: false, studio: false, path: "/", ...options };
  await act(async () => {
    handle = how === "embed" ? mount(host, { face: "pages", ...given } as unknown as EmbedOptions) : mountPages(host, given as unknown as PagesEmbedOptions);
  });
  opened.push(async () => {
    await act(async () => handle!.unmount());
    host.remove();
  });
  await settled(() => expect(host.textContent).toContain("The harbor house"));
  return host;
}

const designAlone = (host: HTMLElement) => host.querySelector('main[data-graview-site="visitor"]') !== null;
/** Whether the embed's own element carries the theme's stylesheet: its tokens declared for the embed's scope. */
const themed = (host: HTMLElement) => [...host.querySelectorAll(":scope > [data-graview-embed] > style")].some((style) => /--graview-ground\s*:/.test(style.textContent ?? ""));

describe.each(["embed", "pages"] as const)("a %s mount of an app whose pages declare a site", (how) => {
  it("draws a visitor the design alone and no theme stylesheet, as the declaration says", async () => {
    const host = await open(how, { app: declaredSite, principal: visitor });
    expect(designAlone(host)).toBe(true);
    expect(themed(host)).toBe(false);
  });

  it("draws a visitor the app's own face, themed, where the host says it serves no site", async () => {
    const host = await open(how, { app: declaredSite, principal: visitor, site: false });
    expect(designAlone(host)).toBe(false);
    expect(themed(host)).toBe(true);
  });

  it("draws a visitor the host's report link at the foot, and a member none (Graview HQ feature:f-report-this-app-hook)", async () => {
    const reportLink = { label: "Report this app", href: (path: string) => `https://host.example/report?page=${encodeURIComponent(path)}` };
    const host = await open(how, { app: declaredSite, principal: visitor, reportLink });
    expect(host.querySelector("[data-graview-report] a")?.getAttribute("href")).toBe("https://host.example/report?page=%2F");
    const member = await open(how, { app: declaredSite, principal: owner, reportLink });
    expect(member.querySelector("[data-graview-report]")).toBeNull();
  });

  it("draws a member the app, themed", async () => {
    const host = await open(how, { app: declaredSite, principal: owner });
    expect(designAlone(host)).toBe(false);
    expect(themed(host)).toBe(true);
  });
});

describe("an embed mount of an app whose pages declare a site, on another face", () => {
  it("keeps the theme stylesheet for a visitor on the scene, which no design draws", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    let handle: EmbedHandle | undefined;
    await act(async () => {
      handle = mount(host, { app: declaredSite, seed, fonts: false, studio: false, face: "scene", sceneUnderPages: false, principal: visitor } as unknown as EmbedOptions);
    });
    opened.push(async () => {
      await act(async () => handle!.unmount());
      host.remove();
    });
    await settled(() => expect(host.querySelector("[data-graview-embed]")?.getAttribute("data-graview-embed")).toBe("scene"));
    expect(themed(host)).toBe(true);
  });
});

describe.each(["embed", "pages"] as const)("a %s mount handed a site the declaration does not say", (how) => {
  it("draws a visitor the design alone, and the theme stylesheet where the site asks for it", async () => {
    const bare = await open(how, { principal: visitor, site: {} });
    expect(designAlone(bare)).toBe(true);
    expect(themed(bare)).toBe(false);
    const withTheme = await open(how, { principal: visitor, site: { theme: true } });
    expect(designAlone(withTheme)).toBe(true);
    expect(themed(withTheme)).toBe(true);
  });

  it("draws an app with no site as it always was", async () => {
    const host = await open(how, { principal: visitor });
    expect(designAlone(host)).toBe(false);
    expect(themed(host)).toBe(true);
  });
});
