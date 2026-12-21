import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditFace, FACE_READS_CONTENT } from "../../src/cli/check/face.js";

/**
 * Graview HQ feature:f-site-starter-and-site-mode. A site's face reads a
 * lot's survey geometry and its map data from files, rightly: they are
 * drawings, not records. The project says so in its package.json, file by
 * file with the reason, and `face-reads-content-beside-the-graph` stands
 * down for that file alone; a mark with no reason silences nothing.
 */
let root: string;
const write = (file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text, "utf8");
};
const manifest = (assets?: Record<string, string>) => write("package.json", JSON.stringify({ name: "harbor", type: "module", ...(assets ? { graview: { assets } } : {}) }));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "graview-assets-"));
  write("src/site/survey.json", JSON.stringify({ lot: [[0, 0], [30, 0], [30, 40], [0, 40]] }));
  write("src/site/map/streets.json", JSON.stringify({ streets: [] }));
  write("src/site/pitch.json", JSON.stringify({ sections: [{ heading: "Why now" }] }));
  write("src/site/plan.tsx", [`import survey from "./survey.json";`, `import streets from "./map/streets.json";`, `import pitch from "./pitch.json";`, `export const all = [survey, streets, pitch];`].join("\n"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const read = () => auditFace(root).filter((finding) => finding.code === FACE_READS_CONTENT);

describe("a file the project marks as an asset", () => {
  it("unmarked, every JSON file the face reads is content beside the graph", () => {
    manifest();
    expect(read().map((finding) => finding.message.split(",")[0])).toEqual([
      "src/site/plan.tsx imports src/site/survey.json",
      "src/site/plan.tsx imports src/site/map/streets.json",
      "src/site/plan.tsx imports src/site/pitch.json",
    ]);
  });

  it("marked with its reason, a file or a folder is read where it is, and the rest is still said", () => {
    manifest({ "src/site/survey.json": "the lot's survey, drawn as the plan", "./src/site/map/": "street geometry the map draws" });
    const said = read();
    expect(said).toHaveLength(1);
    expect(said[0]!.message).toContain("src/site/pitch.json");
  });

  it("marked without a reason, silences nothing and says what the mark lacks", () => {
    manifest({ "src/site/survey.json": "  " });
    const survey = read().find((finding) => finding.message.includes("survey.json"));
    expect(survey?.message).toContain("without saying why");
    expect(survey?.fix).toContain("graview");
  });
});
