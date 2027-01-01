import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, z } from "../../src/index.js";
import { actsFromCode } from "../../src/view-host.js";
import { actsFromFrame } from "../../src/permissions/acts-from-frame.js";
import { viewsHeld } from "../../src/document/sight-notices.js";
import type { HostView } from "../../src/views/types.js";

/**
 * A CHECK KNOWS WHICH VIEWS ASK FOR ACTS, under whatever name their code
 * gives what asks, and reads neither its comments nor its words as code.
 */
describe("a frame view's page", () => {
  it.each([
    `<script type="module">const guest = connectGuest(); button.onclick = () => guest.act("finish", {});</script>`,
    `<script type="module">connectGuest().act("finish", {});</script>`,
    `<script type="module">(await connectGuest()).act("finish", {});</script>`,
    `<script>const host = GraviewGuest.connect(); go.onclick = () => host.act("finish", {});</script>`,
    `import { connectGuest as open } from "@graview/guest";\nconst sheet = open();\nconst again = sheet;\nagain?.act("finish", {});`,
    `const { act: ask } = connectGuest(); ask("finish", {});`,
    `const guest = connectGuest(); const ask = guest.act; ask("finish");`,
    `const guest = connectGuest(); guest["act"]("finish", {});`,
    "const guest = connectGuest(); say(`done ${await guest.act('finish', {})}`);",
    `const guest = connectGuest(); if (ready) /["']/.test(name) && guest.act("finish");`,
    `const { connect } = GraviewGuest; const sheet = connect(); sheet.act("finish");`,
    `const G = window.GraviewGuest; G.connect().act("finish");`,
    `const open = (host: Guest) => host; const sheet: Guest = connectGuest(); sheet.act("finish");`,
    `connectGuest().then(async (sheet) => sheet.act("finish"));`,
    `<p>Don't wait</p><button onclick="guest.act('finish', {})">Finish</button><script>const guest = GraviewGuest.connect();</script>`,
  ])("asks: %s", (page) => expect(actsFromFrame(page)).toBe(true));

  it.each([
    `<script>const guest = connectGuest(); /* guest.act("finish") */ // guest.act("finish")\n</script>`,
    `const guest = connectGuest(); say("call guest.act(name) to finish");`,
    "const guest = connectGuest(); say(`guest.act(name)`);",
    `const guest = connectGuest(); const quote = /["']/; stage.act("one");`,
    `const socket = wires.connect("a"); socket.act("finish"); wires.connect("b").act("finish");`,
    `const guest = connectGuest(); stage(connectGuest()).act("one");`,
    `<p>guest.act("finish")</p><script>const guest = connectGuest(); guest.navigate("a");</script>`,
  ])("does not: %s", (page) => expect(actsFromFrame(page)).toBe(false));
});

describe("a script view", () => {
  it("asks under any name it gives graview, and not in its words", () => {
    expect(actsFromCode(`const g = graview; g.on("click", "button", () => g.act("finish", {}));`)).toBe(true);
    expect(actsFromCode(`const { act } = graview; act("finish", {});`)).toBe(true);
    expect(actsFromCode(`graview.render(graview.html\`<p>graview.act("finish")</p>\`); // graview.act("x")`)).toBe(false);
    expect(actsFromCode(`graview.on("acted", "button", (event) => graview.act);`)).toBe(false);
  });
});

describe("a script that says a page's words", () => {
  it.each([
    `const page = "<script>one</script>"; graview.act("finish", {});`,
    `// <script>\ngraview.act("finish", {}); // </script>`,
    "graview.act('finish', {}); const page = `<script>`;",
  ])("is read whole: %s", (script) => expect(actsFromCode(script)).toBe(true));
});

describe("a view as large as a view may be", () => {
  const SIZE = 256 * 1024;
  const filled = (part: string) => part.repeat(Math.ceil(SIZE / part.length)).slice(0, SIZE);
  const chain = (root: string) => {
    const links: string[] = [];
    for (let at = 0, size = 0; size < SIZE; at += 1) size += links[links.push(`a${at + 1}=a${at};`) - 1]!.length;
    return `${links.reverse().join("")}a0=${root};`;
  };
  const quickest = (work: () => unknown) => Math.min(...[0, 1, 2].map(() => {
    const from = performance.now();
    work();
    return performance.now() - from;
  }));
  /* The same size of plain code, read on the same machine a moment before. */
  const PLAIN = filled(`const total = rows.reduce((sum, row) => sum + row.cost, 0);\n`);
  const shapes: Record<string, string> = {
    "names given one another, last first": chain("graview"),
    "a name and a colon": filled("a:"),
    "one name": filled("a"),
    "values in parentheses": `x=${filled("(")}`,
    "calls in calls": `${filled("connectGuest(").slice(0, SIZE / 2)}${")".repeat(SIZE / 2)}`,
    "givings in braces": filled("{a="),
    "marks": filled("+"),
    "patterns with no end": filled("=/["),
    "keys": filled("["),
    "spaces": `a${filled(" ")}`,
    "one name given to many": filled("b=graview;"),
    "scripts with no end": filled("<script>"),
    "scripts with no beginning": filled("<script "),
    "words on a page": `<script></script>${filled(" onx='")}`,
  };
  it.each(Object.entries(shapes))("is read as quickly as any: %s", (_said, source) => {
    const reference = Math.max(5, quickest(() => [actsFromCode(PLAIN), actsFromFrame(PLAIN)]));
    expect(quickest(() => [actsFromCode(source), actsFromFrame(source)]) / reference).toBeLessThan(25);
  }, 60_000);
  it("follows a name through every other it is given", () => {
    expect(actsFromCode(`${chain("graview")}a9.act("finish");`)).toBe(true);
    expect(actsFromCode(`${chain("stage")}a9.act("finish");`)).toBe(false);
  });
});

describe("a view that reads a conversation", () => {
  it("is named where every member sees every record of the app", () => {
    const app = defineApp({ name: "Cars", schema: createSchema([defineNode("car", { fields: z.object({ label: z.string() }), plural: "Cars" })]), mutations: [] });
    const view = (name: string, kinds: string[]): HostView => ({ name, attach: "car", reads: { kinds }, source: `graview.act("finish", {})` });
    const held = viewsHeld(app as never, [view("plain", []), view("talk", ["message"])], "Here");
    expect(held.map((one) => [one.code, one.names])).toEqual([["view-acts-from-code", ["talk"]]]);
  });
});
