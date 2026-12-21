// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import type { AppAddress, DescribedApp, Refused, UniverseDescription } from "@graview/hub/runtime";
import { mountGraverse, type Graverse, type GraverseClient } from "../../src/index.js";

/*
 * A COUNT CUT AT ITS BUDGET IS "AT LEAST" (Graview HQ feature:f-sighted-count;
 * docs/larger-apps.md, D3). An app's facts name the kinds whose count the
 * sighted count cut (`AppFacts.atLeast`), and the Graverse says each such
 * number, and every total it is part of, as "at least n" — never as the
 * whole of what the seat sees.
 */
const TODAY = "2026-12-16T12:00:00.000Z";

const described = (address: string, name: string, counts: Record<string, number>, atLeast?: string[]): DescribedApp => ({
  app: { address: address as AppAddress, name, url: `/${address}/`, space: "demos" },
  state: "ready",
  host: { kind: "local", checkouts: [] },
  facts: { seen: Object.keys(counts), counts, changedByKind: {}, unlinked: 0, store: "live", ...(atLeast ? { atLeast } : {}) },
});

const refused = async (): Promise<Refused> => ({ refused: "no" });
const client = (apps: readonly DescribedApp[]): GraverseClient => ({
  async describe(): Promise<UniverseDescription> {
    return { apps: [...apps], spaces: [], overlap: [], starts: [], noFactsYet: [], slow: [], said: "" };
  },
  cloud: refused as never,
  async *find() {},
  apps: refused,
  look: refused,
  add: async () => ({ ok: false, said: "no" }),
  remove: async () => ({ ok: false, said: "no" }),
  use: async () => ({ ok: false, said: "no" }),
  async *scan() {},
  graverse: refused,
});

let mounted: Graverse | null = null;
afterEach(() => {
  mounted?.destroy();
  mounted = null;
  document.body.innerHTML = "";
});

describe("the Graverse says a count cut at its budget is at least its number", () => {
  it("says an app's records as at least their sum where a kind's count was cut, and exactly where none was", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    mounted = mountGraverse(root, {
      client: client([described("@demos/big", "Big", { note: 100_000, tag: 12 }, ["note"]), described("@demos/small", "Small", { note: 30 })]),
      space: false,
      kept: false,
      manage: false,
      today: TODAY,
    });
    await mounted.ready;
    const counts = Object.fromEntries([...root.querySelectorAll(".gv-row.app")].map((row) => [row.querySelector(".t")?.textContent, row.querySelector(".n")?.textContent]));
    expect(counts).toEqual({ Big: "at least 100,012", Small: "30" });
  });
});
