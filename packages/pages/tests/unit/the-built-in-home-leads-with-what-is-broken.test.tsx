import { bindSchema, createSchema, defineNode, Store, type Violation } from "@graview/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { brokenRuleSentence } from "../../src/page-home.js";
import { PagesApp } from "../../src/index.js";

/**
 * THE BUILT-IN HOME LEADS WITH WHAT IS BROKEN (feature:f-designed-apps-next-pass).
 *
 * Its headline counted every kind — "16 modules, 17 docs, 14 decision
 * records and 7 people." — the largest words on the page, saying nothing
 * anyone checks. A composed home leads with what needs doing, and so does
 * this one: with no job leading, the rule broken on the most records the
 * home draws is its title, in one sentence, and the line under it is the
 * way to the fixes. With nothing broken, what the app holds is a quiet line
 * and the pictures are what the eye goes to.
 */
const duty = defineNode("duty", { fields: z.object({ label: z.string(), minutes: z.number(), owner: z.string().optional() }), plural: "Duties" });
const schema = createSchema([duty]);
const bound = bindSchema(schema);
const tooLong = bound.defineInvariant("too-long", {
  scope: { kind: "duty" },
  evaluate: ({ subject }): Violation[] =>
    subject.minutes > 60 ? [{ invariant: "too-long", subjectId: subject.id, label: "Every duty fits in an hour", message: `${subject.label} runs over an hour`, nodeIds: [subject.id], repairs: [] }] : [],
});
const owned = bound.defineInvariant("owned", {
  scope: { kind: "duty" },
  evaluate: ({ subject }): Violation[] =>
    subject.owner ? [] : [{ invariant: "owned", subjectId: subject.id, label: "Every duty has an owner", message: `Nobody owns ${subject.label}`, nodeIds: [subject.id], repairs: [] }],
});
const storeOf = (nodes: readonly Record<string, unknown>[]) => new Store({ schema, mutations: [], invariants: [tooLong, owned], snapshot: { nodes: nodes as never, edges: [] } });
const home = (nodes: readonly Record<string, unknown>[]) => renderToStaticMarkup(<PagesApp context={{ store: storeOf(nodes) }} initialPath="/" />);

describe("the built-in home's title", () => {
  it("is the rule broken on the most records, said in one sentence, with the way to the fixes under it", () => {
    const html = home([
      { id: "a", kind: "duty", label: "School run", minutes: 75, owner: "Ada" },
      { id: "b", kind: "duty", label: "Shop", minutes: 90 },
      { id: "c", kind: "duty", label: "Laundry", minutes: 120, owner: "Ada" },
    ]);
    expect(html).toMatch(/data-testid="home-lead">Three duties break “Every duty fits in an hour\.”<\/h2>/);
    expect(html).toMatch(/data-testid="problems-here"[^>]*>See each one and what would fix it, and one more rule broken</);
    // The count is not the headline: the bar and "What is here" say it.
    expect(html).not.toContain('data-testid="standing">');
  });

  it("is the rule's own sentence where it names one record", () => {
    const html = home([{ id: "a", kind: "duty", label: "School run", minutes: 75, owner: "Ada" }]);
    expect(html).toMatch(/data-testid="home-lead">School run runs over an hour\.<\/h2>/);
  });

  it("is what the app holds, said as a quiet line, where nothing is broken", () => {
    const html = home([
      { id: "a", kind: "duty", label: "School run", minutes: 30, owner: "Ada" },
      { id: "b", kind: "duty", label: "Shop", minutes: 20, owner: "Ada" },
    ]);
    expect(html).toMatch(/<h2 style="[^"]*color:var\(--graview-ink-muted\)[^"]*" data-graview-page-title="" data-graview-title-look="quiet" data-testid="standing">2 duties\.<\/h2>/);
    expect(html).not.toContain('data-testid="home-lead"');
  });
});

describe("the sentence a broken rule leads with", () => {
  const kindOf = () => "duty";
  const broken = (invariant: string, label: string, ids: readonly string[]): Violation[] => ids.map((id) => ({ invariant, label, message: `${id} breaks ${label}`, nodeIds: [id], repairs: [] }));

  it("takes the rule that names the most records, the first listed on a tie", () => {
    expect(brokenRuleSentence([...broken("a", "Rule A", ["1", "2"]), ...broken("b", "Rule B", ["3", "4", "5"])], schema, kindOf)).toBe("Three duties break “Rule B.”");
    expect(brokenRuleSentence([...broken("a", "Rule A", ["1", "2"]), ...broken("b", "Rule B", ["3", "4"])], schema, kindOf)).toBe("Two duties break “Rule A.”");
  });

  it("counts only the records the home draws, and keeps a rule's own question mark", () => {
    expect(brokenRuleSentence([...broken("a", "Rule A", ["1", "2", "3"]), ...broken("b", "Rule B", ["4", "5"])], schema, kindOf, new Set(["1", "4", "5"]))).toBe("Two duties break “Rule B.”");
    expect(brokenRuleSentence(broken("a", "Is every duty owned?", ["1", "2"]), schema, kindOf)).toBe("Two duties break “Is every duty owned?”");
  });

  it("counts the records that broke the rule, not the records each names beside its own", () => {
    // Three tasks break a rule, each naming the project it is in: three tasks break it, not four records.
    const kinds: Record<string, string> = { t1: "duty", t2: "duty", t3: "duty", p: "project" };
    const named: Violation[] = ["t1", "t2", "t3"].map((id) => ({ invariant: "in-time", subjectId: id, label: "Rule A", message: `${id} breaks Rule A`, nodeIds: [id, "p"], repairs: [] }));
    expect(brokenRuleSentence(named, schema, (id) => kinds[id])).toBe("Three duties break “Rule A.”");
    // A rule over the whole graph, whose subject is the rule record, still counts the records it names: two late beat one over-long.
    const whole: Violation = { invariant: "late", subjectId: "rule", label: "Nothing late", message: "two are late", nodeIds: ["t1", "t2"], repairs: [] };
    expect(brokenRuleSentence([{ ...named[0]!, invariant: "long" }, whole], schema, (id) => kinds[id])).toBe("Two are late.");
  });

  it("says a count past twelve in figures, and nothing where nothing is broken", () => {
    expect(brokenRuleSentence(broken("a", "Rule A", Array.from({ length: 14 }, (_, at) => String(at))), schema, kindOf)).toBe("14 duties break “Rule A.”");
    expect(brokenRuleSentence([], schema, kindOf)).toBeUndefined();
  });
});
