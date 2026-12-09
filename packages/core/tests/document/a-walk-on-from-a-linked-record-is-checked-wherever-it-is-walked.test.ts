import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { computedValues } from "../../src/blocks.js";
import { validateViewSpecs } from "../../src/document/index.js";
import { conditionProblems, jobFindings, jobWorldOfApp } from "../../src/job-findings.js";
import { linkedReads, readLinkedThrough } from "../../src/index.js";
import type { GraviewDocument } from "../../src/document/index.js";
import { ADMIN, compiled, hr, twoApps } from "./two-linked-apps.js";

/**
 * A WALK ON FROM A LINKED RECORD IS CHECKED WHEREVER IT IS WALKED (HQ
 * feature:f-linked-records-in-views-follow-ups). The evaluator walks on
 * from a record of another app in that app — `in(person, 'owner')`, and
 * `in('owner')` inside a `where` over linked records — but the checker
 * refused the one-argument form inside a `where`, and refused both in a
 * view spec and in a job's `where`, naming the far app's relation as one
 * this app lacks. Each is accepted where the evaluator walks it, and a
 * relation no kind of either app could mean is still refused.
 */
const OWNERS = "count(people where count(in('owner')) > 0)";
const OWNS = "count(in(person, 'owner'))";

const errors = (doc: unknown) => compileDocument(doc).findings.filter((f) => f.severity === "error");
const withKinds = (patch: (kinds: Record<string, Record<string, unknown>>) => void): GraviewDocument => {
  const doc = structuredClone(hr()) as unknown as { kinds: Record<string, Record<string, unknown>> };
  patch(doc.kinds);
  return doc as unknown as GraviewDocument;
};

describe("a walk in one-argument form inside a where over linked records", () => {
  it("is accepted in a computed value, and walks there as the evaluator does", async () => {
    const doc = withKinds((kinds) => void (kinds["team"]!["computed"] = { owners: OWNERS }));
    expect(errors(doc)).toEqual([]);
    const { hrStore, host } = twoApps(doc);
    const reads = linkedReads(host, ADMIN);
    readLinkedThrough(hrStore.graph, reads.read);
    const values = () => computedValues(hrStore.schema, hrStore.graph as never, hrStore.graph.getNode("t1") as never, { today: "2026-12-09" }).values;
    for (let round = 0; round < 3; round++) {
      values();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    // Nick owns Billing and Payroll, Ana owns Search: both on the team own something.
    expect(values()["owners"]).toBe(2);
  });

  it("is accepted in a rule", () => {
    const doc = { ...withKinds(() => undefined), rules: { "nobody-owns": { title: "Nobody owns", over: "team", require: `${OWNERS} == 0` } } };
    expect(errors(doc)).toEqual([]);
  });

  it("is accepted in a sort or a filter of a set walked on from a link, the two-argument form inside it too", () => {
    const doc = withKinds((kinds) => void (kinds["team"]!["computed"] = { busiest: "count(people where count(in('owner') | in(in('second'), 'part')) > 1)" }));
    expect(errors(doc)).toEqual([]);
  });

  it("is accepted from a set put in order", () => {
    const doc = withKinds((kinds) => void (kinds["team"]!["computed"] = { sorted: "count(sort(people, name) where count(in('owner')) > 0)" }));
    expect(errors(doc)).toEqual([]);
  });

  it("is still refused where the set holds this app's own records too: taken away from them, or joined with them", () => {
    const doc = withKinds((kinds) => {
      kinds["team"]!["edges"] = { ...(kinds["team"]!["edges"] as object), next: { to: ["team"], cardinality: "many" } };
      kinds["team"]!["computed"] = {
        less: "count((out('next') - people) where count(in('owner')) > 0)",
        either: "count((people | out('next')) where count(in('owner')) > 0)",
        walked: "count(in(out('next') - people, 'owner'))",
      };
    });
    expect(errors(doc).map((f) => [f.code, f.path])).toEqual([
      ["computed-edge", "kinds.team.computed.less"],
      ["computed-edge", "kinds.team.computed.either"],
      ["computed-edge", "kinds.team.computed.walked"],
    ]);
  });

  it("is still refused where the set is this app's own, and names the relation it lacks", () => {
    const doc = withKinds((kinds) => {
      kinds["departure"]!["edges"] = { ...(kinds["departure"]!["edges"] as object), next: { to: ["departure"], cardinality: "many" } };
      kinds["departure"]!["computed"] = { strays: "count(out('next') where count(in('owner')) > 0)" };
    });
    expect(errors(doc).map((f) => [f.code, f.path])).toEqual([["computed-edge", "kinds.departure.computed.strays"]]);
  });
});

describe("a walk on from a linked record in a view spec", () => {
  const views = (blocks: unknown[]) => ({ ...hr(), views: { departure: { page: blocks } } });
  const teamViews = (blocks: unknown[]) => ({ ...hr(), views: { team: { page: blocks } } });

  it("is accepted in a document's view, in either form", () => {
    expect(errors(views([{ figure: OWNS, label: "Owns" }]))).toEqual([]);
    expect(errors(teamViews([{ figure: OWNERS, label: "Owners" }]))).toEqual([]);
  });

  it("is accepted in a declared app's view specs", () => {
    const app = compiled(hr());
    expect(validateViewSpecs(app.schema, { departure: { page: [{ figure: OWNS, label: "Owns" }] }, team: { page: [{ figure: OWNERS, label: "Owners" }] } })).toEqual([]);
  });

  it("is still refused where nothing links another app", () => {
    expect(errors(views([{ figure: "count(in('owner'))", label: "Owns" }])).map((f) => f.code)).toEqual(["view-edge"]);
  });
});

describe("a walk on from a linked record in a job's where", () => {
  const withJob = (where: string, kind = "departure") => ({ ...hr(), purpose: { for: "People leaving", jobs: [{ name: "still-owning", ask: "Who still owns something?", kind, where }] } });

  it("is accepted in a document's job, in either form", () => {
    expect(errors(withJob(`${OWNS} > 0`))).toEqual([]);
    expect(errors(withJob(`${OWNERS} > 0`, "team"))).toEqual([]);
  });

  it("is accepted in a declared app's job", () => {
    const app = compiled(hr());
    const world = jobWorldOfApp(app);
    expect(jobFindings({ for: "People leaving", jobs: [{ name: "still-owning", ask: "Who still owns something?", kind: "departure", where: `${OWNS} > 0` }] }, world)).toEqual([]);
    expect(jobFindings({ for: "People leaving", jobs: [{ name: "owners", ask: "Which teams own things?", kind: "team", where: `${OWNERS} > 0` }] }, world)).toEqual([]);
  });

  it("is still refused where nothing links another app", () => {
    expect(errors(withJob("count(in('owner')) > 0")).map((f) => f.code)).toEqual(["job-where"]);
  });

  it("is refused in a workflow's where, which no viewer reads and so no other app answers", () => {
    const app = compiled(hr());
    const world = jobWorldOfApp(app);
    expect(conditionProblems(`${OWNS} > 0`, "departure", world.kinds.get("departure")!, world)).toEqual(['its where walks "owner", which is not a relation any kind declares']);
  });
});
