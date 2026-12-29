import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Principal } from "@graview/core";
import { servePreview, type Preview } from "../../src/serve-preview.js";

/**
 * A PREVIEW SHOWS WHO SET EACH WORKFLOW ONLY TO THE APP'S OWNERS: the
 * document, and the app compiled beside it, say who set a workflow to the
 * seat the preview sits in unasked and to an owner, and to no member, no
 * member who may change every record, and no visitor, of an
 * app whose sight keeps nothing from anybody.
 */
const SETTER = { id: "acct_setter_7f3a", name: "rowan.setter", roles: ["owner"] };

const chores = {
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  kinds: {
    chore: { noun: "chore", plural: "chores", label: "{title}", fields: { title: { type: "string", required: true }, done: { type: "boolean" } } },
  },
  acts: { "add-chore": { title: "Add a chore", creates: "chore" } },
  roles: ["owner", "editor", "member", "visitor"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: "*", kinds: "*" },
      { roles: ["member", "visitor"], mutations: ["add-chore"] },
    ],
  },
  workflows: {
    tidy: { title: "Set aside what is done", when: [{ every: "day 03:00" }], runsAs: "member", steps: [{ act: "archive-chore", over: { kind: "chore", where: "done" } }], setBy: SETTER },
  },
};

const PAGE = '<!doctype html><html><head><title>the page</title></head><body><div id="graview-app"></div></body></html>';
let page: string;
const previews: Preview[] = [];
const served = async (principal?: Principal) => {
  const preview = await servePreview({ document: chores, page, ...(principal ? { principal } : {}) });
  previews.push(preview);
  const answered = await fetch(`${preview.url}/graview/document`);
  expect(answered.status).toBe(200);
  return answered.text();
};
const says = (text: string) => text.includes(SETTER.id) || text.includes(SETTER.name);

beforeAll(() => {
  page = mkdtempSync(join(tmpdir(), "graview-workflow-setters-"));
  writeFileSync(join(page, "index.html"), PAGE);
});
afterAll(async () => {
  for (const preview of previews) await preview.close();
  rmSync(page, { recursive: true, force: true });
});

describe("a preview's document", () => {
  it("says who set a workflow to the seat it sits in unasked and to an owner", async () => {
    expect(says(await served())).toBe(true);
    expect(says(await served({ kind: "human", id: "user:olu", roles: ["owner"] }))).toBe(true);
  });

  it("says it to no member, no member who may change every record and no visitor", async () => {
    for (const seat of [
      { kind: "human", id: "user:mei", roles: ["member"] },
      { kind: "human", id: "user:eda", roles: ["editor"] },
      { kind: "human", id: "anonymous", roles: [], shared: true },
      { kind: "human", id: "user:lin", roles: ["owner"], linkVisitor: true },
    ] as Principal[]) {
      const said = await served(seat);
      expect(says(said), seat.id).toBe(false);
      expect(JSON.parse(said)).toHaveProperty("compiled");
    }
  });

  it("still hands a member who may change every record the workflow itself", async () => {
    const handed = JSON.parse(await served({ kind: "human", id: "user:eda", roles: ["editor"] })) as { document: { workflows?: Record<string, { title: string }> } };
    expect(handed.document.workflows?.["tidy"]?.title).toBe("Set aside what is done");
  });
});
