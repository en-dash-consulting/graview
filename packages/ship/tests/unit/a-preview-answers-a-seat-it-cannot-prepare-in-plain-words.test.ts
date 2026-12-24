import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * A PREVIEW ANSWERS A SEAT IT CANNOT PREPARE IN PLAIN WORDS: where the
 * declaration a seat is handed does not compile, the seat is told only that
 * the app could not be prepared for it, and the host's log says why — for a
 * member and a visitor's form alike.
 */
vi.mock("@graview/core/declaration-seen", async (original) => {
  const real = await original<typeof import("@graview/core/declaration-seen")>();
  return {
    ...real,
    declarationSeenBy: (document: Record<string, unknown>) => ({ ...document, pages: { first: "nowhere-at-all" }, kinds: { ...(document["kinds"] as object), broken: { noun: "broken", plural: "brokens", label: "{missing}", fields: { title: { type: "nonsense-type" } } } } }),
  };
});

const { servePreview } = await import("../../src/serve-preview.js");

const club = {
  format: "graview-document",
  formatVersion: 2,
  name: "Club",
  kinds: {
    team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } } },
    signup: { noun: "sign-up", plural: "sign-ups", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "sign-up": { title: "Sign up", creates: "signup" } },
  forms: { join: { act: "sign-up", title: "Join" } },
  roles: ["owner", "parent", "visitor"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["visitor"], mutations: ["sign-up"] },
    ],
    sees: [
      { roles: "*", kinds: ["team"] },
      { roles: ["owner"], kinds: ["signup"] },
    ],
  },
};

let page: string;
const closing: (() => Promise<void>)[] = [];
beforeAll(() => {
  page = mkdtempSync(join(tmpdir(), "graview-not-prepared-"));
  writeFileSync(join(page, "index.html"), '<!doctype html><html><head><title>the page</title></head><body><div id="graview-app"></div></body></html>');
});
afterAll(async () => {
  for (const close of closing) await close();
  rmSync(page, { recursive: true, force: true });
});

describe("a seat whose declaration cannot be prepared", () => {
  it("is told so in plain words, and the host's log says why", async () => {
    const logged: string[] = [];
    const error = vi.spyOn(console, "error").mockImplementation((...said: unknown[]) => void logged.push(said.map(String).join(" ")));
    try {
      const preview = await servePreview({ document: club, page, principal: { kind: "human", id: "user:pat", roles: ["parent"] } });
      closing.push(() => preview.close());
      for (const path of ["/graview/document", "/graview/document?form=join"]) {
        const answered = await fetch(`${preview.url}${path}`);
        expect(answered.status).toBe(500);
        const body = await answered.text();
        expect(JSON.parse(body)).toEqual({ error: "This app could not be prepared for you." });
        for (const name of ["broken", "nonsense-type", "nowhere-at-all"]) expect(body).not.toContain(name);
      }
      expect(logged.some((line) => line.includes("broken"))).toBe(true);
    } finally {
      error.mockRestore();
    }
  });
});
