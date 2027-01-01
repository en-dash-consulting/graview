import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import {
  logSeenBy,
  Store,
  type AnySchema,
  type GraviewApp,
  type Operation,
  type Policy,
  type Primitive,
  type Principal,
} from "../../src/index.js";

/**
 * A GROWN SEAT LOG EQUALS ONE JUDGED FRESH (builds on
 * feature:f-seat-log-grows-without-rejudging). A sighted seat's served log
 * is kept per store and grown by what is new: the ids it judged are kept
 * by kind, and a change that can move a sight without touching its record
 * (`follows`, `heldIn`) judges again only the kinds it can move. However
 * it is grown, it must be the log a store opened on the same ops judges
 * from nothing — every op in its place, every id it may not see withheld,
 * and every author named, or stood in for, the same.
 *
 * Here a store is grown as a server grows it — each seat served after
 * each change — and after every change each seat's log is compared with
 * the one a new store opened on the same snapshot and log serves it,
 * through both ways a host reads it: `logSeenBy`, and the seat's view's
 * log (`seenBy(seat).log.all()`, which names authors). The two stores
 * share one `authorsApartKey`, so a stand-in for an author is the same
 * name in both.
 */
const APP = {
  format: "graview-document",
  formatVersion: 2,
  name: "Grown logs",
  kinds: {
    person: {
      people: true,
      fields: { name: { type: "string", required: true } },
    },
    team: { fields: { name: { type: "string", required: true } } },
    membership: {
      membership: { of: "ofTeam", person: "holder", role: "role" },
      fields: {
        role: { type: "enum", options: ["editor", "viewer"], required: true },
      },
      edges: {
        ofTeam: { to: ["team"], cardinality: "one" },
        holder: { to: ["person"], cardinality: "one" },
      },
    },
    doc: {
      fields: { title: { type: "string", required: true } },
      edges: { inTeam: { to: ["team"], cardinality: "one" } },
    },
    topic: {
      fields: {
        title: { type: "string", required: true },
        status: { type: "enum", options: ["open", "hidden"], required: true },
      },
    },
    comment: {
      fields: { text: { type: "string", required: true } },
      edges: { about: { to: ["topic"], cardinality: "one" } },
    },
    // The calendar's kind: an event its owner marks private comes in as Busy (`privateEvents: "busy"`).
    event: {
      fields: {
        title: { type: "string", required: true },
        notes: { type: "string" },
        private: { type: "boolean" },
      },
    },
  },
  roles: ["member", "viewer", "follower"],
  policy: {
    grants: [{ roles: ["member"], mutations: "*" }],
    sees: [
      { roles: ["member", "viewer", "follower"], kinds: ["person"] },
      { roles: ["member"], kinds: ["team", "membership", "topic", "event"] },
      {
        roles: ["viewer", "follower"],
        kinds: ["topic"],
        unless: { field: "status", is: ["hidden"] },
      },
      { roles: ["viewer", "follower"], kinds: ["event"], hide: ["notes"] },
      { roles: ["viewer"], kinds: ["comment"] },
      // Moves without a touch: a comment is seen while the topic it is about is.
      { roles: ["member", "follower"], kinds: ["comment"], follows: "about" },
      // Moves without a touch: a doc is seen while the seat holds a role in its team.
      {
        roles: ["member", "follower"],
        kinds: ["doc"],
        heldIn: { through: "inTeam" },
      },
      {
        roles: ["viewer"],
        kinds: ["doc"],
        heldIn: { through: "inTeam", as: ["editor"] },
      },
      {
        roles: ["viewer", "follower"],
        kinds: ["membership", "team"],
        hide: ["role"],
      },
    ],
  },
};

const app: GraviewApp = (() => {
  const compiled = compileDocument(APP);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app;
})();

const HOST: Principal = { kind: "system", id: "calendar" };
const PEOPLE = [
  "person:pat",
  "person:val",
  "person:lin",
  "person:fay",
] as const;
const AUTHORS: readonly Principal[] = [
  HOST,
  ...PEOPLE.map(
    (id) => ({ kind: "human", id, roles: ["member"] }) as Principal,
  ),
];

/** The seats compared, each with the roles it holds until a step takes them away. */
const SEATS: Readonly<Record<string, Principal>> = {
  "a member": { kind: "human", id: "person:pat", roles: ["member"] },
  "a viewer": { kind: "human", id: "person:val", roles: ["viewer"] },
  "a link visitor": {
    kind: "human",
    id: "person:lin",
    roles: ["viewer"],
    linkVisitor: true,
  },
  "a link visitor who sees the past": {
    kind: "human",
    id: "person:lin",
    roles: ["viewer"],
    linkVisitor: true,
    seesPast: true,
  },
  "a seat under a sight that moves without a touch": {
    kind: "human",
    id: "person:fay",
    roles: ["follower"],
  },
};

const KEY = "grown-and-fresh";
const opened = (
  policy: Policy = app.policy!,
  from?: Store<AnySchema>,
): Store<AnySchema> =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    policy,
    authorsApartKey: KEY,
    snapshot: from ? from.snapshot() : { nodes: [], edges: [] },
    ...(from ? { log: [...from.log.all()] as Operation[] } : {}),
    validate: false,
  });

/** What a host reads of a seat's log: the log, and the log its view names authors in. */
const served = (store: Store<AnySchema>, seat: Principal) => ({
  log: logSeenBy(store, seat),
  named: store.seenBy(seat).log.all(),
});

// ---- changes, as primitives a host or a person lands --------------------------------------------

type Node = { readonly id: string; readonly kind: string } & Record<
  string,
  unknown
>;
const nodeOf = (store: Store<AnySchema>, id: string): Node | undefined =>
  store.graph.getNode(id) as Node | undefined;
const edgesAt = (store: Store<AnySchema>, id: string) =>
  store.graph.allEdges().filter((edge) => edge.from === id || edge.to === id);

function land(
  store: Store<AnySchema>,
  primitives: readonly Primitive[],
  author: Principal = HOST,
  extra: Record<string, unknown> = {},
): void {
  if (primitives.length > 0)
    store.applyPrimitives(primitives, { author, ...extra } as never);
}
const add = (
  node: Node,
  links: readonly (readonly [string, string])[] = [],
): Primitive[] => [
  { op: "add-node", node: node as never },
  ...links.map(
    ([kind, to]) =>
      ({ op: "add-edge", edge: { from: node.id, kind, to } }) as Primitive,
  ),
];
function remove(store: Store<AnySchema>, id: string): Primitive[] {
  const node = nodeOf(store, id);
  if (!node) return [];
  return [
    ...edgesAt(store, id).map(
      (edge) => ({ op: "remove-edge", edge }) as Primitive,
    ),
    { op: "remove-node", node: node as never },
  ];
}
function patch(
  store: Store<AnySchema>,
  id: string,
  after: Record<string, unknown>,
): Primitive[] {
  const node = nodeOf(store, id);
  if (!node) return [];
  const before = Object.fromEntries(
    Object.keys(after).map((key) => [key, node[key]]),
  );
  return [{ op: "patch-node", id, before, after }];
}
function relink(
  store: Store<AnySchema>,
  from: string,
  kind: string,
  to: string,
): Primitive[] {
  const old = store.graph
    .allEdges()
    .filter((edge) => edge.from === from && edge.kind === kind);
  return [
    ...old.map((edge) => ({ op: "remove-edge", edge }) as Primitive),
    { op: "add-edge", edge: { from, kind, to } },
  ];
}
const member = (
  id: string,
  person: string,
  team: string,
  role: "editor" | "viewer",
) =>
  add({ id, kind: "membership", role }, [
    ["ofTeam", team],
    ["holder", person],
  ]);

/** The app every run starts from, made by ops so the log has a past: people, two teams, who holds which role in each, docs, topics, comments, events. */
function seeded(store: Store<AnySchema>): void {
  land(store, [
    ...PEOPLE.flatMap((id) =>
      add({
        id,
        kind: "person",
        name: id.slice(7, 8).toUpperCase() + id.slice(8),
      }),
    ),
    ...add({ id: "team:a", kind: "team", name: "A" }),
    ...add({ id: "team:b", kind: "team", name: "B" }),
  ]);
  land(store, [
    ...member("m:pat-a", "person:pat", "team:a", "editor"),
    ...member("m:fay-a", "person:fay", "team:a", "viewer"),
    ...member("m:val-b", "person:val", "team:b", "editor"),
    ...member("m:lin-b", "person:lin", "team:b", "viewer"),
  ]);
  land(
    store,
    [
      ...add({ id: "doc:a1", kind: "doc", title: "Plan for A" }, [
        ["inTeam", "team:a"],
      ]),
      ...add({ id: "doc:b1", kind: "doc", title: "Plan for B" }, [
        ["inTeam", "team:b"],
      ]),
    ],
    AUTHORS[1],
  );
  land(
    store,
    [
      ...add({
        id: "topic:t1",
        kind: "topic",
        title: "Launch",
        status: "open",
      }),
      ...add({
        id: "topic:t2",
        kind: "topic",
        title: "Hiring",
        status: "open",
      }),
    ],
    AUTHORS[2],
  );
  land(
    store,
    [
      ...add({ id: "comment:c1", kind: "comment", text: "On launch" }, [
        ["about", "topic:t1"],
      ]),
      ...add({ id: "comment:c2", kind: "comment", text: "On hiring" }, [
        ["about", "topic:t2"],
      ]),
    ],
    AUTHORS[4],
  );
  land(
    store,
    [
      ...add({
        id: "event:e1",
        kind: "event",
        title: "Dentist",
        notes: "Room 4",
        private: false,
      }),
      ...add({
        id: "event:e2",
        kind: "event",
        title: "Standup",
        private: false,
      }),
    ],
    AUTHORS[3],
  );
}

/** Compares every seat's grown log with the one a store opened on the same ops judges fresh. */
function sameAsFresh(
  grown: Store<AnySchema>,
  seats: Readonly<Record<string, Principal>>,
  step: string,
): void {
  const fresh = opened(grown.policy!, grown);
  for (const [name, seat] of Object.entries(seats)) {
    const kept = served(grown, seat);
    const judged = served(fresh, seat);
    expect(kept.log, `${name}, after ${step}: the served log`).toEqual(
      judged.log,
    );
    expect(
      kept.named,
      `${name}, after ${step}: the log its view names authors in`,
    ).toEqual(judged.named);
  }
}

describe("a grown seat log equals one judged fresh", () => {
  it("for each seat, after every step: a role taken away and given back, a record moved without a touch, an event made private, a record out of sight and back, a person removed", () => {
    const store = opened();
    seeded(store);
    // Every seat served once whole, as it is when it first reads, and kept.
    const seats = { ...SEATS } as Record<string, Principal>;
    sameAsFresh(store, seats, "the app as seeded");
    const steps: readonly (readonly [string, () => void])[] = [
      [
        "an edit by a member",
        () =>
          land(
            store,
            patch(store, "topic:t1", { title: "Launch day" }),
            AUTHORS[1],
          ),
      ],
      // A seat's own roles taken away and given back: the same seat's log, kept from before, grown again past what it missed.
      [
        "the member's role taken away",
        () => void (seats["a member"] = { ...SEATS["a member"]!, roles: [] }),
      ],
      [
        "a change while it is away",
        () =>
          land(
            store,
            patch(store, "doc:a1", { title: "Plan for A, again" }),
            AUTHORS[4],
          ),
      ],
      [
        "the member's role given back",
        () => void (seats["a member"] = SEATS["a member"]!),
      ],
      // A role held in a team taken away and given back: a doc moves out of sight and back without a touch.
      [
        "a role in a team taken away",
        () => land(store, remove(store, "m:fay-a")),
      ],
      [
        "a role in a team given back",
        () => land(store, member("m:fay-a", "person:fay", "team:a", "viewer")),
      ],
      [
        "a role in a team raised",
        () => land(store, patch(store, "m:lin-b", { role: "editor" })),
      ],
      [
        "a role in a team lowered",
        () => land(store, patch(store, "m:lin-b", { role: "viewer" })),
      ],
      // A record moved under a sight that moves without a touch: a doc to another team, a comment to another topic.
      [
        "a doc moved to the other team",
        () =>
          land(store, relink(store, "doc:a1", "inTeam", "team:b"), AUTHORS[1]),
      ],
      [
        "a comment moved to another topic",
        () =>
          land(
            store,
            relink(store, "comment:c2", "about", "topic:t1"),
            AUTHORS[4],
          ),
      ],
      // A comment's link made again where it was, and then moved.
      [
        "a comment's link made again where it was",
        () =>
          land(
            store,
            relink(store, "comment:c1", "about", "topic:t1"),
            AUTHORS[4],
          ),
      ],
      [
        "that comment moved to another topic",
        () =>
          land(
            store,
            relink(store, "comment:c1", "about", "topic:t2"),
            AUTHORS[4],
          ),
      ],
      // An event made private: it comes in as Busy from then on.
      [
        "an event made private",
        () =>
          land(
            store,
            patch(store, "event:e1", {
              title: "Busy",
              notes: undefined,
              private: true,
            }),
            HOST,
            { keptBusy: { id: "event:e1", fields: ["title", "notes"] } },
          ),
      ],
      [
        "a private event changed",
        () =>
          land(store, patch(store, "event:e1", { title: "Busy" }), HOST, {
            keptBusy: { id: "event:e1", fields: ["title", "notes"] },
          }),
      ],
      // A record's kind-relevant field changed so it falls out of sight, and its comments with it, and back.
      [
        "a topic hidden",
        () =>
          land(
            store,
            patch(store, "topic:t1", { status: "hidden" }),
            AUTHORS[1],
          ),
      ],
      [
        "a comment on the hidden topic",
        () =>
          land(
            store,
            add(
              { id: "comment:c3", kind: "comment", text: "Said while hidden" },
              [["about", "topic:t1"]],
            ),
            AUTHORS[2],
          ),
      ],
      [
        "the topic shown again",
        () =>
          land(store, patch(store, "topic:t1", { status: "open" }), AUTHORS[1]),
      ],
      // An id one kind held taken by another, whose sight then moves without a touch: it is judged again as the kind it is now.
      [
        "a team only the viewer edits",
        () =>
          land(store, [
            ...add({ id: "team:c", kind: "team", name: "C" }),
            ...member("m:val-c", "person:val", "team:c", "editor"),
          ]),
      ],
      [
        "a topic added under a reused id",
        () =>
          land(
            store,
            add({
              id: "r:1",
              kind: "topic",
              title: "Short-lived",
              status: "open",
            }),
            AUTHORS[2],
          ),
      ],
      [
        "that topic removed",
        () => land(store, remove(store, "r:1"), AUTHORS[2]),
      ],
      [
        "a doc made under the same id, the one doc in that team",
        () =>
          land(
            store,
            add({ id: "r:1", kind: "doc", title: "Reused" }, [
              ["inTeam", "team:c"],
            ]),
            AUTHORS[2],
          ),
      ],
      [
        "the viewer's role in that team lowered",
        () => land(store, patch(store, "m:val-c", { role: "viewer" })),
      ],
      [
        "and raised again",
        () => land(store, patch(store, "m:val-c", { role: "editor" })),
      ],
      // A person removed: what they did is told under a stand-in from then on.
      [
        "a person's roles in teams removed",
        () =>
          land(store, [
            ...remove(store, "m:val-b"),
            ...remove(store, "m:val-c"),
          ]),
      ],
      ["a person removed", () => land(store, remove(store, "person:val"))],
      [
        "a change after",
        () =>
          land(
            store,
            patch(store, "doc:b1", { title: "Plan for B, later" }),
            AUTHORS[3],
          ),
      ],
    ];
    for (const [step, run] of steps) {
      run();
      sameAsFresh(store, seats, step);
    }
  });

  // The two ways the grown log was found to part from one judged fresh, each alone.
  it("serves a member the removal of a record it saw, grown as judged fresh", () => {
    const store = opened();
    seeded(store);
    sameAsFresh(store, { "a member": SEATS["a member"]! }, "the app as seeded");
    land(store, remove(store, "m:fay-a"));
    sameAsFresh(
      store,
      { "a member": SEATS["a member"]! },
      "a membership it saw removed",
    );
  });

  it("serves a link visitor a comment moved twice, grown as judged fresh", () => {
    const store = opened();
    seeded(store);
    const seat = { "a link visitor": SEATS["a link visitor"]! };
    sameAsFresh(store, seat, "the app as seeded");
    land(store, relink(store, "comment:c1", "about", "topic:t1"), AUTHORS[4]);
    sameAsFresh(store, seat, "a comment's link made again where it was");
    land(store, relink(store, "comment:c1", "about", "topic:t2"), AUTHORS[4]);
    sameAsFresh(store, seat, "that comment moved to another topic");
  });

  /*
   * A RULE THAT CHANGES. A store's policy is fixed when it is opened
   * (`StoreOptions.policy`, read-only on the store): no step of a store's
   * life changes who sees what by rule, so a served log kept across one
   * cannot be. A host changes a rule by opening the store again on the
   * same ops, under the new policy — and a new store keeps nothing a
   * store before it served. Its log, grown from there, equals fresh.
   */
  it("after a rule changes, which a host does by opening the store again on the same ops", () => {
    const before = opened();
    seeded(before);
    for (const seat of Object.values(SEATS)) served(before, seat);
    land(before, patch(before, "topic:t2", { status: "hidden" }), AUTHORS[1]);
    const policy = app.policy!;
    const ruled: Policy = {
      ...policy,
      sees: policy.sees!.map((sight) =>
        sight.kinds.includes("comment") && sight.follows === undefined
          ? { ...sight, follows: "about" }
          : sight,
      ),
    };
    const after = opened(ruled, before);
    sameAsFresh(after, SEATS, "the store reopened under a rule that changed");
    land(after, patch(after, "topic:t2", { status: "open" }), AUTHORS[1]);
    sameAsFresh(after, SEATS, "a change under the new rule");
    land(after, remove(after, "m:pat-a"));
    sameAsFresh(after, SEATS, "a role in a team taken away under the new rule");
  });

  it(
    "over two hundred random changes, a seeded run, each seat compared after each one",
    { timeout: 10_000 },
    () => {
      let seed = 0x5eed_1277;
      // mulberry32: the same run every time.
      const random = (): number => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
      };
      const pick = <T>(of: readonly T[]): T =>
        of[Math.floor(random() * of.length)]!;
      const store = opened();
      seeded(store);
      const seats = { ...SEATS } as Record<string, Principal>;
      const ofKind = (kind: string) =>
        store.graph.nodesOfKind(kind).map((node) => node.id);
      let made = 0;
      // A pool of ids a record of one kind takes, is removed from, and another kind takes again.
      const reused = ["r:1", "r:2", "r:3"];
      const changes: readonly (readonly [string, () => void])[] = [
        [
          "an edit",
          () =>
            land(
              store,
              patch(store, pick([...ofKind("topic"), ...ofKind("doc")]), {
                title: `Edit ${made++}`,
              }),
              pick(AUTHORS),
            ),
        ],
        [
          "a topic hidden or shown",
          () =>
            land(
              store,
              patch(store, pick(ofKind("topic")), {
                status: pick(["open", "hidden"]),
              }),
              pick(AUTHORS),
            ),
        ],
        [
          "a comment added",
          () =>
            ofKind("topic").length > 0 &&
            land(
              store,
              add({ id: `comment:n${made++}`, kind: "comment", text: "New" }, [
                ["about", pick(ofKind("topic"))],
              ]),
              pick(AUTHORS),
            ),
        ],
        [
          "a comment moved",
          () =>
            ofKind("comment").length > 0 &&
            ofKind("topic").length > 0 &&
            land(
              store,
              relink(
                store,
                pick(ofKind("comment")),
                "about",
                pick(ofKind("topic")),
              ),
              pick(AUTHORS),
            ),
        ],
        [
          "a doc moved",
          () =>
            ofKind("doc").length > 0 &&
            land(
              store,
              relink(
                store,
                pick(ofKind("doc")),
                "inTeam",
                pick(ofKind("team")),
              ),
              pick(AUTHORS),
            ),
        ],
        [
          "a doc added",
          () =>
            land(
              store,
              add({ id: `doc:n${made++}`, kind: "doc", title: "New doc" }, [
                ["inTeam", pick(ofKind("team"))],
              ]),
              pick(AUTHORS),
            ),
        ],
        [
          "a record removed",
          () =>
            land(
              store,
              remove(
                store,
                pick([
                  ...ofKind("comment"),
                  ...ofKind("doc"),
                  ...ofKind("topic"),
                  ...ofKind("event"),
                ]),
              ),
              pick(AUTHORS),
            ),
        ],
        [
          "a role in a team taken away",
          () =>
            ofKind("membership").length > 0 &&
            land(store, remove(store, pick(ofKind("membership")))),
        ],
        [
          "a role in a team given",
          () =>
            ofKind("person").length > 0 &&
            land(
              store,
              member(
                `m:n${made++}`,
                pick(ofKind("person")),
                pick(ofKind("team")),
                pick(["editor", "viewer"]),
              ),
            ),
        ],
        [
          "a role in a team changed",
          () =>
            ofKind("membership").length > 0 &&
            land(
              store,
              patch(store, pick(ofKind("membership")), {
                role: pick(["editor", "viewer"]),
              }),
            ),
        ],
        [
          "an event made private",
          () =>
            ofKind("event").length > 0 &&
            (({ id }) =>
              land(
                store,
                patch(store, id, { title: "Busy", private: true }),
                HOST,
                { keptBusy: { id, fields: ["title", "notes"] } },
              ))({ id: pick(ofKind("event")) }),
        ],
        [
          "an event added",
          () =>
            land(
              store,
              add({
                id: `event:n${made++}`,
                kind: "event",
                title: "Lunch",
                notes: "Upstairs",
                private: false,
              }),
              pick(AUTHORS),
            ),
        ],
        [
          "a person removed or come back",
          () => {
            const id = pick(PEOPLE);
            if (nodeOf(store, id)) land(store, remove(store, id));
            else
              land(store, add({ id, kind: "person", name: `Back ${made++}` }));
          },
        ],
        [
          "an id taken by another kind",
          () => {
            const id = pick(reused);
            const held = nodeOf(store, id);
            if (held) land(store, remove(store, id), pick(AUTHORS));
            else if (random() < 0.5 && ofKind("topic").length > 0)
              land(
                store,
                add({ id, kind: "comment", text: "Reused" }, [
                  ["about", pick(ofKind("topic"))],
                ]),
                pick(AUTHORS),
              );
            else
              land(
                store,
                add({
                  id,
                  kind: "topic",
                  title: "Reused",
                  status: pick(["open", "hidden"]),
                }),
                pick(AUTHORS),
              );
          },
        ],
        [
          "a seat's roles taken away or given back",
          () => {
            const name = pick(Object.keys(SEATS));
            seats[name] =
              seats[name]!.roles!.length > 0
                ? { ...SEATS[name]!, roles: [] }
                : SEATS[name]!;
          },
        ],
      ];
      for (let round = 0; round < 200; round++) {
        const [change, run] = pick(changes);
        run();
        // Some seats read after each change, some only after several: a log grown by one op, and by many.
        const reading = Object.fromEntries(
          Object.entries(seats).filter(() => random() < 0.6),
        );
        sameAsFresh(store, reading, `change ${round}, ${change}`);
      }
    },
  );
});
