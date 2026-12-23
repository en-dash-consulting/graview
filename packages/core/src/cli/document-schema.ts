import * as z from "../schema/zod.js";
import { DECLARED_ADDRESS } from "../app-address.js";
import { ConnectionSpec } from "../document/connection-spec.js";
import { PurposeSpec } from "../document/purpose-spec.js";
import { DevicesSpec } from "../document/devices-spec.js";
import { FindableObjectSpec } from "../document/findable-spec.js";
import { WorkflowSpec } from "../document/workflow-spec.js";
import { ActSpec, DocumentSpec, FieldSpec, KindSpec, RecordArgSpec, RuleSpec } from "../document/schema.js";
import { BLOCK_KEYS, FIGURE_EMPHASES, FIGURE_FORMATS, LIST_AS, MAX_LIST_LIMIT, MAX_TEXT_LINES, VIEW_FIELD_FORMATS, VIEW_SLOTS, VIEW_TONES } from "../document/views.js";
import { SHIPPED_LENSES, SHIPPED_LENS_NAMES } from "../places.js";
import { fileShape } from "../schema/files.js";

/*
 * THE DECLARATION DOCUMENT AS JSON SCHEMA, one per version, from the shape
 * the compiler reads (`DocumentSpec`) — never written by hand, so it cannot
 * say a key the compiler refuses or refuse one it reads. The build writes it
 * to `dist/document.schema.json`, `@graview/core/document.schema.json`, and
 * a document that names it in `$schema` is checked in an editor as it is
 * typed: an unknown key is underlined there, not refused at run time.
 *
 * zod says every key, type, pattern, range and closed object itself. What
 * it cannot say is a refinement — a function — so the few the format has
 * are said here again, in JSON Schema's words, and the test that holds this
 * schema to the compiler (`the-document-schema-is-the-compilers`) catches
 * one said wrong.
 *
 * LENSES AND BLOCKS are read by the compiler loosely and judged by the
 * checker afterwards, sentence by sentence, so zod has nothing to say about
 * them and an editor gave no help with a lens's name, its options or a
 * view's blocks. They are said here from the tables the checker judges by:
 * `SHIPPED_LENSES` (each lens's name, roles and options) and `BLOCK_KEYS`
 * (each block and what it may say besides). A lens's name and options are
 * held tighter than the compiler holds them — it warns (`lens-not-shipped`,
 * `lens-option-unknown`) where the editor underlines — because a document
 * can only draw the lenses Graview ships, and the document editor already
 * refuses any other.
 */

/** Where a version's schema is served: the published tarball's own file. */
export const documentSchemaUrl = (version: string) => `https://unpkg.com/@graview/core@${version}/dist/document.schema.json`;

/** The two naming conventions, said together wherever a name is written: the first write met them one at a time. */
export const NAMING =
  'Kinds, acts, rules and roles are kebab-case, like "tool-note"; fields and relations are camelCase, like "supersededBy", so a rule can say them bare. A kind keeps the name it is given, because every record stores it.';

/** A name every object already answers to: no field or relation may be called one. */
const INHERITED = Object.getOwnPropertyNames(Object.prototype);

type Json = Record<string, unknown>;
/** The shape a lazily built one stands for: what the override is handed as it walks the document's shape. */
const built = (lazy: z.ZodMiniLazy): unknown => lazy._zod.innerType;
const at = (schema: Json, ...path: string[]): Json => path.reduce<Json>((node, key) => (node[key] ?? {}) as Json, schema);

export function documentJsonSchema(version: string): Json {
  const [documentSpec, kindSpec, fieldSpec, ruleSpec, actSpec, recordArgSpec] = [built(DocumentSpec), built(KindSpec), built(FieldSpec), built(RuleSpec), built(ActSpec), built(RecordArgSpec)];
  const schema = z.toJSONSchema(documentSpec as z.ZodMiniType, {
    io: "input",
    unrepresentable: "any",
    override: ({ zodSchema, jsonSchema }) => {
      const json = jsonSchema as Json;
      if (zodSchema === documentSpec) {
        Object.assign(at(json, "properties", "kinds"), { minProperties: 1, maxProperties: 40, description: `The kinds of record, by name. ${NAMING}` });
        for (const what of ["kinds", "acts", "rules"]) Object.assign(at(json, "properties", what, "propertyNames"), { description: NAMING });
      }
      if (zodSchema === kindSpec) {
        Object.assign(at(json, "properties", "fields"), { minProperties: 1, description: `The kind's fields, by name. ${NAMING}` });
        Object.assign(at(json, "properties", "fields", "propertyNames"), { not: { enum: ["id", "kind", ...INHERITED] }, description: NAMING });
        Object.assign(at(json, "properties", "edges", "propertyNames"), { not: { enum: INHERITED }, description: NAMING });
        Object.assign(at(json, "properties", "edges"), { description: `The kind's relations, by name. ${NAMING}` });
        Object.assign(at(json, "properties", "computed"), { maxProperties: 20 });
      }
      if (zodSchema === actSpec) Object.assign(at(json, "properties", "args"), { description: ACT_ARGS_SAID });
      if (zodSchema === recordArgSpec) json["description"] = RECORD_ARG_SAID;
      if (zodSchema === ruleSpec) {
        // A rule is judged by what it requires or by what it covers, one or the other (Roadmap f-rule-covers-every); a coverage rule is over a kind.
        json["oneOf"] = [{ required: ["require"], not: { required: ["covers"] } }, { required: ["covers"], not: { required: ["require"] }, properties: { over: { not: { const: "graph" } } } }];
      }
      if (zodSchema === fieldSpec) {
        Object.assign(at(json, "properties", "type"), { description: FIELD_TYPE_SAID });
        json["allOf"] = [
          // An enum lists its options, and only an enum has them.
          { if: { properties: { type: { const: "enum" } } }, then: { required: ["options"] }, else: { not: { required: ["options"] } } },
          // Only an enum takes several of its options (FR-233).
          { if: { properties: { type: { const: "enum" } } }, else: { not: { required: ["multiple"] } } },
          // Only a list says what it is a list `of`.
          { if: { properties: { type: { const: "list" } } }, else: { not: { required: ["of"] } } },
        ];
      }
    },
  }) as Json;
  const { $schema, ...rest } = schema;
  const properties = at(rest, "properties");
  // The address the app claims (FR-243): read loosely by the compiler, judged by the checker (`address-*`), its shape said here for an editor.
  properties["address"] = {
    type: "string",
    pattern: DECLARED_ADDRESS.source,
    description: "The address the app claims, `@<space>/<app>`: each part lower-case letters, digits and dashes, like `@neumo/pricing`. Two checkouts that claim one address are one app on this machine. A claim: a host of many apps gives the app the address it has there.",
  };
  properties["lenses"] = { description: (properties["lenses"] as Json | undefined)?.["description"] ?? LENSES_SAID, type: "array", items: lensSchema() };
  properties["views"] = {
    description: "The app's views, one list (`items`): each kind's list and every picture, in order, each at its own address. Beside it, each kind's views by kind — its card, row and page, each a list of blocks — and `home`: the home view, a list of blocks about no one record.",
    type: "object",
    properties: { items: { description: ITEMS_SAID, type: "array", maxItems: 80, items: viewItemSchema() } },
    additionalProperties: {
      anyOf: [
        { type: "object", properties: Object.fromEntries(VIEW_SLOTS.map((slot) => [slot, blocks(`The blocks a ${slot} draws.`)])), additionalProperties: false },
        blocks("The home view's blocks (under `home`)."),
      ],
    },
  };
  // A connection is read loosely by the compiler and judged by the checker (`connection-findings.ts`): its whole shape, said here for an editor.
  const { $schema: _connection, ...connection } = z.toJSONSchema(built(ConnectionSpec) as z.ZodMiniType, { io: "input", unrepresentable: "any" }) as Json;
  properties["connections"] = {
    description: "Other systems this app is kept in step with, by name: a Google calendar (`system: google-calendar`), a Notion database (`system: notion`) or a Todoist project (`system: todoist`). `graview serve` and `graview preview` run them, with credentials from the environment; none is ever written here.",
    type: "object",
    propertyNames: at(properties, "connections", "propertyNames"),
    additionalProperties: connection,
  };
  // A purpose likewise (Roadmap f-app-jobs, `purpose-spec.ts`): read loosely by the compiler, judged by the checker, said here whole.
  const { $schema: _purpose, ...purpose } = z.toJSONSchema(built(PurposeSpec) as z.ZodMiniType, { io: "input", unrepresentable: "any" }) as Json;
  properties["purpose"] = {
    ...purpose,
    description: "Who the app is for (`for`), and up to twelve jobs they come to it to do: each a question in their words (`ask`), answered by the records of one kind (`kind`) a rule-language condition holds for (`where`), in an order (`sort`), with the act they usually take next (`act`), for some roles or everybody (`roles`).",
  };
  // A device's screens likewise (Roadmap f-device-nav-bar, `devices-spec.ts`): read loosely by the compiler, judged by the checker, said here whole.
  const { $schema: _devices, ...devices } = z.toJSONSchema(built(DevicesSpec) as z.ZodMiniType, { io: "input", unrepresentable: "any" }) as Json;
  properties["devices"] = {
    ...devices,
    description: "The screens a device offers along the strip at its foot, in order, beside Refresh: each a place (`place`: `home`, a kind's plural, a lens's `as`, an address, or `job:<name>`) and the word under its press (`label`, at most 12 characters). At most 4. Unsaid, the home and the app's jobs, else the places its bar stands.",
  };
  // How the app is found by search and AI (Graview HQ feature:f-app-found-by-search-and-ai, `findable-spec.ts`): read loosely by the compiler, judged by the checker, said here whole.
  const { $schema: _findable, ...findable } = z.toJSONSchema(built(FindableObjectSpec) as z.ZodMiniType, { io: "input", unrepresentable: "any" }) as Json;
  properties["findable"] = {
    description:
      "How the app is found by search engines and AI assistants, when its host serves it to people signed out: `false` turns it off (every page says noindex); else its title and description in a search result, whether AI crawlers may read it (`ai`), the kinds, places and records kept out (`hide`), and what each kind is in schema.org's words (`kinds.<kind>.is`: event, place, product, article, person or faq) with the field that fills each property (`fields`). Nothing a signed-out visitor may not see is ever in it.",
    anyOf: [{ const: false }, findable],
  };
  // Workflows likewise (Roadmap f-jobs-declared, `workflow-spec.ts`): read loosely by the compiler, judged by the checker, said here whole.
  const { $schema: _workflow, ...workflow } = z.toJSONSchema(built(WorkflowSpec) as z.ZodMiniType, { io: "input", unrepresentable: "any" }) as Json;
  properties["workflows"] = {
    description: "What the app does on its own, by name: each a title, what starts it (`when`: `every` in words like \"sunday 18:00\", `cron`, a record `made` or `changed`, a connection `synced`, or `byHand`), whether it is paused, what its changes become (`approve`: apply, suggest or ask) and its steps in order — run an act (`act`, once or `over` the records a rule picks, `key` for what it makes) or let a model propose (`agent`).",
    type: "object",
    propertyNames: { pattern: "^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$" },
    additionalProperties: workflow,
  };
  // Rooms (Graview HQ feature:f-chat-rooms, `rooms/shape.ts`): read loosely by the compiler, judged by the checker, said here whole.
  const roles = { type: "array", items: { type: "string" }, minItems: 1 };
  properties["rooms"] = {
    description: "Where the app's people talk to each other, by address word: each a `title`, and `about` a kind for a thread on each of its records (none: one room for the whole app). `read`, `post` and `moderate` name the roles that may read it, post in it and remove anybody's message; unsaid, whoever may see the app (or the record), whoever may read it, and nobody but each message's author. `mentions: false` reads `@Name` as plain words. What is said is a record of the framework's `message` kind.",
    type: "object",
    propertyNames: { pattern: "^[a-z][a-z0-9-]*$" },
    additionalProperties: {
      type: "object",
      additionalProperties: false,
      required: ["title"],
      properties: {
        title: { type: "string", minLength: 1, maxLength: 60 },
        description: { type: "string" },
        about: { type: "string" },
        read: roles,
        post: roles,
        moderate: roles,
        mentions: { type: "boolean" },
      },
    },
  };
  rest["$defs"] = { ...((rest["$defs"] as Json | undefined) ?? {}), ...blockDefs(), FileValue: fileValueSchema() };
  return {
    $schema,
    $id: documentSchemaUrl(version),
    title: `Graview declaration document, format ${String(at(rest, "properties", "formatVersion")["const"])} (@graview/core ${version})`,
    description:
      'A whole Graview app as one JSON object: its kinds, fields, relations, acts, rules, roles, views and brand. `graview check --document <file>` compiles it and says what is wrong in words; this schema is the same shape, for an editor. Name it in a document\'s "$schema".',
    ...rest,
  };
}

/** What a field's type holds, where a document's own words do not say it: what the host hands for a file. */
const FIELD_TYPE_SAID =
  'What the field holds. An `image`, `video` or `file` field (and a `list` of one) holds what the host stored: a `FileValue` (`#/$defs/FileValue`), never the bytes. `phone` and `place` are words drawn as a link to call and to a map, `duration` a whole number of minutes, and `time` a time of day kept as "15:00".';

/** What every key of a stored file says, by key: the host's upload answers it, and a record keeps it. */
const FILE_VALUE_SAID: Readonly<Record<string, string>> = {
  href: "A path on the host, under its base (`/graview/files/3f9a….pdf`): never a scheme, another host, a backslash or a path that climbs.",
  name: "What it was called when it was put on the record: `porch.jpg`.",
  type: "Its media type: `image/jpeg`, `application/pdf`.",
  bytes: "Its size in bytes.",
  width: "A picture's or a video's width in pixels, where the host knows it.",
  height: "A picture's or a video's height in pixels, where the host knows it.",
  caption: "What it shows, in words: at most 500 characters.",
  poster: "A video's picture drawn before it plays: a path on the host.",
  duration: "A video's length in seconds.",
  captions: "A video's captions: a WebVTT file, a path on the host.",
  at: "When the file was made, as the host read it from the file: an ISO date and time with an offset or Z.",
  focus: "Where a picture's subject is: `x` from its left and `y` from its top, each from 0 to 1.",
  cutout: "Whether a picture is drawn on no ground of its own, so a view draws it whole.",
  preview:
    "A picture of a document its host made — a PDF's first page — drawn where a picture of the record is: its card, its row, its page and a view that asks for pictures. `src` is the picture, `thumb` a smaller one for a card or a row, each a path on the host; `width` and `height` are `src`'s in pixels. A new file is a new value with its own preview.",
};

/** A stored file, as JSON Schema: the shape a store keeps (`fileShape`), each key said. */
function fileValueSchema(): Json {
  const { $schema: _file, ...file } = z.toJSONSchema(z.object(fileShape()) as z.ZodMiniType, { io: "input", unrepresentable: "any" }) as Json;
  const properties = at(file, "properties");
  for (const [key, said] of Object.entries(FILE_VALUE_SAID)) Object.assign(at(properties, key), { description: said });
  return { ...file, description: "A file a record keeps: what the host's upload answered (FR-162). The host hands it to an act that sets an `image`, `video` or `file` field." };
}

/** What an act's `args` says, for an editor and an agent reading the schema (Roadmap f-authoring-schemas-args-workflows). */
const ACT_ARGS_SAID =
  'What the act asks for, by argument, where its effects alone do not say it well. A value for a field is a field\'s shape: { "type": "string", "required": true }, with its range or options. An argument an effect links or acts on ("$to" in { "connect": "broughtBy", "from": "$new", "to": "$to" }) names a record and says no type: { "required": false } asks for it with a picker that may be left empty, and the effects that read it are skipped when it is. Unsaid, an argument is asked for as the field or relation it fills.';
const RECORD_ARG_SAID = 'An argument naming a record: its kinds are the relation\'s, so it says only whether it may be left out ("required", true unless said) and the question it asks ("description").';

const LENSES_SAID = "Lenses with no place of their own: each names a lens and binds it, bindings the checker holds. A picture the app shows is one of its views (`views.items`).";
const ITEMS_SAID =
  'The app\'s views, in order (format 2): a kind\'s list ({ "id": "tasks", "of": "task", "draws": "list", "options": { "group": "done" } }), a picture a lens Graview ships draws ({ "id": "the-week", "title": "The week", "of": "task", "draws": "calendar", "options": { "range": "week" } }), a blocks place, or a host\'s view ("draws": "view:<its name>"). The id is its address word: a picture is at /places/<id>, and pages.order, primary, first and hide name it by its id.';

const blocks = (description: string): Json => ({ description, type: "array", items: { $ref: "#/$defs/ViewBlock" } });
const expression: Json = { type: "string", minLength: 1, maxLength: 2000, description: "A line of the rule language, like \"status == 'booked'\" or \"count(all('offer'))\"." };
const template: Json = { type: "string", minLength: 1, maxLength: 300, description: 'Words with {field} in braces, like "{name}" or "{quote|money}".' };
const words: Json = { type: "string", minLength: 1 };
const tone: Json = {
  description: `${VIEW_TONES.join(", ")}, or { "expr": … } that works one out.`,
  anyOf: [{ enum: [...VIEW_TONES] }, { type: "object", properties: { expr: expression }, required: ["expr"], additionalProperties: false }],
};

/** What the key that names a block holds: `{"title": "{name}"}`, `{"list": "out('holds')"}`. */
const BLOCK_VALUE: Readonly<Record<string, Json>> = {
  title: template,
  headline: template,
  figure: { description: 'An expression for a number worked out, or true for the kind\'s picture: {"figure": true}.', anyOf: [expression, { const: true }] },
  list: expression,
  text: template,
  badge: template,
  field: { type: "string", description: "A field of the record, drawn as it is declared." },
  image: { type: "string", description: "A field holding pictures." },
  progress: { type: "object", properties: { value: expression, max: expression }, required: ["value", "max"], additionalProperties: false },
  group: blocks("The blocks drawn together."),
  when: expression,
  divider: { const: true },
};

/** A text's or a field's face: the brand's mono (`brand.typography.mono`), for a path, a version or code. */
const mono: Json = { type: "boolean", description: "Set in the brand's mono face (brand.typography.mono), every figure one width: a path, a version, code." };

/** What each block may say besides, by block: `BLOCK_KEYS` names them, this says what each holds. */
const BLOCK_OPTIONS: Readonly<Record<string, Readonly<Record<string, Json>>>> = {
  title: {},
  headline: {},
  list: {
    sort: {
      description: 'A key read from each record, lowest first, or { "by": key, "direction": "asc" | "desc" | "choices" }.',
      anyOf: [expression, { type: "object", properties: { by: expression, direction: { enum: ["asc", "desc", "choices"] } }, required: ["by"], additionalProperties: false }],
    },
    limit: { type: "integer", minimum: 1, maximum: MAX_LIST_LIMIT },
    group: {
      description: 'A choice field, or { "by": field, "headings": { choice: words } }.',
      anyOf: [words, { type: "object", properties: { by: words, headings: { type: "object", additionalProperties: { type: "string" } } }, required: ["by"], additionalProperties: false }],
    },
    empty: words,
    as: { enum: [...LIST_AS] },
  },
  text: { tone, lines: { type: "integer", minimum: 0, maximum: MAX_TEXT_LINES, description: "How many lines a card or a row shows before the text is cut short; 0 shows it whole." }, mono },
  badge: { tone },
  field: { as: { enum: [...VIEW_FIELD_FORMATS] }, currency: words, label: { ...words, description: "The words said before the value. A row says them only where the block writes them: a list's rows say one field in one column." }, mono },
  image: { as: { enum: ["thumb", "gallery"] }, label: words },
  progress: { label: words },
  group: { direction: { enum: ["row", "column"] } },
  when: { show: blocks("The blocks shown while the expression holds.") },
  divider: {},
  figure: { as: { enum: [...FIGURE_FORMATS] }, currency: words, label: words, emphasis: { enum: [...FIGURE_EMPHASES] } },
};

/**
 * A view's block, one shape per block the checker knows. Built from
 * `BLOCK_KEYS`, so a block or a key added there and not said here stops the
 * build rather than going untyped.
 */
function blockDefs(): Json {
  const shapes = Object.entries(BLOCK_KEYS).map(([block, keys]) => {
    const value = BLOCK_VALUE[block];
    const options = BLOCK_OPTIONS[block];
    if (!value || !options) throw new Error(`document-schema: the "${block}" block has no JSON Schema; say it in BLOCK_VALUE and BLOCK_OPTIONS.`);
    for (const key of keys) if (!options[key]) throw new Error(`document-schema: the "${block}" block's "${key}" has no JSON Schema; say it in BLOCK_OPTIONS.`);
    return {
      type: "object",
      properties: { [block]: value, ...Object.fromEntries(keys.map((key) => [key, options[key]!])), key: { type: "string", description: "What a face claims this block by." } },
      required: block === "when" ? ["when", "show"] : [block],
      additionalProperties: false,
    };
  });
  return { ViewBlock: { description: `A block from the closed set every view is written in: ${Object.keys(BLOCK_KEYS).join(", ")}.`, anyOf: shapes } };
}

/** One of the app's views (`views.items`): what draws it, and per lens the options it takes and the shape its bindings are. */
function viewItemSchema(): Json {
  const roles: Json = { type: "array", items: { type: "string" }, description: "The roles it is drawn for, \"visitor\" among them; everybody where unsaid." };
  return {
    type: "object",
    required: ["id", "draws"],
    properties: {
      id: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", maxLength: 60, description: "Its address word: lower-case letters, digits and dashes. A picture is at /places/<id>; it stays when the view is retitled." },
      title: { type: "string", minLength: 1, maxLength: 80, description: "What a person calls it: on the bar, its page and the home. A picture needs one; a kind's list is called by the kind's plural where unsaid." },
      of: { description: "The kind it is a view of, or the kinds a picture over several stands on.", anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] },
      draws: { type: "string", description: `What draws it: list (a kind's list), ${SHIPPED_LENS_NAMES.join(", ")}, or view:<a host's view>.`, anyOf: [{ enum: ["list", ...SHIPPED_LENS_NAMES] }, { pattern: "^view:" }] },
      options: { type: "object", description: "What it is told: a list's filters, sort and group; a lens's own options." },
      bindings: { type: "object", description: "What a lens binds its roles to." },
      arrangedBy: { description: "What the picture opens arranged by, in the arrangement grammar." },
      hidden: { type: "boolean", description: "Kept off the bar's places and the home: reached by its address, a link or navigate." },
      export: { type: "boolean", description: "False where it offers nobody \"Export CSV\"." },
      create: { type: "boolean", description: "False where its page leaves off the forms that begin its kind." },
      roles,
      opens: { type: "string", description: "A kind's list: the view it opens as, by id." },
      aliases: { type: "array", items: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" }, description: "Other address words it answers to, so an older address still lands on it." },
      binds: { enum: ["fields", "entities"], description: "A lens the app wrote: whether it binds kinds' fields or whole kinds." },
      requiredRoles: { type: "array", items: { type: "string" }, description: "A lens the app wrote: the roles it must be bound." },
      provenBy: { type: "string", description: "A lens the app wrote: the test that proves it." },
    },
    additionalProperties: false,
    allOf: [
      {
        if: { properties: { draws: { const: "list" } }, required: ["draws"] },
        then: { required: ["of"], properties: { options: { type: "object", properties: { filters: { type: "array", items: { type: "string" } }, sort: {}, group: {} }, additionalProperties: false } } },
      },
      ...SHIPPED_LENS_NAMES.map((name) => {
        const lens = SHIPPED_LENSES[name];
        const options: Json = {
          description: lens.options.length > 0 ? `What the ${name} lens takes besides its roles: ${lens.options.join(", ")}.` : `The ${name} lens takes no options.`,
          type: "object",
          properties: Object.fromEntries((lens.options as readonly string[]).map((option) => [option, option === "blocks" ? blocks("The blocks the lens draws, about no one record.") : {}])),
          additionalProperties: false,
        };
        return { if: { properties: { draws: { const: name } }, required: ["draws"] }, then: { required: ["title"], properties: { options } } };
      }),
    ],
  };
}

/** A lens with no place: a name from `SHIPPED_LENSES`, and per lens the options it takes and the shape its bindings are. */
function lensSchema(): Json {
  const fieldBindings: Json = {
    description: 'Per kind, each role bound to a field — "start": "due" — or to a field and the values that make it true — { "field": "status", "is": ["done"] }.',
    type: "object",
    additionalProperties: {
      type: "object",
      additionalProperties: { anyOf: [{ type: "string" }, { type: "object", properties: { field: { type: "string" }, is: { type: "array" } }, required: ["field", "is"], additionalProperties: false }] },
    },
  };
  return {
    type: "object",
    required: ["name"],
    properties: {
      name: { description: `Which lens: ${SHIPPED_LENS_NAMES.join(", ")}.`, enum: [...SHIPPED_LENS_NAMES] },
      options: { type: "object" },
      bindings: { type: "object" },
      binds: { enum: ["fields", "entities"] },
      requiredRoles: { type: "array", items: { type: "string" } },
      provenBy: { type: "string" },
      arrangedBy: { description: "What the picture opens arranged by, in the arrangement grammar." },
    },
    additionalProperties: false,
    allOf: SHIPPED_LENS_NAMES.map((name) => {
      const lens = SHIPPED_LENSES[name];
      const options: Json = {
        description: lens.options.length > 0 ? `What the ${name} lens takes besides its roles: ${lens.options.join(", ")}.` : `The ${name} lens takes no options.`,
        type: "object",
        properties: Object.fromEntries((lens.options as readonly string[]).map((option) => [option, option === "blocks" ? blocks("The blocks the lens draws, about no one record.") : {}])),
        additionalProperties: false,
      };
      const roles = lens.requiredRoles.length > 0 ? ` It binds ${lens.requiredRoles.join(", ")}.` : "";
      return {
        if: { properties: { name: { const: name } }, required: ["name"] },
        then: { properties: { options, ...(lens.binds === "fields" ? { bindings: { ...fieldBindings, description: `${String(fieldBindings["description"])}${roles}` } } : {}) } },
      };
    }),
  };
}
