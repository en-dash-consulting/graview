import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module of the scripts, with no declarations.
import { publishUntilServed } from "../scripts/lib/release.mjs";

/**
 * A PACKAGE IS PUBLISHED ONLY ONCE NPM SERVES IT. In 0.2.40, `npm publish`
 * for @graview/tools exited 0 and npm never served the version: no version,
 * no unpublish, the package's record untouched. The publish step said
 * "published", tagged and released it, and only the check after it found the
 * version missing. A publish now counts only when npm serves the version; a
 * version npm took no word of is published once more; and what npm said is
 * kept, so a silent drop is seen in the log.
 */
const quick = { wait: 0, tries: 3, sleep: async () => {} };
const said = { ok: true, said: "" };

describe("a package is published only once npm serves it", () => {
  it("counts a publish npm serves at once, publishing each package once", async () => {
    const published: string[] = [];
    const result = await publishUntilServed({ ...quick, names: ["a", "b"], publish: (name: string) => (published.push(name), said), served: () => true });
    expect(published).toEqual(["a", "b"]);
    expect(result.get("a")).toMatchObject({ served: true, attempts: 1 });
    expect(result.get("b")).toMatchObject({ served: true, attempts: 1 });
  });

  it("publishes every package before waiting for any", async () => {
    const calls: string[] = [];
    await publishUntilServed({ ...quick, names: ["a", "b"], publish: (name: string) => (calls.push(`publish ${name}`), said), served: (name: string) => (calls.push(`ask ${name}`), true) });
    expect(calls.slice(0, 2)).toEqual(["publish a", "publish b"]);
  });

  it("waits for a version npm serves a little later", async () => {
    let asked = 0;
    const result = await publishUntilServed({ ...quick, names: ["a"], publish: () => said, served: () => ++asked >= 3 });
    expect(result.get("a")).toMatchObject({ served: true, attempts: 1 });
  });

  it("publishes again only the package npm said yes to and never served", async () => {
    const published: string[] = [];
    const result = await publishUntilServed({
      ...quick,
      names: ["a", "tools"],
      publish: (name: string) => (published.push(name), said),
      served: (name: string) => name === "a" || published.filter((one) => one === "tools").length >= 2,
    });
    expect(published).toEqual(["a", "tools", "tools"]);
    expect(result.get("tools")).toMatchObject({ served: true, attempts: 2 });
  });

  it("fails with what npm said when the version is never served", async () => {
    const result = await publishUntilServed({ ...quick, names: ["tools"], publish: () => ({ ok: true, said: "+ @graview/tools@0.2.40" }), served: () => false });
    const tools = result.get("tools");
    expect(tools.served).toBe(false);
    expect(tools.attempts).toBe(2);
    expect(tools.said.join("\n")).toContain("+ @graview/tools@0.2.40");
  });

  it("does not count a refusal over a version npm already took as a failure, and waits for it", async () => {
    let asked = 0;
    let published = 0;
    const result = await publishUntilServed({
      ...quick,
      tries: 2,
      names: ["tools"],
      publish: () => (++published === 1 ? said : { ok: false, said: "npm error code E403 You cannot publish over the previously published versions: 0.2.40." }),
      served: () => ++asked > 3,
    });
    expect(published).toBe(2);
    expect(result.get("tools")).toMatchObject({ served: true, attempts: 2 });
  });

  it("fails a publish npm refused, with its words, and does not publish it again", async () => {
    let published = 0;
    const result = await publishUntilServed({ ...quick, names: ["tools"], publish: () => (++published, { ok: false, said: "npm error code E422 provenance" }), served: () => false });
    expect(published).toBe(1);
    expect(result.get("tools")).toMatchObject({ served: false, attempts: 1 });
    expect(result.get("tools").said.join("\n")).toContain("E422");
  });
});
