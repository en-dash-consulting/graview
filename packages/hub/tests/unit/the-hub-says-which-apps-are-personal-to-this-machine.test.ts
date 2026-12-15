import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main as core } from "@graview/core/cli";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appPlacesFor } from "../../src/places.js";

/**
 * THE HUB SAYS WHICH APPS ARE PERSONAL TO THIS MACHINE (Graview HQ
 * feature:f-any-record-reference). Its registry keeps each app's
 * checkouts; one with a checkout in a git repository is shared — it
 * travels with the repository — and one whose every checkout is outside
 * any (the Graverse app in `~/.graview/graverse/`) is this machine's alone.
 * `graview check` is handed that, so a shared app whose relation goes to a
 * personal one is refused (`linked-personal`).
 */
let root: string;
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function machine() {
  root = mkdtempSync(join(tmpdir(), "graview-places-"));
  const repo = join(root, "work", "team-notes");
  mkdirSync(join(repo, ".git"), { recursive: true });
  const graverse = join(root, "home", ".graview", "graverse");
  mkdirSync(graverse, { recursive: true });
  const registry = join(root, "home", ".graview", "hub.json");
  const checkout = (path: string) => ({ checkouts: [{ path, entry: "app.json", data: ".graview", added: "2026-12-15T00:00:00.000Z", current: true }], declared: true });
  writeFileSync(registry, JSON.stringify({ version: 1, person: { id: "preview", name: "You" }, apps: { "@nick/team-notes": checkout(repo), "@me/graverse": checkout(graverse) } }));
  return { repo, graverse, registry };
}

describe("where the apps on this machine live", () => {
  it("is shared for an app with a checkout in a repository and personal for one outside any, an app it does not hold unsaid", () => {
    const { repo, graverse, registry } = machine();
    const places = appPlacesFor(join(repo, "app.json"), registry)!;
    expect(places.here).toBe("shared");
    expect(places.placeOf("@nick/team-notes")).toBe("shared");
    expect(places.placeOf("@me/graverse")).toBe("personal");
    expect(places.placeOf("@Me/Graverse")).toBe("personal");
    expect(places.placeOf("@ana/elsewhere")).toBeUndefined();
    expect(appPlacesFor(graverse, registry)?.here).toBe("personal");
    expect(appPlacesFor(repo, join(root, "nowhere.json"))).toBeUndefined();
  });

  it("lets graview check refuse a shared app's relation to a personal one", async () => {
    const { repo, registry } = machine();
    const entry = join(repo, "app.json");
    writeFileSync(
      entry,
      JSON.stringify({
        format: "graview-document",
        formatVersion: 1,
        name: "Team notes",
        kinds: { note: { fields: { title: { type: "string", required: true } }, edges: { pinned: { to: ["@me/graverse/bookmark"], cardinality: "one" } }, label: "{title}" } },
        acts: { "add-note": { title: "Add a note", creates: "note" } },
      }),
    );
    const said: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => (said.push(String(chunk)), true));
    expect(await core(["check", entry, "--json"], { places: (at) => appPlacesFor(at, registry) })).toBe(1);
    const { findings } = JSON.parse(said.join("")) as { findings: { code: string; path: string }[] };
    expect(findings.filter((f) => f.code === "linked-personal")).toEqual([expect.objectContaining({ path: "kinds.note.edges.pinned.to" })]);
    said.length = 0;
    expect(await core(["check", entry, "--json"])).toBe(0);
  });
});
