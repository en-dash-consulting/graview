import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GraviewApi } from "../credentials/GraviewApi.credentials";
import { GraviewOAuth2Api } from "../credentials/GraviewOAuth2Api.credentials";

/**
 * THE NODE POINTS AT GRAVIEW CLOUD'S OWN PAGE FOR IT (Graview HQ
 * feature:f-n8n-node-docs-current). The Graview Cloud credential's help
 * opened this repository on GitHub, and the README said Cloud did not send
 * record events yet, which it does. The Cloud credential's help is
 * https://graview.cloud/docs/n8n, and the README says record events come
 * from Graview Cloud and from `graview serve` alike. The credential for any
 * host keeps the README's own section, which says what `graview serve` asks.
 */
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

describe("the n8n node's help", () => {
  it("opens Graview Cloud's n8n page from the Cloud credential, and the README's from the one for any host", () => {
    expect(new GraviewOAuth2Api().documentationUrl).toBe("https://graview.cloud/docs/n8n");
    expect(new GraviewApi().documentationUrl).toBe("https://github.com/en-dash-consulting/graview/tree/main/integrations/n8n-nodes-graview#credentials");
  });

  it("says Graview Cloud sends record events, and links its n8n page", () => {
    expect(readme).not.toMatch(/record events come from Graview Cloud as it adds/);
    expect(readme).toMatch(/Graview Cloud and `graview serve` both send new messages and record events/);
    expect(readme).toContain("https://graview.cloud/docs/n8n");
  });
});
