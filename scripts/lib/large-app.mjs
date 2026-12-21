/**
 * A LARGE APP, MADE UP AND THE SAME EVERY TIME (Graview HQ
 * feature:f-large-app-suite, the first priming step for 0.4's larger apps,
 * docs/larger-apps.md section 7, item 1).
 *
 * One declaration, as a document, with every shape of sight a 0.4 read has
 * to lead with (D3): a role that sees a kind whole, `own`, `via` a
 * relation, `where` a field, a union of two of these, `follows`,
 * `reachedFrom`, and a sight that hides one field. Seven kinds, with links
 * one-to-many and many-to-many, a state field with a lifecycle, dates,
 * long text, computed fields, a rule, and records published and not.
 *
 * Its records and its log are made from a seed, so two runs of one size are
 * the same app op for op: `largeAppOps` yields the log that makes it (one
 * op a record, then edits until the log is as long as asked), and
 * `largeAppSnapshot` folds nothing, it says the graph those ops leave.
 * Nothing here imports a package: a test reaches the framework's source,
 * the nightly script its build, and each compiles the document itself.
 *
 * NAMES ARE NEVER IDS. A record's id is its kind's letter and a number
 * (`t_1f3`); its name is words (`Amber ledger 507`). A suite whose names
 * equaled its ids once measured a writer's scan by id as a scan by name.
 *
 * Not shipped: no package's `files` reaches `scripts/`.
 */

/** The sizes the suite is run at: 20,000 is today's cap on Graview Cloud. */
export const SIZES = Object.freeze({ "1k": 1_000, "20k": 20_000, "100k": 100_000, "1m": 1_000_000 });

/** The seed every run uses unless it says another. */
export const SEED = 0x6a7e;

/** The day every op is stamped from, and the year the dates fall in. */
const EPOCH_MS = Date.UTC(2026, 0, 1);
/** Fifteen seconds between ops: a million ops end in June 2026, before the suite's clock (2026-12-01), and every one is older than a checkpoint's 90 days. */
const STEP_MS = 15_000;

const REGIONS = ["north", "south", "east", "west"];
const PROJECT_STATES = ["planned", "active", "done"];
const TASK_STATES = ["todo", "doing", "done"];
const FIRST = ["Ada", "Bram", "Cleo", "Dov", "Esme", "Finn", "Gita", "Hugo", "Iris", "Jude", "Kai", "Lena", "Milo", "Nora", "Otto", "Pia", "Quin", "Rhea", "Saul", "Tova", "Uma", "Vic", "Wren", "Yara", "Zeno"];
const LAST = ["Abbot", "Birch", "Cove", "Dale", "Ennis", "Frost", "Gale", "Hale", "Ives", "Jory", "Keel", "Lark", "Moss", "Nash", "Oake", "Pike", "Reed", "Sloan", "Thorn", "Vale", "Wilde"];
const ADJECTIVES = ["amber", "brisk", "cedar", "dusky", "early", "fallow", "gilded", "hollow", "inky", "jade", "keen", "lunar", "mossy", "north", "opal", "pale", "quiet", "russet", "slate", "tidal", "umber", "violet", "windy", "young"];
const NOUNS = ["ledger", "harbor", "orchard", "beacon", "bridge", "canal", "depot", "engine", "foundry", "garden", "hangar", "island", "jetty", "kiln", "lantern", "mill", "nursery", "outpost", "pier", "quarry", "rampart", "signal", "tower", "valley"];
const VERBS = ["check", "draft", "file", "mend", "order", "paint", "plan", "price", "repair", "review", "sand", "seal", "ship", "sort", "test", "trim", "wire"];
const WORDS = ["the", "crate", "north", "door", "before", "frost", "spare", "bolts", "ledger", "glass", "rope", "after", "lunch", "quietly", "careful", "seal", "every", "panel", "copper", "late", "early", "again", "batch", "keys"];

/** mulberry32: a small generator whose stream a seed fixes. */
export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
const below = (random, n) => Math.floor(random() * n);
const idOf = (letter, n) => `${letter}_${n.toString(36)}`;
const dayOf = (random) => new Date(EPOCH_MS + below(random, 365) * 86_400_000).toISOString().slice(0, 10);
const sentence = (random, words) => Array.from({ length: words }, () => pick(random, WORDS)).join(" ");

/** The declaration, as a document: the same every call. */
export function largeAppDocument() {
  return {
    format: "graview-document",
    formatVersion: 2,
    name: "Large app",
    description: "A made-up app the large-app suite measures: teams run projects, projects hold tasks, people are assigned and comment, and passes let a guest into one project.",
    kinds: {
      team: {
        noun: "team",
        plural: "teams",
        description: "A group that runs projects.",
        label: "{name}",
        fields: { name: { type: "string", required: true }, region: { type: "enum", options: REGIONS, default: "north", required: true } },
      },
      tag: {
        noun: "tag",
        plural: "tags",
        description: "A word a task is filed under.",
        label: "{name}",
        fields: { name: { type: "string", required: true } },
      },
      member: {
        noun: "member",
        plural: "members",
        description: "A person on the app: their record's id is their seat's.",
        people: true,
        label: "{name}",
        fields: { name: { type: "string", required: true }, email: { type: "string" }, bio: { type: "text" } },
      },
      project: {
        noun: "project",
        plural: "projects",
        description: "Work a team runs, published or not.",
        label: "{title}",
        fields: {
          title: { type: "string", required: true },
          status: { type: "enum", options: PROJECT_STATES, default: "planned", required: true },
          due: { type: "date" },
          notes: { type: "text" },
          published: { type: "boolean", default: false },
        },
        lifecycle: { field: "status", retired: ["done"] },
        edges: {
          team: { to: ["team"], cardinality: "one", description: "who runs it", inverse: "projects" },
          lead: { to: ["member"], cardinality: "one", description: "who leads it", inverse: "projects led" },
        },
        computed: { openTasks: { expr: "count(in('partOf') where status != 'done')", label: "Open tasks" } },
      },
      task: {
        noun: "task",
        plural: "tasks",
        description: "One piece of a project.",
        label: "{title}",
        fields: {
          title: { type: "string", required: true },
          status: { type: "enum", options: TASK_STATES, default: "todo", required: true },
          due: { type: "date" },
          notes: { type: "text" },
          estimate: { type: "number" },
        },
        lifecycle: { field: "status", retired: ["done"] },
        edges: {
          partOf: { to: ["project"], cardinality: "one", description: "the project it is in", inverse: "tasks" },
          assignees: { to: ["member"], cardinality: "many", description: "who does it", inverse: "tasks assigned" },
          tags: { to: ["tag"], cardinality: "many", description: "what it is filed under", inverse: "tasks" },
        },
        computed: { people: { expr: "count(out('assignees'))", label: "People" } },
      },
      comment: {
        noun: "comment",
        plural: "comments",
        description: "Something said about a task.",
        label: "{body}",
        fields: { body: { type: "text", required: true } },
        edges: { about: { to: ["task"], cardinality: "one", description: "the task it is about", inverse: "comments" } },
      },
      pass: {
        noun: "pass",
        plural: "passes",
        description: "Lets its holder into one project.",
        label: "{code}",
        fields: { code: { type: "string", required: true } },
        edges: {
          opens: { to: ["project"], cardinality: "one", description: "the project it opens", inverse: "passes" },
          holder: { to: ["member"], cardinality: "one", description: "who holds it", inverse: "passes held" },
        },
      },
    },
    acts: {
      "add-task": { title: "Add a task", creates: "task" },
      "set-status": { title: "Set the status", on: "task", writes: ["status"] },
      "rename-task": { title: "Rename", on: "task", writes: ["title"] },
      assign: { title: "Assign someone", on: "task", connects: "assignees" },
    },
    rules: {
      "active-project-has-lead": {
        title: "An active project has a lead",
        over: "project",
        when: "status == 'active'",
        require: "present(lead)",
        says: "{title} is active and nobody leads it",
      },
    },
    roles: ["admin", "staff", "guest", "reader"],
    policy: {
      grants: [
        { roles: ["admin"], mutations: "*" },
        { roles: ["staff"], mutations: ["add-task", "set-status", "rename-task", "assign"] },
      ],
      sees: [
        // The role sees the kind whole.
        { roles: ["admin"], kinds: ["team", "tag", "member", "project", "task", "comment", "pass"] },
        { roles: ["staff", "guest", "reader"], kinds: ["team"] },
        { roles: ["staff", "reader"], kinds: ["tag"] },
        // Field sight: staff see every member but not their email.
        { roles: ["staff"], kinds: ["member"], hide: ["email"] },
        // `where`: published projects only.
        { roles: ["staff", "reader"], kinds: ["project"], where: { field: "published", is: [true] } },
        // `where` on the tracer kind: a reader sees the open tasks, those to do and those under way.
        { roles: ["reader"], kinds: ["task"], where: { field: "status", is: ["todo", "doing"] } },
        // A union: the tasks a staff member made (`own`), and the tasks they are assigned (`via`).
        { roles: ["staff"], kinds: ["task"], own: true },
        { roles: ["staff"], kinds: ["task"], via: "assignees" },
        // `follows`: a comment is seen where its task is.
        { roles: ["staff"], kinds: ["comment"], follows: "about" },
        // A guest sees the passes they hold, and the projects those open (`reachedFrom`).
        { roles: ["guest"], kinds: ["pass"], via: "holder" },
        { roles: ["guest"], kinds: ["project"], reachedFrom: { kind: "pass", relation: "opens" } },
      ],
    },
  };
}

/** How many records of each kind an app of `records` holds, in the order they are made. */
export function census(records) {
  const teams = Math.max(4, Math.round(records * 0.001));
  const tags = Math.min(40, Math.max(4, Math.round(records * 0.01)));
  const members = Math.max(12, Math.round(records * 0.02));
  const projects = Math.max(8, Math.round(records * 0.05));
  const passes = Math.max(4, Math.round(records * 0.005));
  const comments = Math.round(records * 0.25);
  const tasks = Math.max(1, records - teams - tags - members - projects - passes - comments);
  return { team: teams, tag: tags, member: members, project: projects, task: tasks, comment: comments, pass: passes };
}

/**
 * THE SEATS THE SUITE ASKS AS, one for each sight variant, by name. The
 * staff seats and the guest are members (`member` is the people kind), so
 * `own`, `via` and `reachedFrom` read their own records.
 */
export function largeAppSeats() {
  const member = (n) => idOf("m", n);
  return {
    admin: { kind: "human", id: "seat-admin", name: "Admin seat", roles: ["admin"] },
    staffA: { kind: "human", id: member(0), name: "Staff seat A", roles: ["staff"] },
    staffB: { kind: "human", id: member(1), name: "Staff seat B", roles: ["staff"] },
    agentA: { kind: "agent", id: "agent:staff-a", name: "Staff A's agent", roles: ["staff"], onBehalfOf: { kind: "human", id: member(0), roles: ["staff"] } },
    guest: { kind: "human", id: member(2), name: "Guest seat", roles: ["guest"] },
    reader: { kind: "human", id: "seat-reader", name: "Reader seat", roles: ["reader"] },
  };
}

/** Which sight variant each seat's view leads with, for a report. */
export const SEAT_VARIANTS = Object.freeze({
  admin: "the role sees the kind",
  staffA: "own and via (a union), where, field sight, follows",
  staffB: "own and via (a union), where, field sight, follows",
  agentA: "an agent bound by the seat it acts for",
  guest: "via, reachedFrom",
  reader: "where",
});

/** How many authors the made records are spread over: the first members, so the staff seats made some. */
const AUTHORS = 8;

/**
 * THE LOG THAT MAKES THE APP, op by op: one op a record, in kind order, then
 * edits — a task's status set, a task renamed, a comment added, a project
 * published or not — until `ops` ops are written. Each op is stamped
 * fifteen seconds after the one before, from 2026-01-01, by a member or the admin.
 * Deterministic from `seed`.
 */
export function* largeAppOps({ records, ops = records, seed = SEED } = {}) {
  const random = randomFrom(seed);
  const counts = census(records);
  const memberAuthor = (n) => ({ kind: "human", id: idOf("m", n), name: memberName(n) });
  const admin = { kind: "human", id: "seat-admin", name: "Admin seat" };
  let seq = 0;
  const stamp = () => new Date(EPOCH_MS + seq * STEP_MS).toISOString();
  const op = (author, intent, primitives, writes, reads = []) => {
    const made = { id: `op${seq + 1}`, seq, batch: `batch:large:${seq + 1}`, author, intent, mutation: null, primitives, reads, writes, at: stamp() };
    seq += 1;
    return made;
  };
  const addNode = (node) => ({ op: "add-node", node });
  const addEdge = (kind, from, to) => ({ op: "add-edge", edge: { kind, from, to } });

  for (let n = 0; n < counts.team; n++) {
    const node = { id: idOf("e", n), kind: "team", name: `${cap(pick(random, ADJECTIVES))} ${pick(random, NOUNS)} team ${n}`, region: pick(random, REGIONS) };
    yield op(admin, `Add ${node.name}`, [addNode(node)], [node.id]);
  }
  for (let n = 0; n < counts.tag; n++) {
    const node = { id: idOf("g", n), kind: "tag", name: `${pick(random, ADJECTIVES)}-${pick(random, NOUNS)}-${n}` };
    yield op(admin, `Add ${node.name}`, [addNode(node)], [node.id]);
  }
  for (let n = 0; n < counts.member; n++) {
    const name = memberName(n);
    const node = { id: idOf("m", n), kind: "member", name, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.test`, bio: sentence(random, 8) };
    yield op(admin, `Add ${name}`, [addNode(node)], [node.id]);
  }
  // What the edits read back as `before`: kept as they are made, a title and a state a task, whether a project is published.
  const madeTitles = new Array(counts.task);
  const madeStatus = new Uint8Array(counts.task);
  const madePublished = new Uint8Array(counts.project);
  for (let n = 0; n < counts.project; n++) {
    const status = PROJECT_STATES[below(random, 3)];
    const node = { id: idOf("p", n), kind: "project", title: `${cap(pick(random, ADJECTIVES))} ${pick(random, NOUNS)} ${n}`, status, due: dayOf(random), notes: sentence(random, 12), published: random() < 0.4 };
    madePublished[n] = node.published ? 1 : 0;
    const team = idOf("e", below(random, counts.team));
    // One active project in five has no lead: the rule has something to say.
    const lead = status === "active" && random() < 0.2 ? undefined : idOf("m", below(random, counts.member));
    const primitives = [addNode(node), addEdge("team", node.id, team), ...(lead ? [addEdge("lead", node.id, lead)] : [])];
    yield op(memberAuthor(n % AUTHORS), `Add ${node.title}`, primitives, [node.id, team, ...(lead ? [lead] : [])]);
  }
  for (let n = 0; n < counts.task; n++) {
    const node = { id: idOf("t", n), kind: "task", title: `${cap(pick(random, VERBS))} the ${pick(random, ADJECTIVES)} ${pick(random, NOUNS)} ${n}`, status: TASK_STATES[below(random, 3)], due: dayOf(random), notes: sentence(random, 10), estimate: 1 + below(random, 13) };
    madeTitles[n] = node.title;
    madeStatus[n] = TASK_STATES.indexOf(node.status);
    const project = idOf("p", below(random, counts.project));
    const assignees = [...new Set(Array.from({ length: 1 + below(random, 3) }, () => idOf("m", below(random, counts.member))))];
    // The staff seats are assigned some tasks they did not make, at every size.
    if (n % 97 === 3) assignees.push(idOf("m", n % 2));
    const tags = [...new Set(Array.from({ length: below(random, 3) }, () => idOf("g", below(random, counts.tag))))];
    const people = [...new Set(assignees)];
    const primitives = [addNode(node), addEdge("partOf", node.id, project), ...people.map((to) => addEdge("assignees", node.id, to)), ...tags.map((to) => addEdge("tags", node.id, to))];
    yield op(memberAuthor(n % AUTHORS), `Add ${node.title}`, primitives, [node.id, project, ...people, ...tags]);
  }
  for (let n = 0; n < counts.comment; n++) {
    const node = { id: idOf("c", n), kind: "comment", body: sentence(random, 9) };
    const about = idOf("t", below(random, counts.task));
    yield op(memberAuthor(below(random, AUTHORS)), "Add a comment", [addNode(node), addEdge("about", node.id, about)], [node.id, about]);
  }
  for (let n = 0; n < counts.pass; n++) {
    const node = { id: idOf("s", n), kind: "pass", code: `${pick(random, NOUNS).toUpperCase()}-${1000 + n}` };
    const opens = idOf("p", below(random, counts.project));
    // The guest (member 2) holds the first three.
    const holder = n < 3 ? idOf("m", 2) : idOf("m", below(random, counts.member));
    yield op(admin, `Add pass ${node.code}`, [addNode(node), addEdge("opens", node.id, opens), addEdge("holder", node.id, holder)], [node.id, opens, holder]);
  }

  // EDITS until the log is as long as asked: what each touched is kept here, so `before` is what stood.
  const taskStatus = new Map();
  const taskTitle = new Map();
  const published = new Map();
  let comments = counts.comment;
  const replay = randomFrom(seed ^ 0x5eed);
  const madeTask = (id) => ({ title: madeTitles[parseInt(id.slice(2), 36)], status: TASK_STATES[madeStatus[parseInt(id.slice(2), 36)]] });
  const madeProject = (id) => ({ published: madePublished[parseInt(id.slice(2), 36)] === 1 });
  while (seq < ops) {
    const roll = replay();
    const author = memberAuthor(below(replay, AUTHORS));
    if (roll < 0.55) {
      const id = idOf("t", below(replay, counts.task));
      const before = taskStatus.get(id) ?? madeTask(id).status;
      const after = TASK_STATES[(TASK_STATES.indexOf(before) + 1) % TASK_STATES.length];
      taskStatus.set(id, after);
      yield op(author, `Set the status to ${after}`, [{ op: "patch-node", id, before: { status: before }, after: { status: after } }], [id]);
    } else if (roll < 0.75) {
      const id = idOf("t", below(replay, counts.task));
      const before = taskTitle.get(id) ?? madeTask(id).title;
      const after = `${cap(pick(replay, VERBS))} the ${pick(replay, NOUNS)} again ${seq}`;
      taskTitle.set(id, after);
      yield op(author, `Rename to ${after}`, [{ op: "patch-node", id, before: { title: before }, after: { title: after } }], [id]);
    } else if (roll < 0.9) {
      const node = { id: idOf("c", comments), kind: "comment", body: sentence(replay, 7) };
      comments += 1;
      const about = idOf("t", below(replay, counts.task));
      yield op(author, "Add a comment", [addNode(node), addEdge("about", node.id, about)], [node.id, about]);
    } else {
      const id = idOf("p", below(replay, counts.project));
      const before = published.get(id) ?? madeProject(id).published;
      published.set(id, !before);
      yield op(admin, before ? "Unpublish" : "Publish", [{ op: "patch-node", id, before: { published: before }, after: { published: !before } }], [id]);
    }
  }
}

/** The ops of an app as one array. */
export const largeAppLog = (options) => [...largeAppOps(options)];

/**
 * THE GRAPH THE LOG LEAVES, without a store: every record and link the ops
 * add, with each patch applied. What a host's kept snapshot would hold; a
 * store opened on it and the log reads the same as one folded from the log.
 */
export function largeAppSnapshot(options) {
  const nodes = new Map();
  const edges = [];
  for (const one of largeAppOps(options)) {
    for (const primitive of one.primitives) {
      if (primitive.op === "add-node") nodes.set(primitive.node.id, { ...primitive.node });
      else if (primitive.op === "add-edge") edges.push(primitive.edge);
      else if (primitive.op === "patch-node") Object.assign(nodes.get(primitive.id), primitive.after);
    }
  }
  return { nodes: [...nodes.values()], edges };
}

function memberName(n) {
  return `${FIRST[n % FIRST.length]} ${LAST[Math.floor(n / FIRST.length) % LAST.length]} ${Math.floor(n / (FIRST.length * LAST.length)) + 1}`;
}

function cap(word) {
  return word[0].toUpperCase() + word.slice(1);
}

/**
 * THE APP AS A HOST KEEPS IT: a checkpoint at the horizon (the graph there,
 * and who made each record behind it, as `store.checkpoint` writes), the
 * tail of `tail` ops after it, and the graph at the head. The head shares
 * every record the tail did not touch with the checkpoint's graph, so an app
 * of a million records is held once, not twice.
 */
export function largeAppKept({ records, ops = records + 1_000, tail = 1_000, seed = SEED } = {}) {
  if (tail > ops) throw new RangeError(`A tail of ${tail} ops is longer than the log of ${ops}.`);
  const horizon = ops - tail;
  const nodes = new Map();
  const edges = [];
  const creators = {};
  const tailOps = [];
  for (const one of largeAppOps({ records, ops, seed })) {
    if (one.seq >= horizon) {
      tailOps.push(one);
      continue;
    }
    for (const primitive of one.primitives) {
      if (primitive.op === "add-node") {
        nodes.set(primitive.node.id, { ...primitive.node });
        creators[primitive.node.id] = one.author.id;
      } else if (primitive.op === "add-edge") edges.push(primitive.edge);
      else if (primitive.op === "patch-node") nodes.set(primitive.id, { ...nodes.get(primitive.id), ...primitive.after });
    }
  }
  const base = { nodes: [...nodes.values()], edges: [...edges] };
  for (const one of tailOps) {
    for (const primitive of one.primitives) {
      if (primitive.op === "add-node") nodes.set(primitive.node.id, { ...primitive.node });
      else if (primitive.op === "add-edge") edges.push(primitive.edge);
      else if (primitive.op === "patch-node") nodes.set(primitive.id, { ...nodes.get(primitive.id), ...primitive.after });
    }
  }
  const checkpoint = { seq: horizon, base, horizon: true, at: new Date(EPOCH_MS + horizon * STEP_MS).toISOString(), creators };
  return { checkpoint, tail: tailOps, head: { nodes: [...nodes.values()], edges }, horizon };
}
