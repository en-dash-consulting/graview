import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { editDocument, upgradeDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/document/compile-checked.js";
import { compileDocumentWithoutCheck } from "../../src/document/compile.js";
import { placesOf } from "../../src/app-places.js";
import { itemNamed, kindListOf } from "../../src/view-items.js";

/*
 * FORMAT 2 (Graview HQ feature:f-format-2-views-items): a kind's lists and
 * the lenses are one list of views, `views.items`. Every example app's
 * declaration, as format 1 said it, was kept with the places it had
 * (`fixtures/format-1/<app>.json`, captured from the build before format
 * 2): upgraded, it loses nothing, and every place it had is still reached
 * at its address.
 */

type Json = Record<string, any>;
const dir = new URL("./fixtures/format-1/", import.meta.url);
const examples = readdirSync(dir).filter((file) => file.endsWith(".json")).map((file) => [file.replace(/\.json$/, ""), JSON.parse(readFileSync(new URL(file, dir), "utf8"))] as [string, { document: Json; places: { address: string; title: string }[] }]);

const upgraded = (document: Json): Json => upgradeDocument(document).document as Json;
const appOf = (document: Json) => {
  const compiled = compileDocumentWithoutCheck(document as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.slice(0, 3)));
  return compiled.app;
};

describe("every example app's format-1 declaration, upgraded to format 2", () => {
  it("is kept for every example app the tree has", () => {
    expect(examples.map(([name]) => name)).toEqual(expect.arrayContaining(["todo", "rota", "seedbed", "gauntlet", "discography", "site"]));
  });

  for (const [name, { document, places }] of examples) {
    describe(name, () => {
      const after = upgraded(document);
      const items: Json[] = after["views"]?.["items"] ?? [];

      it("is format 2, says its views as views.items, and says no list, switch or titled lens the old way", () => {
        expect(after["formatVersion"]).toBe(2);
        expect(after["pages"]?.["lists"]).toBeUndefined();
        expect(after["pages"]?.["scene"]).toBeUndefined();
        expect(after["pages"]?.["pages"]).toBeUndefined();
        expect((after["lenses"] ?? []).filter((lens: Json) => typeof lens["title"] === "string")).toEqual([]);
      });

      it("reaches every place it had at the address it had, under the title it had", () => {
        const now = placesOf(appOf(after));
        for (const place of places) {
          const same = now.find((one) => one.address === place.address);
          if (same) {
            expect(same.title, place.address).toBe(place.title);
            continue;
          }
          // A picture folded into another (or into a kind's list) answers its old address word as an alias.
          const word = place.address.replace(/^\/places\//, "");
          const answers = itemNamed(items as never, word);
          expect(answers !== undefined && (answers.id === word || (answers.aliases ?? []).includes(word)), `${place.address} is no longer reached`).toBe(true);
        }
      });

      it("keeps each kind's list as format 1 said it: its filters, order, grouping, export and roles", () => {
        const lists: Json = document["pages"]?.["lists"] ?? {};
        for (const [kind, list] of Object.entries(lists)) {
          const { opens, ...rest } = list as Json;
          const kept = kindListOf(items as never, kind) as Json | undefined;
          expect({ ...kept, opens: undefined }, kind).toEqual({ ...rest, opens: undefined });
          // The view a list opens as is named by its id, which is the address word its title had.
          if (opens !== undefined) expect(itemNamed(items as never, kept!["opens"])?.title).toBe(opens);
        }
      });

      it("keeps every titled lens's bindings, options and roles, and what kept it off the lists", () => {
        for (const lens of (document["lenses"] ?? []) as Json[]) {
          if (typeof lens["title"] !== "string") continue;
          const item = itemNamed(items as never, lens["title"]) as Json | undefined;
          expect(item, lens["title"]).toBeDefined();
          if (item!["draws"] === "list") continue;
          expect(item!["draws"]).toBe(lens["name"]);
          for (const key of ["bindings", "options", "roles", "create"]) expect(item![key], `${lens["title"]}: ${key}`).toEqual(lens[key]);
          expect(item!["hidden"] === true).toBe(lens["hidden"] === true);
        }
      });

      it("is the same upgraded twice as once, and leaves the document it was handed as it was", () => {
        const handed = structuredClone(document);
        upgraded(handed);
        expect(handed).toEqual(document);
        expect(upgraded(after)).toEqual(after);
      });
    });
  }
});

describe("a stored format-1 document", () => {
  const [, { document }] = examples.find(([name]) => name === "todo")!;

  it("still opens unmigrated: compiling reads it as format 2 and leaves what was handed as format 1", () => {
    const stored = structuredClone(document);
    const compiled = compileDocument(stored as never);
    expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings.slice(0, 2))).toBe(true);
    expect(stored).toEqual(document);
    expect(stored["formatVersion"]).toBe(1);
    expect(compiled.ok && compiled.app.viewItems?.length).toBeGreaterThan(0);
  });

  it("is moved by the host's explicit call: upgradeDocument hands back format 2 and the format it came from, to keep as one new version", () => {
    const moved = upgradeDocument(document);
    expect(moved.from).toBe(1);
    expect((moved.document as Json)["formatVersion"]).toBe(2);
    expect(compileDocument(moved.document as never).ok).toBe(true);
  });

  it("is written in format 2 by the first edit made to it, which says so", () => {
    const outcome = editDocument(document as never, [{ op: "set-name", name: "Things" }]);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.upgraded).toBe(1);
    expect(outcome.document.formatVersion).toBe(2);
    expect(outcome.said[0]).toMatch(/format 2 now \(it was in format 1\)/);
  });
});

describe("a format-2 document", () => {
  const base = upgraded(examples.find(([name]) => name === "todo")![1].document);
  const refused = (document: Json) => {
    const compiled = compileDocument(document as never);
    return compiled.ok ? [] : compiled.findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.code} ${finding.path}`);
  };

  it("compiles as upgraded", () => {
    expect(refused(base)).toEqual([]);
  });

  it("refuses a kind's list said the old way, under pages.lists", () => {
    expect(refused({ ...base, pages: { ...base["pages"], lists: { task: { export: false } } } })).toContain("pages-lists-moved pages.lists");
  });

  it("refuses the scene-and-pages switch's words", () => {
    expect(refused({ ...base, pages: { ...base["pages"], scene: "Map" } })).toContain("pages-switch-gone pages.scene");
  });

  it("refuses a titled lens, which is a view and belongs in views.items", () => {
    const lenses = [...(base["lenses"] ?? []), { name: "calendar", title: "Due", bindings: { task: { start: "due" } } }];
    expect(refused({ ...base, lenses }).some((said) => said.startsWith("lens-is-a-view lenses."))).toBe(true);
  });

  it("refuses a view said with the old lens keys", () => {
    const items = [...base["views"]["items"], { id: "due", title: "Due", name: "calendar", on: "task", draws: "calendar" }];
    expect(refused({ ...base, views: { ...base["views"], items } })).toEqual(expect.arrayContaining([expect.stringMatching(/^unknown-key views\.items\.\d+/)]));
  });
});

describe("the upgrade loses nothing a lens said", () => {
  const kinds = { task: { fields: { name: { type: "string" }, due: { type: "date" } } }, bug: { fields: { name: { type: "string" }, due: { type: "date" } } } };
  const format1 = (more: Json): Json => ({ format: "graview-document", formatVersion: 1, name: "Folds", kinds, ...more });
  const itemsOf = (document: Json): Json[] => upgraded(document)["views"]?.["items"] ?? [];

  it("folds a lens that only lists a kind into that kind's list, and keeps one that says more as a picture of its own", () => {
    const plain = { name: "blocks", title: "All", on: "task", options: { blocks: [{ list: "all('task')" }] } };
    expect(itemsOf(format1({ lenses: [plain] }))).toEqual([{ id: "all", of: "task", draws: "list", title: "All" }]);
    const arranged = { ...plain, arrangedBy: { group: "due" } };
    expect(itemsOf(format1({ lenses: [arranged] }))).toEqual([expect.objectContaining({ id: "all", draws: "blocks", arrangedBy: { group: "due" } })]);
    const cards = { ...plain, options: { blocks: [{ list: "all('task')", as: "card" }] } };
    expect(itemsOf(format1({ lenses: [cards] }))).toEqual([expect.objectContaining({ id: "all", draws: "blocks" })]);
  });

  it("keeps two lenses of one picture as two views, each at its own address, and leaves which to keep to the checker's finding", () => {
    const week = (title: string, more: Json = {}) => ({ name: "calendar", title, on: "task", bindings: { task: { start: "due" } }, ...more });
    const moved = upgradeDocument(format1({ lenses: [week("Week A"), week("Week B")], pages: { primary: ["Week A", "Week B"] } }));
    const document = moved.document as Json;
    expect(document["views"]["items"].map((item: Json) => [item["id"], item["title"], item["aliases"]])).toEqual([["week-a", "Week A", undefined], ["week-b", "Week B", undefined]]);
    expect(document["pages"]["primary"]).toEqual(["week-a", "week-b"]);
    expect(moved.folded).toBeUndefined();
    const compiled = compileDocument(document as never);
    expect(compiled.findings.filter((finding) => finding.code === "check:view-duplicates-another").map((finding) => finding.message)).toEqual([expect.stringContaining('"Week A" and "Week B"')]);
  });

  it("folds one lens that only lists a kind into its list, names it in what the upgrade and the first edit say, and keeps a second such lens a view", () => {
    const all = (title: string) => ({ name: "blocks", title, on: "task", options: { blocks: [{ list: "all('task')" }] } });
    const handed = format1({ lenses: [all("Everything"), all("All of it")] });
    const moved = upgradeDocument(handed);
    expect(moved.folded).toEqual([{ title: "Everything", into: "everything", kind: "task", titled: true, lands: true }]);
    const items = (moved.document as Json)["views"]["items"] as Json[];
    expect(items.map((item) => [item["id"], item["title"], item["draws"]])).toEqual([["everything", "Everything", "list"], ["all-of-it", "All of it", "blocks"]]);
    const edited = editDocument(handed as never, [{ op: "set-name", name: "Folded" }]);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.said[1]).toBe('"Everything" only listed every task, so it is the list of tasks now (everything), under its title; its old address still lands there.');
  });

  it("refuses a kind called items in format 2, where the views are", () => {
    const compiled = compileDocument({ ...upgraded(format1({})), kinds: { ...kinds, items: { fields: { name: { type: "string" } } } } } as never);
    expect(compiled.findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.code} ${finding.path}`)).toContain("kind-name-reserved kinds.items");
  });
});
