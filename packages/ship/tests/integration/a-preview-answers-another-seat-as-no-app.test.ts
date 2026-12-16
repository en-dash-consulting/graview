import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hr } from "../../../core/tests/document/two-linked-apps.js";
import { LINKED_DOOR_PATH } from "../../src/linked-door.js";
import { seatHeaders } from "../../src/remote.js";
import { servePreview, type Preview } from "../../src/serve-preview.js";

/*
 * A PREVIEW ANSWERS ANOTHER SEAT AS AN ADDRESS WITH NO APP. The preview's
 * door to records of another app reads only for the seat the page sits in;
 * any other seat, and a preview handed no reader, is answered a record, a
 * search and a walk exactly as at an address no relation goes to.
 */
const ORG = "@nick/en-dash-org";
const questions = (address: string) => [
  { ref: { address, kind: "person", id: "person-nick" } },
  { search: { address, kinds: ["person"], query: "", limit: 5 } },
  { walk: { from: { address, kind: "person", id: "person-nick" }, direction: "in", relation: "owner" } },
];

let page: string;
let preview: Preview;
let bare: Preview;
beforeAll(async () => {
  page = mkdtempSync(join(tmpdir(), "graview-preview-linked-"));
  writeFileSync(join(page, "index.html"), "<!doctype html><title>the page</title>");
  preview = await servePreview({ document: hr(), page, linked: async () => ({ id: "person-nick", label: "Nick" }) });
  bare = await servePreview({ document: hr(), page });
});
afterAll(async () => {
  await preview.close();
  await bare.close();
  rmSync(page, { recursive: true, force: true });
});

const ask = async (served: Preview, seat: Parameters<typeof seatHeaders>[0], question: unknown) =>
  (await (await fetch(`${served.url}${LINKED_DOOR_PATH}`, { method: "POST", headers: { "content-type": "application/json", ...seatHeaders(seat) }, body: JSON.stringify(question) })).json()) as unknown;

describe("a preview's door to another app", () => {
  it("reads for the seat the page sits in", async () => {
    expect(await ask(preview, preview.principal, questions(ORG)[0])).toEqual({ answer: { id: "person-nick", label: "Nick" } });
  });

  it("answers another seat, and a preview handed no reader, as an address no relation goes to", async () => {
    const other = { kind: "human" as const, id: "someone-else", roles: [] };
    for (const [at, question] of questions(ORG).entries()) {
      const nowhere = await ask(preview, other, questions("@nobody/nothing")[at]);
      expect(await ask(preview, other, question)).toEqual(nowhere);
      expect(await ask(bare, bare.principal, question)).toEqual(nowhere);
    }
  });
});
