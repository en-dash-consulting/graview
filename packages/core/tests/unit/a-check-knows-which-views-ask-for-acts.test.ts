import { describe, expect, it } from "vitest";
import { actsFromCode, actsFromFrame, createSchema, defineApp, defineNode, z } from "../../src/index.js";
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
    `<p>Don't wait</p><button onclick="guest.act('finish', {})">Finish</button><script>const guest = GraviewGuest.connect();</script>`,
  ])("asks: %s", (page) => expect(actsFromFrame(page)).toBe(true));

  it.each([
    `<script>const guest = connectGuest(); /* guest.act("finish") */ // guest.act("finish")\n</script>`,
    `const guest = connectGuest(); say("call guest.act(name) to finish");`,
    "const guest = connectGuest(); say(`guest.act(name)`);",
    `const guest = connectGuest(); const quote = /["']/; stage.act("one");`,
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

describe("a view that reads a conversation", () => {
  it("is named where every member sees every record of the app", () => {
    const app = defineApp({ name: "Cars", schema: createSchema([defineNode("car", { fields: z.object({ label: z.string() }), plural: "Cars" })]), mutations: [] });
    const view = (name: string, kinds: string[]): HostView => ({ name, attach: "car", reads: { kinds }, source: `graview.act("finish", {})` });
    const held = viewsHeld(app as never, [view("plain", []), view("talk", ["message"])], "Here");
    expect(held.map((one) => [one.code, one.names])).toEqual([["view-acts-from-code", ["talk"]]]);
  });
});
