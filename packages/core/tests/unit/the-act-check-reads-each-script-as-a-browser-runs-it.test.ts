import { describe, expect, it } from "vitest";
import { actsFromCode } from "../../src/view-host.js";
import { actsFromFrame } from "../../src/permissions/acts-from-frame.js";

/**
 * THE ACT CHECK READS EACH SCRIPT AS A BROWSER RUNS IT, and follows the
 * ordinary names a view gives what asks. Advice only: the host still holds
 * the act.
 */
describe("a frame view's page", () => {
  it.each([
    [`<script type="text/plain">/*</script><script>const guest = connectGuest(); guest.act("finish", {});</script>`],
    [`<script type="application/json">"\`"</script><script type="module">connectGuest().act("finish");</script>`],
    [`<script type=text/template>{{ "</script><script>GraviewGuest.connect().act("finish");</script>`],
    [`<script>/*</script><script>connectGuest().act("finish");</script>`],
      [`<!-- <script type="text/plain"> --><script>connectGuest().act("x");</script>`],
    [`<div title='<script type=text/plain>'>x</div><script>connectGuest().act("x");</script>`],
  ])("finds an act whatever else the page holds: %s", (page) => expect(actsFromFrame(page)).toBe(true));

  it.each([
    [`<script type="application/json">{"say": "guest.act('finish')"}</script><script>const guest = connectGuest(); guest.navigate("a");</script>`],
  ])("reads no act in a page that asks for none: %s", (page) => expect(actsFromFrame(page)).toBe(false));

  it("still follows a name one script gives into the next", () => {
    expect(actsFromFrame(`<script>window.sheet = connectGuest();</script><script>sheet.act("finish");</script>`)).toBe(true);
  });
});

describe("a script view", () => {
  it.each([
    [`this.g = graview; this.g.act("finish", {});`],
    [`self.g = graview; g.act("finish", {});`],
    [`(graview).act("finish", {});`],
    [`const g = graview; ((g)).act("finish");`],
    [`const sheet = {}; sheet.ask = graview.act; sheet.ask("finish");`],
  ])("finds an act under an ordinary alias: %s", (source) => expect(actsFromCode(source)).toBe(true));

  it("reads none where there is none", () => {
    expect(actsFromCode(`this.g = graview; this.g.render("<p>act</p>");`)).toBe(false);
    expect(actsFromCode(`(graview).render(graview.html\`<p>(graview).act()</p>\`);`)).toBe(false);
  });
});
