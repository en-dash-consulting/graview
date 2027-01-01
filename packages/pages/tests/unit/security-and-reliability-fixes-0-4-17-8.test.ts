import { createSchema, Store, type MessageRecord } from "@graview/core";
import { describe, expect, it } from "vitest";
import { agentWords, nameOf } from "../../src/chat-message.js";

/*
 * Security and reliability fixes (0.4.17).
 */
const store = new Store({ schema: createSchema([]), snapshot: { nodes: [], edges: [] } });
const message = (more: Partial<MessageRecord>): MessageRecord => ({ id: "message:one", kind: "message", room: "household", body: "Hello", author: "someone~0123456789abcdef01234567", at: "2026-12-31T10:00:00.000Z", ...more }) as MessageRecord;

describe("security and reliability fixes", () => {
  it("says a message's author by the name it was posted under", () => {
    expect(nameOf(message({ authorName: "Pat Member" }), store as never)).toBe("Pat Member");
  });

  it("says Someone, never the name it is served under, where no name was kept", () => {
    expect(nameOf(message({}), store as never)).toBe("Someone");
    expect(agentWords(message({ authorKind: "agent", forName: "Pat Member" }))).not.toContain("someone~");
  });
});
