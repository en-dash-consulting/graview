// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext, type ReportLink } from "../../src/index.js";
import { renderPlace, renderSite } from "../../src/static.js";

/**
 * A SITE AND A STATIC PAGE CARRY THE HOST'S "REPORT THIS APP" LINK (Graview
 * HQ feature:f-report-this-app-hook). A host puts "Report this app" in the
 * one menu, but a site's visitor is drawn no bar and a static page has no
 * menu at all, so a public page had nowhere to say it. A host hands one
 * link (`reportLink`: its words, and its address for the page the reader
 * is on); it is drawn small at the foot of a visitor's page and of a
 * static page a reader who is no member reads, as a plain link the
 * keyboard reaches. A member is drawn none, and a host that hands none
 * draws nothing.
 */
const item = defineNode("item", { fields: z.object({ label: z.string() }), plural: "Items" });
const schema = createSchema([item]);
const site = defineApp({ name: "Harbor Homes", schema, mutations: [], pages: { site: { desk: "/desk" } } });
const plain = defineApp({ name: "Harbor Homes", schema, mutations: [] });
const reportLink: ReportLink = { label: "Report this app", href: (path) => `https://host.example/report?app=harbor&page=${encodeURIComponent(path)}` };

const owner: Principal = { kind: "human", id: "owner", roles: ["owner"] };
const visitor: Principal = { kind: "visitor", id: "visitor", roles: ["visitor"] };
const fresh = () => new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [{ id: "i1", kind: "item", label: "The harbor house" }] as never, edges: [] } });

let unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of unmounts) await unmount();
  unmounts = [];
  document.body.innerHTML = "";
});

async function face(principal: Principal, more: Partial<PageContext<typeof schema>> = {}, path = "/") {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: fresh(), principal, app: site as never, ...more }} initialPath={path} />));
  unmounts.push(() => act(async () => root.unmount()));
  return host;
}

const linkIn = (html: ParentNode) => html.querySelector<HTMLAnchorElement>('[data-graview-report] a[href]');

describe("a site's face", () => {
  it("draws its visitor the host's link at the foot, a plain link the keyboard reaches, to the page they are on", async () => {
    const host = await face(visitor, { reportLink });
    const link = linkIn(host);
    expect(link?.textContent).toBe("Report this app");
    expect(link?.getAttribute("href")).toBe("https://host.example/report?app=harbor&page=%2F");
    expect(link?.tabIndex).toBe(0);
    expect(link?.closest("footer")).not.toBeNull();
  });

  it("draws a member none, and nothing where the host hands no link", async () => {
    expect(linkIn(await face(owner, { reportLink }))).toBeNull();
    const bare = await face(visitor);
    expect(bare.querySelector("[data-graview-report]")).toBeNull();
  });
});

describe("a static page", () => {
  const page = (viewer: Principal | undefined, app = plain, place = "/items/i1", more = {}) => {
    const html = renderPlace(fresh(), app as never, place, { ...(viewer ? { viewer } : {}), reportLink, ...more }).html;
    return new DOMParser().parseFromString(html, "text/html");
  };

  it("draws a reader who is no member the host's link at its foot, to the page they read", () => {
    for (const viewer of [undefined, visitor]) {
      const link = linkIn(page(viewer));
      expect(link?.textContent).toBe("Report this app");
      expect(link?.getAttribute("href")).toBe("https://host.example/report?app=harbor&page=%2Fitems%2Fi1");
      expect(link?.closest("footer")).not.toBeNull();
    }
    expect(linkIn(page(undefined, site, "home"))?.getAttribute("href")).toBe("https://host.example/report?app=harbor&page=%2F");
  });

  it("draws a member none, and nothing where the host hands no link", () => {
    expect(linkIn(page(owner))).toBeNull();
    const html = renderPlace(fresh(), plain as never, "/items/i1", {}).html;
    expect(html).not.toContain("data-graview-report");
  });

  it("draws it for a person on a shared link who is no member, and not for a member of an app with no site", () => {
    const onTheLink: Principal = { kind: "human", id: "passerby", roles: [], shared: true } as Principal;
    expect(linkIn(page(onTheLink))).not.toBeNull();
    expect(linkIn(page(owner, plain))).toBeNull();
  });

  it("says the host's words and address escaped", () => {
    const html = renderPlace(fresh(), plain as never, "/", { reportLink: { label: `Report <b>"this"</b> & 'that'`, href: () => `https://host.example/r?a="1"&b=<x>` } }).html;
    expect(html).toContain(`<a href="https://host.example/r?a=&quot;1&quot;&amp;b=&lt;x&gt;">Report &lt;b&gt;&quot;this&quot;&lt;/b&gt; &amp; &#39;that&#39;</a>`);
    expect(html).not.toContain("<b>");
  });

  it("is handed to a design's own document, to put where it likes", () => {
    let foot: string | undefined;
    renderPlace(fresh(), plain as never, "/", { reportLink, design: { document: (doc) => ((foot = doc.reportLink), "<!doctype html>") } });
    expect(foot).toContain("Report this app");
    renderPlace(fresh(), plain as never, "/", { viewer: owner, reportLink, design: { document: (doc) => ((foot = doc.reportLink), "<!doctype html>") } });
    expect(foot).toBeUndefined();
  });

  it("and the whole app as one file carries it once, at its foot", () => {
    const html = renderSite(fresh(), plain as never, { reportLink }).html;
    const parsed = new DOMParser().parseFromString(html, "text/html");
    expect(parsed.querySelectorAll("[data-graview-report]")).toHaveLength(1);
    expect(linkIn(parsed)?.getAttribute("href")).toBe("https://host.example/report?app=harbor&page=%2F");
  });
});
