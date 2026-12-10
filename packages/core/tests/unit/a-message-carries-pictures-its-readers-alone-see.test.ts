import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, labelOf, rememberUpload, Store, talkOfSchema, z, type AnySchema, type FileValue, type GraviewApp, type MessageRecord, type Principal } from "../../src/index.js";
import { describeApp } from "../../src/check.js";
import { mayAttachPictures, messageGist, MOST_PICTURES } from "../../src/rooms.js";

/*
 * A MESSAGE CARRIES PICTURES ITS READERS ALONE SEE (Graview HQ
 * feature:f-chat-pictures). A comment, a room's message or a request to the
 * owners may carry pictures the host's upload answered, with words or
 * without; they are a field of the message, so whoever may read the message
 * is served them and nobody else is; removing the message takes them off
 * it (undo puts them back); a visitor attaches one only where the owner
 * allowed it; and an agent reading the app is told of them.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const policy = installation.withPolicy({ grants: [{ roles: ["member"], mutations: ["add-task"] }, { roles: ["keeper"], mutations: "*" }] });
const app = defineApp({ name: "household", schema, mutations: [addTask, ...installation.mutations] as never, policy });

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const stranger: Principal = { kind: "visitor", id: "visitor:1", name: "a visitor", roles: [], visitorAsker: "visitor:1" } as Principal;

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:ada", kind: "user", label: "Ada", email: "ada@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" },
];

const screenshot: FileValue = { href: "/graview/files/3f9a.png", name: "screenshot.png", type: "image/png", bytes: 48_213, width: 1280, height: 800 };
const porch: FileValue = { href: "/graview/files/77c1.jpg", name: "porch.jpg", type: "image/jpeg", bytes: 912_400, caption: "The porch light" };
// Both uploaded from this page, as its composer does: what a store whose host says nothing of pictures lets a seat attach.
rememberUpload(screenshot.href);
rememberUpload(porch.href);

type Options = ConstructorParameters<typeof Store<AnySchema>>[0];
function open(talk: Options["talk"] = true, from: GraviewApp<AnySchema> = app, mayAttach?: Options["mayAttach"]) {
  let clock = 0;
  return new Store<AnySchema>({
    schema: from.schema,
    mutations: from.mutations as never,
    policy: from.policy,
    talk,
    ...(mayAttach ? { mayAttach } : {}),
    now: () => `2026-12-10T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [...people, { id: "task:van", kind: "task", label: "Book the van" }], edges: [] } as never,
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });
const messages = (store: Store<AnySchema>, who?: Principal) => ((who ? store.seenBy(who).graph : store.graph).nodesOfKind("message") as unknown as MessageRecord[]);
const hrefsSeenBy = (store: Store<AnySchema>, who: Principal) => messages(store, who).flatMap((one) => (one.pictures ?? []).map((picture) => picture.href));

describe("a message carries pictures", () => {
  it("with words or without, as a record's picture field keeps them", () => {
    const store = open();
    post(store, sam, { room: "comments", about: "task:van", body: "This is what the booking page said", pictures: [screenshot] });
    post(store, sam, { room: "comments", about: "task:van", pictures: [porch, screenshot] });
    const [said, shown] = messages(store);
    expect(said!.pictures).toEqual([screenshot]);
    expect(shown!.body).toBe("");
    expect(shown!.pictures).toEqual([porch, screenshot]);
    expect(labelOf(store.schema.tryDefinition("message") as never, shown as never)).toBe("2 pictures");
    expect(messageGist(shown!)).toBe("2 pictures");
  });

  it("refuses a message with neither words nor a picture, a file that is no picture, one not on the host, and more than a message carries", () => {
    const store = open();
    expect(() => post(store, sam, { room: "everyone", body: "  " })).toThrow(/Write something/);
    expect(() => post(store, sam, { room: "everyone", pictures: [{ ...screenshot, type: "application/pdf", name: "a.pdf" }] })).toThrow();
    expect(() => post(store, sam, { room: "everyone", pictures: [{ ...screenshot, href: "data:image/png;base64,AAAA" }] })).toThrow();
    expect(() => post(store, sam, { room: "everyone", pictures: [{ ...screenshot, href: "https://elsewhere.test/a.png" }] })).toThrow();
    const many = Array.from({ length: MOST_PICTURES + 1 }, (_, at) => ({ ...screenshot, href: `/graview/files/${at}.png` }));
    expect(() => post(store, sam, { room: "everyone", pictures: many })).toThrow();
    expect(messages(store)).toEqual([]);
  });

  it("holds the same picture once", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "twice", pictures: [screenshot, screenshot] });
    expect(messages(store)[0]!.pictures).toEqual([screenshot]);
  });
});

describe("a picture is seen only by whoever may read its message", () => {
  it("in a request to the owners: whoever asked and the owners, never another member", () => {
    const store = open();
    post(store, sam, { room: "owners", body: "The map shows the wrong street", pictures: [screenshot] });
    expect(hrefsSeenBy(store, sam)).toEqual([screenshot.href]);
    expect(hrefsSeenBy(store, nora)).toEqual([screenshot.href]);
    expect(hrefsSeenBy(store, ada)).toEqual([]);
    // Nor anywhere else in what Ada is served.
    expect(JSON.stringify(store.seenBy(ada).graph.nodesOfKind("message"))).not.toContain(screenshot.href);
  });

  it("in a conversation with the AI: its asker alone until it is shared", () => {
    const store = open();
    const samsAi: Principal = { kind: "agent", id: "ai", name: "Graview", onBehalfOf: sam };
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is wrong with this page?", askPictures: [screenshot], answer: "The date is in the past." } }, { author: samsAi });
    expect(hrefsSeenBy(store, sam)).toEqual([screenshot.href]);
    expect(hrefsSeenBy(store, ada)).toEqual([]);
    expect(hrefsSeenBy(store, nora)).toEqual([]);
  });
});

describe("removing a message takes its pictures with it", () => {
  it("and undo puts them back", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Look", pictures: [porch] });
    const id = messages(store)[0]!.id;
    const removed = store.apply({ name: "remove-message", args: { id } }, { author: sam });
    expect(messages(store)[0]).toMatchObject({ removed: true, body: "" });
    expect(messages(store)[0]!.pictures).toBeUndefined();
    store.undo(removed.batch, { author: sam });
    expect(messages(store)[0]!.pictures).toEqual([porch]);
  });

  it("an edit takes a picture off, and adds none", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Two", pictures: [porch, screenshot] });
    const id = messages(store)[0]!.id;
    store.apply({ name: "edit-message", args: { id, pictures: [screenshot] } }, { author: sam });
    expect(messages(store)[0]!.pictures).toEqual([screenshot]);
    expect(() => store.apply({ name: "edit-message", args: { id, pictures: [screenshot, porch] } }, { author: sam })).toThrow(/post a new message/);
    expect(() => store.apply({ name: "edit-message", args: { id, pictures: [] } }, { author: ada })).toThrow(/Only whoever said it/);
    // The last picture off a message with words: the words stay.
    store.apply({ name: "edit-message", args: { id, pictures: [] } }, { author: sam });
    expect(messages(store)[0]).toMatchObject({ body: "Two" });
    expect(messages(store)[0]!.pictures).toBeUndefined();
  });
});

describe("a visitor attaches a picture only where the owner allowed it", () => {
  it("refused by default, taken where the host says the owner allowed it", () => {
    const kept = open({ visitors: "limited" });
    expect(mayAttachPictures(stranger, talkOfSchema(kept.schema))).toBe(false);
    expect(mayAttachPictures(sam, talkOfSchema(kept.schema))).toBe(true);
    expect(() => post(kept, stranger, { room: "owners", body: "This page is broken", pictures: [screenshot] })).toThrow(/Visitors may not add pictures/);
    post(kept, stranger, { room: "owners", body: "This page is broken" });
    const allowed = open({ visitors: "limited", visitorPictures: true });
    expect(mayAttachPictures(stranger, talkOfSchema(allowed.schema))).toBe(true);
    post(allowed, stranger, { room: "owners", body: "This page is broken", pictures: [screenshot] });
    expect(hrefsSeenBy(allowed, nora)).toEqual([screenshot.href]);
  });

  it("in an app that declares its own rooms, never", () => {
    const declared = defineApp({ name: "household", schema, mutations: [addTask, ...installation.mutations] as never, rooms: { lobby: { title: "Lobby" } } });
    const store = open(false, declared);
    expect(() => post(store, stranger, { room: "lobby", body: "hi", pictures: [screenshot] })).toThrow(/Visitors may not add pictures/);
  });
});

describe("an agent is told a message may carry pictures", () => {
  it("in the words the app is described in, and in what post-message takes", () => {
    const store = open();
    const said = describeApp({ ...app, rooms: { lobby: { title: "Lobby" } } } as never);
    expect(said).toContain("A message may carry pictures");
    const lobby = defineApp({ name: "household", schema, mutations: [addTask] as never, rooms: { lobby: { title: "Lobby" } } });
    expect(store.talk).toEqual({});
    const act = lobby.mutations!.find((one) => one.name === "post-message")!;
    expect(act.description).toMatch(/pictures/);
  });
});

describe("a host decides which stored pictures a seat may attach", () => {
  const elsewhere: FileValue = { href: "/graview/files/9e0d.png", name: "plan.png", type: "image/png", bytes: 20_100 };

  it("unsaid, a seat attaches only a picture this page uploaded this session", () => {
    const store = open();
    expect(() => post(store, sam, { room: "everyone", body: "Look", pictures: [elsewhere] })).toThrow(/can't be added here/);
    expect(() => store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is this?", askPictures: [elsewhere], answer: "A plan." } }, { author: { kind: "agent", id: "ai", name: "Graview", onBehalfOf: sam } })).toThrow(/can't be added here/);
    expect(messages(store)).toEqual([]);
    post(store, sam, { room: "everyone", body: "Look", pictures: [screenshot] });
    expect(messages(store)[0]!.pictures).toEqual([screenshot]);
  });

  it("said, the host's mayAttach decides alone, asked with the seat acting", () => {
    const asked: { href: string; seat: string | undefined }[] = [];
    // Sam stored the plan; this page uploaded nothing the host knows of.
    const store = open(true, app, (href, seat) => (asked.push({ href, seat: seat?.id }), href === elsewhere.href && seat?.id === "user:sam"));
    post(store, sam, { room: "everyone", body: "The plan", pictures: [elsewhere] });
    expect(messages(store)[0]!.pictures).toEqual([elsewhere]);
    expect(asked).toContainEqual({ href: elsewhere.href, seat: "user:sam" });
    expect(() => post(store, ada, { room: "everyone", body: "Mine too", pictures: [elsewhere] })).toThrow(/can't be added here/);
    // What this page uploaded is not the host's say.
    expect(() => post(store, sam, { room: "everyone", body: "Look", pictures: [screenshot] })).toThrow(/can't be added here/);
    expect(messages(store)).toHaveLength(1);
  });
});
