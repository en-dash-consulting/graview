import { describe, expect, it, vi } from "vitest";
import { PUBLISH, Store, bindSchema, createSchema, defineApp, defineNode, z, type AnySchema, type Principal } from "@graview/core";
import { AI_CRAWLERS, answerFound, foundHead, foundHtml, foundMarkdown, foundSite, llmsTxt, robotsTxt, servesSignedOut, sitemapXml, SIGNED_OUT } from "../../src/found.js";
import { clubApp, clubStore, COACH, FINDABLE, SECRETS, SITE } from "../support/found-club.js";

/**
 * A PUBLIC APP IS FOUND BY SEARCH AND AI (Graview HQ
 * feature:f-app-found-by-search-and-ai). Every output — a page's head and
 * structured data, the sitemap, the robots rules, llms.txt, each page as
 * HTML and as Markdown — is read as the signed-out visitor is served, so a
 * record or a field a visitor may not see is in none of it; the sitemap
 * lists exactly what a visitor can open; and `findable: false` leaves a
 * page that says noindex.
 */
const options = { site: SITE };
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!.replace(/&amp;/g, "&"));
const path = (url: string) => decodeURIComponent(url.slice(SITE.length));

/** Every output a public app answers, each page as HTML, Markdown and its head. */
function everyOutput(store: Store<AnySchema>, app = clubApp(), seat?: Principal): string[] {
  const asked = { ...options, ...(seat ? { seat } : {}) };
  const found = foundSite(store, app, asked);
  const addresses = ["/", "/games", "/players", "/questions", "/games/game%3Aopener", "/players/player%3Aann", "/questions/question%3Aboots", "/nowhere"];
  const out = [robotsTxt(found), sitemapXml(found) ?? "", llmsTxt(found, app) ?? ""];
  for (const address of addresses) {
    out.push(foundHtml(store, app, address, asked, found).html, foundMarkdown(store, app, address, asked, found).markdown, JSON.stringify(foundHead(store, app, address, asked, found)));
    for (const at of [address, `${address === "/" ? "/index" : address}.md`]) out.push(answerFound(store, app, at, { ...asked, pages: true })?.body ?? "");
  }
  return out;
}

/** Whether a JSON-LD object has the shape schema.org and a search engine's rich results ask of its type. */
function validJsonLd(one: Record<string, unknown>): string[] {
  const wrong: string[] = [];
  if (one["@context"] !== "https://schema.org") wrong.push("@context");
  const type = one["@type"];
  const url = (value: unknown) => typeof value === "string" && /^https:\/\/club\.example\/a\/lions\//.test(value);
  if (!url(one["url"])) wrong.push("url");
  if (type === "Event") {
    if (typeof one["name"] !== "string") wrong.push("Event.name");
    if (typeof one["startDate"] !== "string" || Number.isNaN(Date.parse(one["startDate"] as string))) wrong.push("Event.startDate");
    const location = one["location"] as Record<string, unknown> | undefined;
    if (location && (location["@type"] !== "Place" || typeof location["name"] !== "string")) wrong.push("Event.location");
  } else if (type === "FAQPage") {
    const questions = one["mainEntity"] as Record<string, unknown>[];
    if (!Array.isArray(questions) || questions.length === 0) wrong.push("FAQPage.mainEntity");
    for (const question of questions ?? []) {
      if (question["@type"] !== "Question" || typeof question["name"] !== "string") wrong.push("Question");
      const answer = question["acceptedAnswer"] as Record<string, unknown> | undefined;
      if (answer?.["@type"] !== "Answer" || typeof answer["text"] !== "string") wrong.push("Question.acceptedAnswer");
    }
  } else if (type === "CollectionPage") {
    const list = one["mainEntity"] as Record<string, unknown> | undefined;
    if (list && list["@type"] !== "ItemList") wrong.push("ItemList");
    for (const [index, item] of ((list?.["itemListElement"] as Record<string, unknown>[] | undefined) ?? []).entries()) {
      if (item["@type"] !== "ListItem" || item["position"] !== index + 1 || !url(item["url"])) wrong.push("ListItem");
    }
  } else if (type !== "WebSite" && type !== "WebPage") wrong.push(`@type ${String(type)}`);
  return wrong;
}

describe("a public app, found by search and AI", () => {
  it("lists in its sitemap exactly the places and records a signed-out visitor can open", () => {
    const store = clubStore();
    const found = foundSite(store, clubApp(), options);
    const listed = locs(sitemapXml(found)!).map(path);
    expect(listed.sort()).toEqual(["/", "/games", "/games/game:opener", "/games/game:derby", "/questions", "/questions/question:boots"].sort());
    // Each one a visitor opens; the players' list and a player's page they cannot.
    for (const address of listed) expect(foundHtml(store, clubApp(), address, options).found).toBe(true);
    for (const address of ["/players", "/players/player%3Aann"]) expect(foundHtml(store, clubApp(), address, options).found).toBe(false);
  });

  it("writes structured data of the shape each type asks, on every page it lists", () => {
    const store = clubStore();
    const app = clubApp();
    const found = foundSite(store, app, options);
    const types = new Set<string>();
    for (const entry of found.entries) {
      const head = foundHead(store, app, entry.address, options, found);
      expect(head.index).toBe(true);
      expect(head.jsonLd.length).toBeGreaterThan(0);
      for (const one of head.jsonLd) {
        expect(validJsonLd(one), `${entry.address}: ${JSON.stringify(one)}`).toEqual([]);
        types.add(one["@type"] as string);
      }
      // The same data as the page writes it, parsed back from its script.
      const scripts = [...foundHtml(store, app, entry.address, options, found).html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map((match) => JSON.parse(match[1]!));
      expect(scripts).toEqual(head.jsonLd);
    }
    expect([...types].sort()).toEqual(["CollectionPage", "Event", "FAQPage", "WebSite"]);
    const opener = foundHead(store, app, "/games/game%3Aopener", options, found);
    expect(opener.jsonLd[0]).toMatchObject({ "@type": "Event", name: "The opener", startDate: "2027-03-06T10:00:00Z", location: { "@type": "Place", name: "Riverside" }, url: `${SITE}/games/game%3Aopener` });
    expect(opener).toMatchObject({ title: "The opener — Lions", description: "The opener, at Riverside", canonical: `${SITE}/games/game%3Aopener` });
    const tags = opener.html;
    for (const said of ['<meta name="description" content="The opener, at Riverside">', `<link rel="canonical" href="${SITE}/games/game%3Aopener">`, '<meta property="og:title" content="The opener">', '<meta name="twitter:card" content="summary">']) expect(tags).toContain(said);
    expect(foundHead(store, app, "/", options, found)).toMatchObject({ title: "Lions", description: "Saturday games and what parents ask." });
  });

  it("holds no record and no field a signed-out visitor may not see, in any output", () => {
    const store = clubStore();
    for (const output of everyOutput(store)) for (const secret of SECRETS) expect(output).not.toContain(secret);
    // Not because the outputs never say a note or a player: read as the coach, the same outputs say both.
    const asCoach = everyOutput(store, clubApp(), COACH).join("\n");
    expect(asCoach).toContain(SECRETS[0]);
    expect(asCoach).toContain(SECRETS[1]);
  });

  it("holds a field kept from visitors out even where the declaration names it to fill a property", () => {
    const app = clubApp({ ...FINDABLE, kinds: { game: { is: "event", fields: { startDate: "kickoff", location: "notes", description: "notes" } } } });
    for (const output of everyOutput(clubStore(app), app)) expect(output).not.toContain(SECRETS[0]);
  });

  it("turned off, answers a page that says noindex, and no sitemap, structured data or llms.txt", () => {
    const app = clubApp(false);
    const store = clubStore(app);
    const page = answerFound(store, app, "/games/game:opener", { ...options, pages: true })!;
    expect(page.status).toBe(200);
    expect(page.body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(page.body).not.toContain("application/ld+json");
    expect(page.body).not.toContain('rel="canonical"');
    expect(page.headers["x-robots-tag"]).toBe("noindex");
    expect(answerFound(store, app, "/sitemap.xml", options)!.status).toBe(404);
    expect(answerFound(store, app, "/llms.txt", options)!.status).toBe(404);
    // Read, so each page's noindex is seen and an address listed before is let go; no sitemap named.
    expect(answerFound(store, app, "/robots.txt", options)!.body).toBe("User-agent: *\nAllow: /a/lions/\n");
  });

  it("tells nothing of an app it is not served signed out, and answers none of its pages", () => {
    const app = clubApp(FINDABLE, false);
    const store = clubStore(app);
    expect(servesSignedOut(store, app)).toBe(false);
    expect(servesSignedOut(clubStore(), clubApp())).toBe(true);
    expect(answerFound(store, app, "/games/game:opener", { ...options, pages: true })).toBeUndefined();
    expect(answerFound(store, app, "/sitemap.xml", options)).toBeUndefined();
    expect(answerFound(store, app, "/llms.txt", options)).toBeUndefined();
    expect(answerFound(store, app, "/robots.txt", options)!.body).toContain("Disallow: /a/lions/");
    // A host may say it is public; and one that serves it signed out reads it as the seat it names.
    expect(foundSite(store, app, { ...options, public: true }).entries.length).toBeGreaterThan(0);
  });

  it("keeps AI crawlers out, with no llms.txt or Markdown, when the app says AI may not read it", () => {
    const app = clubApp({ ...FINDABLE, ai: false });
    const store = clubStore(app);
    const robots = answerFound(store, app, "/robots.txt", options)!.body;
    for (const crawler of AI_CRAWLERS) expect(robots).toContain(`User-agent: ${crawler}\nDisallow: /a/lions/`);
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(answerFound(store, app, "/llms.txt", options)!.status).toBe(404);
    expect(answerFound(store, app, "/games.md", options)!.status).toBe(404);
    expect(foundHead(store, app, "/games", options).index).toBe(true);
  });

  it("leaves out a hidden kind, place and record, and says noindex on their pages", () => {
    const app = clubApp({ ...FINDABLE, hide: { kinds: ["question"], records: ["game:derby"], places: ["home"] } });
    const store = clubStore(app);
    const found = foundSite(store, app, options);
    expect(locs(sitemapXml(found)!).map(path)).toEqual(["/games", "/games/game:opener"]);
    for (const address of ["/", "/questions", "/questions/question%3Aboots", "/games/game%3Aderby"]) expect(foundHead(store, app, address, options, found)).toMatchObject({ index: false, jsonLd: [] });
    expect(llmsTxt(found, app)).not.toMatch(/boots|derby/i);
    // Nor told an assistant: its Markdown is not there, and the list's Markdown names it nowhere.
    expect(answerFound(store, app, "/games/game:derby.md", options)!.status).toBe(404);
    expect(answerFound(store, app, "/games.md", options)!.body).not.toMatch(/derby/i);
  });

  it("gives an assistant llms.txt and each page as Markdown, linked absolutely", () => {
    const app = clubApp();
    const store = clubStore(app);
    const llms = answerFound(store, app, "/llms.txt", options)!;
    expect(llms.type).toBe("text/markdown; charset=utf-8");
    expect(llms.body).toMatch(/^# Lions\n\n> Saturday games and what parents ask\.\n/);
    expect(llms.body).toContain(`- [The opener](${SITE}/games/game%3Aopener.md): The opener, at Riverside`);
    const md = answerFound(store, app, "/games/game:opener.md", options)!;
    expect(md.status).toBe(200);
    expect(md.body).toMatch(/^# The opener\n/);
    expect(md.body).toContain("Riverside");
    expect(md.body).not.toContain("<");
    expect(answerFound(store, app, "/index.md", options)!.body).toMatch(/^# Lions\n/);
    expect(answerFound(store, app, "/players/player:ann.md", options)!.status).toBe(404);
  });

  it("in an app that publishes, tells of only what was published", () => {
    const post = defineNode("post", { fields: z.object({ label: z.string() }), plural: "Posts" });
    const schema = createSchema([post]);
    const { defineMutation } = bindSchema(schema);
    const write = defineMutation("write-post", { title: "Write a post", creates: ["post"], input: z.object({ label: z.string() }), apply(ctx, args) { ctx.addNode({ id: ctx.freshId(args.label, "p"), kind: "post", label: args.label } as never); } });
    const app = defineApp({ name: "blog", schema, mutations: [write], policy: { roles: ["editor"], grants: [{ roles: ["editor"], mutations: "*" }] }, publishing: { mode: "on-publish", working: ["editor"] } });
    const editor: Principal = { kind: "human", id: "eve", roles: ["editor"] };
    const store = new Store({ schema, mutations: [write], policy: app.policy!, publishing: app.publishing! });
    store.apply({ name: "write-post", args: { label: "Out in the world" } }, { author: editor });
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    store.apply({ name: "write-post", args: { label: SECRETS[3]! } }, { author: editor });
    const found = foundSite(store, app, options);
    expect(found.entries.map((entry) => entry.title)).toContain("Out in the world");
    for (const output of [sitemapXml(found)!, llmsTxt(found, app)!, ...found.entries.map((entry) => foundHtml(store, app, entry.address, options, found).html)]) expect(output).not.toContain(SECRETS[3]);
  });

  it("reads as the seat the host serves signed-out visitors as, never the asker's", () => {
    expect(SIGNED_OUT).toEqual({ kind: "human", shared: true });
    // A host whose signed-out seat holds a role reads with it: that role's sights, no more.
    const reader: Principal = { ...SIGNED_OUT, roles: ["coach"] };
    expect(foundSite(clubStore(), clubApp(), { ...options, seat: reader }).entries.some((entry) => entry.kind === "player")).toBe(true);
    expect(foundSite(clubStore(), clubApp(), options).entries.some((entry) => entry.kind === "player")).toBe(false);
  });

  it("never reads a record as the signed-out seat's own because of its id", () => {
    const player = defineNode("player", { fields: z.object({ name: z.string() }), label: (node) => node.name, plural: "Players" });
    const note = defineNode("note", { fields: z.object({ text: z.string() }), label: (node) => node.text, plural: "Notes" });
    const schema = createSchema([player, note]);
    const app = defineApp({ name: "club", schema, policy: { roles: ["coach"], grants: [{ roles: ["coach"], mutations: "*" }], sees: [{ roles: "*", kinds: ["note"] }, { roles: "*", kinds: ["player"], own: true }, { roles: ["coach"], kinds: ["player"] }] } });
    const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, policy: app.policy!, snapshot: { nodes: [{ id: "anonymous", kind: "player", name: SECRETS[1]! }, { id: "note:1", kind: "note", text: "Kickoff at ten" }], edges: [] } });
    for (const output of everyOutput(store, app as unknown as ReturnType<typeof clubApp>)) expect(output).not.toContain(SECRETS[1]);
  });

  it("offers a price only where the field holds a number", () => {
    const item = defineNode("item", { fields: z.object({ name: z.string(), price: z.string() }), label: (node) => node.name, plural: "Items" });
    const schema = createSchema([item]);
    const app = defineApp({ name: "shop", schema, policy: { roles: ["owner"], grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: "*", kinds: ["item"] }] }, findable: { kinds: { item: { is: "product" } } } });
    const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, policy: app.policy!, snapshot: { nodes: [{ id: "a", kind: "item", name: "Boots", price: "12.50" }, { id: "b", kind: "item", name: "Kit", price: "Call us" }, { id: "c", kind: "item", name: "Socks", price: "12,50" }], edges: [] } });
    const offer = (id: string) => foundHead(store, app, `/items/${id}`, options).jsonLd[0]!["offers"];
    expect(offer("a")).toMatchObject({ "@type": "Offer", price: 12.5 });
    expect(offer("b")).toBeUndefined();
    expect(offer("c")).toBeUndefined();
  });

  it("holds what the app hides out of every page's HTML, its home's counts and a record's relations", () => {
    const game = defineNode("game", { fields: z.object({ title: z.string() }), edges: { memos: { to: ["memo"], cardinality: "many", description: "memos about it" } }, label: (node) => node.title, plural: "Games" });
    const memo = defineNode("memo", { fields: z.object({ text: z.string() }), label: (node) => node.text, plural: "Memos" });
    const schema = createSchema([game, memo]);
    const app = defineApp({ name: "club", schema, policy: { roles: ["coach"], grants: [{ roles: ["coach"], mutations: "*" }], sees: [{ roles: "*", kinds: ["game", "memo"] }] }, findable: { hide: { records: ["game:0"], kinds: ["memo"] } } });
    const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, policy: app.policy!, snapshot: { nodes: [{ id: "game:0", kind: "game", title: "HIDDEN-GAME-QUOKKA" }, { id: "game:1", kind: "game", title: "The opener" }, { id: "memo:1", kind: "memo", text: "HIDDEN-MEMO-TAPIR" }], edges: [{ id: "e1", kind: "memos", from: "game:1", to: "memo:1" }] } });
    const pages = { ...options, pages: true };
    const list = answerFound(store, app, "/games", pages)!;
    expect(list.status).toBe(200);
    expect(list.body).toContain("The opener");
    const record = answerFound(store, app, "/games/game%3A1", pages)!;
    expect(record.status).toBe(200);
    for (const body of [list.body, record.body, answerFound(store, app, "/", pages)!.body, answerFound(store, app, "/index.md", pages)!.body, answerFound(store, app, "/games/game%3A1.md", pages)!.body]) {
      expect(body).not.toMatch(/HIDDEN-|game%3A0|game:0|memo/i);
    }
  });

  it("answers from what it read last until the app changes or publishes, and reads nothing for a path that is no page", () => {
    const post = defineNode("post", { fields: z.object({ label: z.string() }), plural: "Posts" });
    const schema = createSchema([post]);
    const { defineMutation } = bindSchema(schema);
    const write = defineMutation("write-post", { title: "Write a post", creates: ["post"], input: z.object({ label: z.string() }), apply(ctx, args) { ctx.addNode({ id: ctx.freshId(args.label, "p"), kind: "post", label: args.label } as never); } });
    const app = defineApp({ name: "blog", schema, mutations: [write], policy: { roles: ["editor"], grants: [{ roles: ["editor"], mutations: "*" }] }, publishing: { mode: "on-publish", working: ["editor"] } });
    const editor: Principal = { kind: "human", id: "eve", roles: ["editor"] };
    const store = new Store({ schema, mutations: [write], policy: app.policy!, publishing: app.publishing! });
    const pages = { ...options, pages: true };
    store.apply({ name: "write-post", args: { label: "First light" } }, { author: editor });
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    expect(answerFound(store, app, "/llms.txt", pages)!.body).toContain("First light");
    // Read once: the same answer again reads the store no more.
    const read = vi.spyOn(store, "seenBy");
    answerFound(store, app, "/llms.txt", pages);
    answerFound(store, app, "/sitemap.xml", pages);
    expect(read).not.toHaveBeenCalled();
    // A path that is no page and no found route is left before anything is read.
    for (const asked of ["/favicon.ico", "/assets/app.js", "/nowhere/at/all", "/graview/state.md", "/api/x.md"]) expect(answerFound(store, app, asked, pages)).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
    read.mockRestore();
    // A change a reader is not served yet changes nothing; once published, the next answer has it.
    store.apply({ name: "write-post", args: { label: "Second wind" } }, { author: editor });
    expect(answerFound(store, app, "/llms.txt", pages)!.body).not.toContain("Second wind");
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    expect(answerFound(store, app, "/llms.txt", pages)!.body).toContain("Second wind");
    expect(answerFound(store, app, "/sitemap.xml", pages)!.body).toMatch(/second-wind|Second/i);
  });

  it("reads a record whose id ends in .md as its page first, then as Markdown", () => {
    const app = clubApp();
    const store = clubStore(app, [{ id: "game.b.md", kind: "game", title: "The replay", kickoff: "2027-03-20T10:00:00Z" }]);
    const pages = { ...options, pages: true };
    const page = answerFound(store, app, "/games/game.b.md", pages)!;
    expect(page).toMatchObject({ status: 200, type: "text/html; charset=utf-8" });
    expect(page.body).toContain("The replay");
    expect(answerFound(store, app, "/games/game.b.md.md", pages)).toMatchObject({ status: 200, type: "text/markdown; charset=utf-8" });
  });
});
