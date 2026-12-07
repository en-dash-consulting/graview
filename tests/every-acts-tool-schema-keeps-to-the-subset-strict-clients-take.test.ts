import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import { deriveMutations, markdownField, z, defineNode, type AnySchema, type GraviewApp } from "@graview/core";
import { mutationToolSchema, nodeJsonSchema } from "@graview/core/json-schema";
import { toolDefinitions } from "@graview/tools";
import { carriedAddOns, STARTERS_DIR } from "../packages/core/src/cli/add-on.js";
import { mergeAddOn } from "../packages/core/src/scaffold/add-on.js";
import { discographyApp } from "../apps/discography/src/domain/app.js";
import { gauntletApp } from "../apps/gauntlet/src/domain/app.js";
import { launcherApp } from "../apps/launcher/src/domain/app.js";
import { rotaApp } from "../apps/rota/src/domain/app.js";
import { seedbedApp } from "../apps/seedbed/src/domain/app.js";
import { todoApp } from "../apps/todo/src/domain/app.js";

/**
 * Graview HQ feature:f-tool-schemas-strict-subset-markdown. Cursor, VS
 * Code's Copilot and Gemini take only a subset of JSON Schema in a tool's
 * input, and refuse a tool that steps outside it; Graview Cloud's lint
 * refuses it too. A Markdown field's `contentMediaType` was the key that
 * did (twelve findings on the Software Factory starter). This walks every
 * act's input schema, as the act's tool and as each surface lists it, of
 * every example app, the starter with each of its add-ons, and every
 * document fixture, and fails on a keyword outside the subset.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The keywords every strict client takes, and the formats they all know. */
const SUBSET = new Set([
  "type", "properties", "required", "additionalProperties", "items", "enum", "anyOf",
  "description", "title", "default", "pattern", "format",
  "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength", "maxLength", "minItems", "maxItems",
]);
const FORMATS = new Set(["date-time", "date", "time", "uri", "email", "uuid"]);
/** Graview's own `x-graview-*` notes, which a client reads past as an annotation. */
const vendor = (key: string) => key.startsWith("x-graview-");

/** Each keyword outside the subset, with where it was. */
function outside(schema: unknown, at: string, top = true): string[] {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) return [];
  const found: string[] = [];
  for (const [key, value] of Object.entries(schema)) {
    if (key === "$schema" && top) continue;
    if (key === "format" && !FORMATS.has(String(value))) found.push(`${at}: format "${String(value)}"`);
    else if (!SUBSET.has(key) && !vendor(key)) found.push(`${at}: ${key}`);
    if (key === "properties") for (const [name, one] of Object.entries(value as Record<string, unknown>)) found.push(...outside(one, `${at}.${name}`, false));
    else if ((key === "items" || key === "additionalProperties") && !Array.isArray(value)) found.push(...outside(value, `${at}[${key}]`, false));
    else if (Array.isArray(value) && key !== "enum" && key !== "required") value.forEach((one, n) => found.push(...outside(one, `${at}.${key}[${n}]`, false)));
  }
  return found;
}

type Appish = Pick<GraviewApp<AnySchema>, "schema" | "mutations" | "policy">;
const compiled = (document: unknown): Appish => {
  const made = compileDocument(document as never);
  if (!made.ok) throw new Error(`does not compile: ${JSON.stringify(made.findings ?? made).slice(0, 400)}`);
  return made.app as unknown as Appish;
};

const starter = JSON.parse(readFileSync(join(STARTERS_DIR, "software-factory/software-factory.template.json"), "utf8")) as { document: Record<string, unknown> };
const addOns = carriedAddOns().filter((one) => one.addOn.starter === "software-factory");
const fixtures = join(repo, "packages/core/tests/document/fixtures");

/** The starter's declaration with these add-ons taken, each after the ones it requires, as `graview add-on` takes them. */
function taken(ids: readonly string[]): unknown {
  let document = starter.document as never;
  const done = new Set<string>();
  const take = (id: string) => {
    if (done.has(id)) return;
    done.add(id);
    const one = addOns.find(({ addOn }) => addOn.id === id)!.addOn;
    for (const required of one.requires ?? []) take(required);
    const merged = mergeAddOn(document, one);
    if (!("document" in merged)) throw new Error(`${id} does not merge: ${JSON.stringify(merged)}`);
    document = merged.document as never;
  };
  for (const id of ids) take(id);
  return document;
}

const apps: [string, () => Appish][] = [
  ["todo", () => todoApp as unknown as Appish],
  ["rota", () => rotaApp as unknown as Appish],
  ["seedbed", () => seedbedApp as unknown as Appish],
  ["gauntlet", () => gauntletApp as unknown as Appish],
  ["discography", () => discographyApp as unknown as Appish],
  ["launcher", () => launcherApp as unknown as Appish],
  ["site", () => compiled(JSON.parse(readFileSync(join(repo, "apps/site/app.json"), "utf8")))],
  ["the Software Factory starter", () => compiled(starter.document)],
  ...addOns.map(({ addOn }): [string, () => Appish] => [`the Software Factory starter with ${addOn.id}`, () => compiled(taken([addOn.id]))]),
  ["the Software Factory starter with every add-on", () => compiled(taken(addOns.map(({ addOn }) => addOn.id)))],
  ...readdirSync(fixtures)
    .filter((name) => name.endsWith(".gdd.json"))
    .flatMap((name): [string, () => Appish][] => {
      const made = compileDocument(JSON.parse(readFileSync(join(fixtures, name), "utf8")));
      return made.ok ? [[name, () => made.app as unknown as Appish]] : [];
    }),
];

describe("every act's tool schema keeps to the subset strict clients take", () => {
  it("walks every app under apps/ that has a declaration, and the starter with every add-on it carries", () => {
    const declared = readdirSync(join(repo, "apps")).filter((dir) => existsSync(join(repo, "apps", dir, "src/domain/app.ts")) || existsSync(join(repo, "apps", dir, "app.json")));
    expect(declared.filter((dir) => !apps.some(([name]) => name === dir))).toEqual([]);
    expect(addOns.length).toBeGreaterThanOrEqual(4);
  });

  for (const [name, app] of apps) {
    it(`of ${name}`, () => {
      const given = app();
      const declared = (given.mutations ?? []) as unknown as { name: string; input: unknown }[];
      const acts = [...declared, ...deriveMutations(given.schema, declared as never)] as unknown as { name: string; input: unknown }[];
      expect(acts.length).toBeGreaterThan(0);
      const found = acts.flatMap((act) => outside(mutationToolSchema(act as never).inputSchema, act.name));
      // And as a surface lists them, with every tool a host can turn on.
      const { definitions } = toolDefinitions(given as never, { kind: "agent" } as never, { subscriptions: true, learned: true, drafts: "keep", workflows: { names: ["weekly"], manage: true } });
      for (const tool of definitions) found.push(...outside(tool.inputSchema, `tool ${tool.name}`));
      expect(found).toEqual([]);
    });
  }

  it("says a Markdown field in words, and keeps contentMediaType on the kind's own schema", () => {
    const brief = defineNode("brief", { fields: z.object({ title: z.string(), body: markdownField() }) });
    const body = (mutationToolSchema({ name: "add-brief", input: brief.fields }).inputSchema["properties"] as Record<string, Record<string, unknown>>)["body"]!;
    expect(body["contentMediaType"]).toBeUndefined();
    expect(body["description"]).toMatch(/Written in Markdown\.$/);
    expect((nodeJsonSchema(brief as never)["properties"] as Record<string, Record<string, unknown>>)["body"]).toMatchObject({ contentMediaType: "text/markdown" });
  });

  it("keeps a oneOf whose options a value could match two of", () => {
    const input = z.object({ either: z.xor([z.object({ a: z.string() }), z.object({ b: z.string() })]) });
    const either = (mutationToolSchema({ name: "set-either", input }).inputSchema["properties"] as Record<string, Record<string, unknown>>)["either"]!;
    expect(either["oneOf"]).toHaveLength(2);
    expect(either["anyOf"]).toBeUndefined();
  });

  it("says a literal as an enum of one, and a discriminated union as anyOf, which check the same", () => {
    const input = z.object({ spec: z.discriminatedUnion("type", [z.object({ type: z.literal("one") }), z.object({ type: z.literal("two") })]) });
    const spec = (mutationToolSchema({ name: "set-spec", input }).inputSchema["properties"] as Record<string, Record<string, unknown>>)["spec"]!;
    expect(JSON.stringify(spec)).not.toContain('"const"');
    expect(spec["anyOf"]).toEqual([
      { type: "object", properties: { type: { type: "string", enum: ["one"] } }, required: ["type"] },
      { type: "object", properties: { type: { type: "string", enum: ["two"] } }, required: ["type"] },
    ]);
  });
});
