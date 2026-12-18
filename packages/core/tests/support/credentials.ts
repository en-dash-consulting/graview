/*
 * A CONTROL PLANE WHOSE CHATS COME IN ON A GRANT (Graview HQ
 * feature:f-principal-names-its-grant): the agent grant is what a request
 * is let in by, a chat sees its own grant while it is live, the apps that
 * grant names, and — holding chat-all — every app while the grant is seen.
 */
export const CREDENTIALS = {
  format: "graview-document",
  formatVersion: 2,
  name: "Control plane",
  roles: ["person", "chat", "chat-all"],
  kinds: {
    account: { people: true, fields: { title: { type: "string", required: true } } },
    app: { fields: { title: { type: "string", required: true } } },
    "agent-grant": {
      credential: true,
      fields: { title: { type: "string", required: true }, revokedAt: { type: "datetime" }, endsAt: { type: "datetime" } },
      edges: { namedApps: { to: ["app"], cardinality: "many" }, grantAccount: { to: ["account"], cardinality: "one" } },
    },
    note: { fields: { title: { type: "string", required: true } }, edges: { opens: { to: ["app"], cardinality: "many" } } },
  },
  policy: {
    grants: [{ roles: ["person"], mutations: "*" }],
    sees: [
      { name: "chat-sees-its-live-grant", roles: ["chat"], kinds: ["agent-grant"], credential: true, where: [{ field: "revokedAt", empty: true }, { field: "endsAt", after: "now", ifEmpty: true }] },
      { name: "named-apps", roles: ["chat"], kinds: ["app"], reachedFrom: { kind: "agent-grant", relation: "namedApps", seenBy: ["chat-sees-its-live-grant"], credential: true } },
      { name: "all-apps", roles: ["chat-all"], kinds: ["app"], whileCredential: { kind: "agent-grant", seenBy: ["chat-sees-its-live-grant"] } },
    ],
  },
};
