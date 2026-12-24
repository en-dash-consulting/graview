import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Principal } from "@graview/core";
import { servePreview, type Preview } from "../../src/serve-preview.js";
import { answerViews } from "../../src/views.js";
import { seatHeaders } from "../../src/remote.js";
import { memoryFrameViews } from "../../src/frame-views.js";

/**
 * A PREVIEW HANDS EACH SEAT THE DECLARATION IT MAY SEE: the document
 * answers a member, the seat signed-out visitors share and a visitor's form
 * with the document their sight reaches and the app compiled from it, and
 * whoever keeps the app with the whole of it.
 */
const club = {
  format: "graview-document",
  formatVersion: 2,
  name: "Club",
  kinds: {
    team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } } },
    player: {
      noun: "player",
      plural: "players",
      label: "{name}",
      fields: { name: { type: "string", required: true }, medical: { type: "text" } },
      edges: { ailments: { to: ["ailment"] } },
    },
    ailment: { noun: "ailment", plural: "ailments", label: "{note}", fields: { note: { type: "string", required: true } } },
    signup: { noun: "sign-up", plural: "sign-ups", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: {
    "add-player": { title: "Add a player", creates: "player" },
    "log-ailment": { title: "Log an ailment", creates: "ailment" },
    "sign-up": { title: "Sign up", creates: "signup" },
  },
  forms: { join: { act: "sign-up", title: "Join" } },
  roles: ["owner", "coach", "parent", "visitor"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["coach"], mutations: ["add-player", "log-ailment"] },
      { roles: ["visitor"], mutations: ["sign-up"] },
    ],
    sees: [
      { roles: "*", kinds: ["team"] },
      { roles: ["owner", "coach"], kinds: ["player", "ailment", "signup"] },
      { roles: ["parent"], kinds: ["player"], hide: ["medical"] },
    ],
  },
};

const PAGE = '<!doctype html><html><head><title>the page</title></head><body><div id="graview-app"></div></body></html>';
let page: string;
const previews: Preview[] = [];
const as = async (principal: Principal) => {
  const preview = await servePreview({ document: club, page, principal });
  previews.push(preview);
  return preview;
};
const handedTo = async (preview: Preview, path = "/graview/document") => (await (await fetch(`${preview.url}${path}`)).json()) as { document: { kinds: Record<string, { fields: object }>; acts?: object }; compiled: unknown };

beforeAll(() => {
  page = mkdtempSync(join(tmpdir(), "graview-seat-declaration-"));
  writeFileSync(join(page, "index.html"), PAGE);
});
afterAll(async () => {
  for (const preview of previews) await preview.close();
  rmSync(page, { recursive: true, force: true });
});

describe("a preview's document", () => {
  it("hands a member the declaration its sight reaches, and the app compiled from it", async () => {
    const handed = await handedTo(await as({ kind: "human", id: "user:pat", roles: ["parent"] }));
    expect(Object.keys(handed.document.kinds).sort()).toEqual(["player", "team"]);
    expect(Object.keys(handed.document.kinds["player"]!.fields)).toEqual(["name"]);
    for (const said of [JSON.stringify(handed.document), JSON.stringify(handed.compiled)]) for (const name of ["ailment", "medical", "signup", "log-ailment", "sign-up"]) expect(said).not.toContain(name);
  });

  it("hands the seat signed-out visitors share only what its sight reaches", async () => {
    const handed = await handedTo(await as({ kind: "human", id: "anonymous", roles: [], shared: true }));
    expect(Object.keys(handed.document.kinds)).toEqual(["team"]);
    expect(JSON.stringify(handed)).not.toContain("player");
  });

  it("hands a visitor's form the kinds its sight reaches and the kind it makes", async () => {
    const handed = await handedTo(await as({ kind: "human", id: "user:olu", roles: ["owner"] }), "/graview/document?form=join");
    expect(Object.keys(handed.document.kinds).sort()).toEqual(["signup", "team"]);
    expect(JSON.stringify(handed)).not.toContain("ailment");
  });

  it("answers a member with the app where the declaration names what it may not see in every section", async () => {
    const named = {
      ...club,
      findable: { hide: { kinds: ["ailment"], places: ["ailments"] }, kinds: { player: { is: "person", fields: { name: "name", description: "medical" } } } },
      pages: { order: ["teams", "players", "ailments"], hide: ["ailments"], primary: ["ailments", "teams"], first: "ailments" },
      purpose: { jobs: [{ name: "coach-roster", ask: "Who is on the roster?", kind: "player", roles: ["coach"] }, { name: "find-team", ask: "Which team is this?", kind: "team" }] },
    };
    const preview = await servePreview({ document: named, page, principal: { kind: "human", id: "user:pat", roles: ["parent"] } });
    previews.push(preview);
    const answered = await fetch(`${preview.url}/graview/document`);
    expect(answered.status).toBe(200);
    const said = await answered.text();
    for (const name of ["ailment", "medical", "coach-roster"]) expect(said).not.toContain(name);
    expect(said).toContain("find-team");
  });

  it("names to a member the host's views it is handed alone", async () => {
    const frames = memoryFrameViews();
    for (const [name, attach] of [["ailment-chart", "ailment"], ["team-sheet", "team"]] as const) frames.put({ name, manifest: { name, attach }, bytes: 1, at: "2026-12-01T00:00:00.000Z" }, "<p></p>");
    const document = { ...club, pages: { order: ["teams", "view:ailment-chart", "view:team-sheet"], first: "view:ailment-chart" } };
    const preview = await servePreview({ document, page, principal: { kind: "human", id: "user:pat", roles: ["parent"] }, frameViews: { store: frames, check: () => ({ problems: [] }) as never } });
    previews.push(preview);
    const answered = await fetch(`${preview.url}/graview/document`);
    expect(answered.status).toBe(200);
    const handed = (await answered.json()) as { document: { pages: Record<string, unknown> } };
    expect(handed.document.pages).toEqual({ order: ["teams", "view:team-sheet"] });
  });

  it("hands the seat a preview sits in unasked, which holds every role, the whole declaration", async () => {
    const preview = await servePreview({ document: club, page });
    previews.push(preview);
    const handed = await handedTo(preview);
    expect(Object.keys(handed.document.kinds).sort()).toEqual(["ailment", "player", "signup", "team"]);
  });

  it("hands whoever keeps the app the whole declaration", async () => {
    const handed = await handedTo(await as({ kind: "human", id: "user:olu", roles: ["owner"] }));
    expect(Object.keys(handed.document.kinds).sort()).toEqual(["ailment", "player", "signup", "team"]);
    expect(Object.keys(handed.document.kinds["player"]!.fields).sort()).toEqual(["medical", "name"]);
  });
});

describe("what was deleted from the place menu", () => {
  it("is listed to a seat that may put it back, and to no other", async () => {
    const removed = [{ name: "lens:Ailment board", title: "Ailment board", kind: "ailment", at: "2026-12-01T00:00:00.000Z", until: "2026-12-31T00:00:00.000Z", lens: true as const }, { name: "ailment-chart", title: "Ailment chart", kind: "ailment", at: "2026-12-01T00:00:00.000Z", until: "2026-12-31T00:00:00.000Z" }];
    const views = { current: () => ({ hidden: [], removed, may: { views: true, declared: true } }), hide() {}, show() {}, remove() {}, restore() {}, declared() {} };
    const listed = async (may: { views: boolean; declared: boolean }) => ((await answerViews("GET", undefined, may, views)).body as { removed: { name: string }[] }).removed.map((view) => view.name);
    expect(await listed({ views: true, declared: true })).toEqual(["lens:Ailment board", "ailment-chart"]);
    expect(await listed({ views: true, declared: false })).toEqual(["ailment-chart"]);
    expect(await listed({ views: false, declared: false })).toEqual([]);
  });
});

describe("what was kept off the lists from the place menu", () => {
  const removed = [{ name: "ailment-chart", title: "Ailment chart", kind: "ailment", at: "2026-12-01T00:00:00.000Z", until: "2026-12-31T00:00:00.000Z" }, { name: "team-sheet", title: "Team sheet", kind: "team", at: "2026-12-01T00:00:00.000Z", until: "2026-12-31T00:00:00.000Z" }];
  const views = { current: () => ({ hidden: ["ailment-board", "team-board"], removed, may: { views: true, declared: true } }), hide() {}, show() {}, remove() {}, restore() {}, declared() {} };

  it("is told to a seat of the views it is handed, and of the kinds it sees", async () => {
    const seen = { kind: (kind: string) => kind === "team", view: (name: string) => name.startsWith("team") };
    const body = (await answerViews("GET", undefined, { views: true, declared: false }, views, seen)).body as { hidden: string[]; removed: { name: string }[] };
    expect(body.hidden).toEqual(["team-board"]);
    expect(body.removed.map((view) => view.name)).toEqual(["team-sheet"]);
    expect(JSON.stringify(body)).not.toContain("ailment");
  });

  it("is told whole where nothing is said of what the seat is handed", async () => {
    const body = (await answerViews("GET", undefined, { views: true, declared: false }, views)).body as { hidden: string[] };
    expect(body.hidden).toEqual(["ailment-board", "team-board"]);
  });

  it("is told by a preview to a member only of the views it is handed", async () => {
    const olu: Principal = { kind: "human", id: "user:olu", roles: ["owner"] };
    const preview = await servePreview({ document: club, page });
    previews.push(preview);
    const views = async (headers: Record<string, string> = {}) => ((await (await fetch(`${preview.url}/graview/views`, { headers })).json()) as { hidden: string[] }).hidden;
    const posted = await fetch(`${preview.url}/graview/views`, { method: "POST", headers: { "content-type": "application/json", origin: preview.url, ...seatHeaders(olu) }, body: JSON.stringify({ hide: "ailment-board" }) });
    expect(posted.status, await posted.clone().text()).toBe(200);
    expect(await views(seatHeaders(olu))).toEqual(["ailment-board"]);
    expect(await views(seatHeaders({ kind: "human", id: "user:pat", roles: ["parent"] }))).toEqual([]);
  });
});
