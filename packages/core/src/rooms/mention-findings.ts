import type { GraviewApp } from "../app.js";
import type { AnySchema } from "../schema/schema.js";
import { foldedWithoutPersonas, unfoldedApp } from "./kind.js";
import { ACT_AS, PERSONA_HELD_FIELDS, PERSONA_OWNER, PERSONAS, STOP_ACTING_AS } from "./persona-acts.js";

/*
 * THE KINDS CHAT MAY NAME, JUDGED (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as), in one vocabulary for a
 * document and a TypeScript app. Codes, each an error:
 * `mention-kind-unlabeled` (a kind marked `mentionable` or `persona` with no
 * label, so `@` would offer its records by id), `persona-without-owner` (a
 * persona kind with no `owner` relation to the people) and
 * `persona-claim-fields` (one missing a field its claim is kept in), and
 * `persona-acts-not-loaded` (a warning: the app was put together where acting
 * as a persona was not loaded, so it has no `graview:act-as`).
 */

export type MentionFindingCode = "mention-kind-unlabeled" | "persona-without-owner" | "persona-claim-fields" | "persona-acts-not-loaded";

export interface MentionFinding {
  readonly code: MentionFindingCode;
  readonly severity: "error" | "warning";
  readonly kind: string;
  readonly key: "mentionable" | "persona" | "label" | "edges" | "fields";
  readonly message: string;
  readonly fix: string;
}

/** A kind as these findings read it. */
export interface MentionKind {
  readonly kind: string;
  readonly mentionable?: boolean;
  readonly persona?: boolean;
  readonly people?: boolean;
  /** Whether a record of it has a name of its own: a label, or a `label` field. */
  readonly labeled: boolean;
  readonly fields: readonly string[];
  readonly edges: Readonly<Record<string, { readonly to: readonly string[] | "*" }>>;
  /** Whether a persona's acts were there when the app was put together: false says they were not. */
  readonly actsLoaded?: boolean;
}

/** Every finding about the kinds chat may name. */
export function mentionFindings(kinds: readonly MentionKind[]): MentionFinding[] {
  const out: MentionFinding[] = [];
  const people = kinds.filter((one) => one.people).map((one) => one.kind);
  for (const kind of kinds) {
    if (!kind.mentionable && !kind.persona) continue;
    const said = `The kind "${kind.kind}"`;
    if (!kind.labeled) out.push({ code: "mention-kind-unlabeled", severity: "error", kind: kind.kind, key: "label", message: `${said} may be named in chat, and has no label, so "@" would offer its records by their ids.`, fix: `Give it a label ("label": "{name}"), or a "name" field.` });
    if (!kind.persona) continue;
    const owner = kind.edges[PERSONA_OWNER];
    if (!owner || (owner.to !== "*" && !owner.to.some((to) => people.includes(to)))) {
      out.push({ code: "persona-without-owner", severity: "error", kind: kind.kind, key: "edges", message: `${said} is a persona, and has no "${PERSONA_OWNER}" relation to ${people.length > 0 ? `the people ("${people[0]}")` : "a kind of the people"}, so nobody may act as it and a mention of it reaches nobody.`, fix: people.length > 0 ? `Add a relation "${PERSONA_OWNER}" to "${people[0]}".` : `Mark the kind people are with "people": true, and add a relation "${PERSONA_OWNER}" to it.` });
    }
    if (kind.actsLoaded === false) out.push({ code: "persona-acts-not-loaded", severity: "warning", kind: kind.kind, key: "persona", message: `${said} is a persona, and acting as a persona was not loaded where this app was put together, so it has no ${ACT_AS} or ${STOP_ACTING_AS}: no agent may act as it here.`, fix: `Declare it with personaKind(), or import from "@graview/core/rooms" before the app is defined or compiled. graview serve, preview, mcp, the dev server and the hub load it themselves.` });
    const missing = PERSONA_HELD_FIELDS.filter((field) => !kind.fields.includes(field));
    if (missing.length > 0) out.push({ code: "persona-claim-fields", severity: "error", kind: kind.kind, key: "fields", message: `${said} is a persona, and has no ${missing.map((one) => `"${one}"`).join(", ")}: who acts as it is kept there.`, fix: `Add ${missing.length === 1 ? "an optional text field" : "optional text fields"} ${missing.map((one) => `"${one}"`).join(", ")}, or declare it with personaKind().` });
  }
  return out;
}

/** Every finding about a TypeScript app's mentionable and persona kinds. */
export function appMentionFindings(app: GraviewApp<AnySchema>): MentionFinding[] {
  const own = unfoldedApp(app);
  return mentionFindings(
    own.schema.definitions.map((definition) => {
      const marks = definition as { readonly mentionable?: boolean; readonly persona?: boolean; readonly people?: boolean };
      const fields = Object.keys((definition.fields as { readonly shape?: Record<string, unknown> }).shape ?? {});
      return {
        kind: definition.kind,
        ...(marks.mentionable ? { mentionable: true } : {}),
        ...(marks.persona ? { persona: true } : {}),
        ...(marks.people ? { people: true } : {}),
        labeled: definition.label !== undefined || fields.includes("label"),
        fields,
        edges: definition.edges as MentionKind["edges"],
        ...(marks.persona ? { actsLoaded: !foldedWithoutPersonas(app) && !foldedWithoutPersonas(own) } : {}),
      };
    }),
  );
}

/** Every finding about a document's mentionable and persona kinds, with the document's paths. */
/** The fields a document names a record by when it says no label (`compiled.ts`'s default): its `name`, `title` or `label`. */
const NAMING_FIELDS = ["name", "title", "label"] as const;

export function documentMentionFindings(document: { readonly kinds?: Readonly<Record<string, { readonly mentionable?: boolean; readonly persona?: boolean; readonly people?: boolean; readonly label?: unknown; readonly fields?: Readonly<Record<string, unknown>>; readonly edges?: Readonly<Record<string, { readonly to?: unknown }>> }>> }): { readonly severity: "error" | "warning"; readonly code: string; readonly path: string; readonly message: string; readonly fix: string }[] {
  const kinds = Object.entries(document.kinds ?? {}).map(([kind, spec]): MentionKind => {
    const fields = Object.keys(spec?.fields ?? {});
    const edges = Object.fromEntries(Object.entries(spec?.edges ?? {}).map(([name, edge]) => [name, { to: edge?.to === "*" ? "*" : Array.isArray(edge?.to) ? (edge.to as string[]) : typeof edge?.to === "string" ? [edge.to] : [] }])) as MentionKind["edges"];
    return { kind, ...(spec?.mentionable ? { mentionable: true } : {}), ...(spec?.persona ? { persona: true } : {}), ...(spec?.people ? { people: true } : {}), labeled: spec?.label !== undefined || NAMING_FIELDS.some((one) => fields.includes(one)), fields, edges, ...(spec?.persona ? { actsLoaded: PERSONAS.acts !== undefined } : {}) };
  });
  return mentionFindings(kinds).map((finding) => ({ severity: finding.severity, code: finding.code, path: `kinds.${finding.kind}${finding.key === "label" ? "" : `.${finding.key}`}`, message: finding.message, fix: finding.fix }));
}
