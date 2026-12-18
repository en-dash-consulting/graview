import "../../src/field-sight.js";
import { compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/index.js";
import { declarationHash, systemDeclaration, type HostActed, type HostManifest, type HostRecord, type KindHost } from "../../src/host.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/*
 * AN APP THAT KEEPS ITS APPS IN ITS HOST, and a host that answers each seat
 * its own (Graview HQ feature:f-host-backed-kinds): what the tests of
 * reading and acting on a host's records share.
 */

export const manifest: HostManifest = {
  collections: { apps: { fields: { name: "string", secret: "string", stage: "string" }, acts: ["app.leave", "app.rename", "app.start"] } },
};

export const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  roles: ["member", "guest"],
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true }, secret: { type: "string" }, stage: { type: "string" } } },
    pin: { fields: { note: { type: "string" } } },
  },
  acts: {
    "add-pin": { creates: "pin", writes: ["note"] },
    "leave-app": { title: "Leave", on: "app", host: "app.leave", by: ["person"] },
    "rename-app": { title: "Rename", on: "app", host: "app.rename", by: ["person", "agent"], args: { name: { type: "string" } }, allowedWhen: "stage != 'locked'" },
    "start-app": { title: "Start an app", creates: "app", host: "app.start", by: ["person"] },
  },
  policy: {
    grants: [{ roles: ["member"], mutations: "*" }, { roles: ["guest"], mutations: ["leave-app"] }],
    sees: [
      { roles: ["member"], kinds: ["app", "pin"] },
      { roles: ["guest"], kinds: ["app"], hide: ["secret"] },
    ],
  },
} as unknown as GraviewDocument;

export const APP_ID = "app_yours";
export const system = systemDeclaration({ manifest, hashes: [declarationHash(yours)], app: APP_ID });

export function compiledYours(): GraviewApp<AnySchema> {
  const compiled = compileDocument(yours, { system, app: APP_ID });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

export function storeOf(app: GraviewApp<AnySchema>): Store<AnySchema> {
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
}

export const ada: Principal = { kind: "human", id: "ada", roles: ["member"] };
export const bo: Principal = { kind: "human", id: "bo", roles: ["guest"] };
export const claude: Principal = { kind: "agent", id: "claude", roles: ["member"], onBehalfOf: ada };

/** A host that keeps each seat's own apps, and says every call it was asked. */
export class FakeHost implements KindHost {
  readonly asked: { readonly call: string; readonly seat: string | undefined; readonly args?: unknown }[] = [];
  /** Each seat's apps, by seat id. */
  readonly apps = new Map<string, HostRecord[]>();
  answer: (seat: Principal, act: string, id: string | null, args: Readonly<Record<string, unknown>>) => HostActed = () => ({ ok: true });
  slow = false;
  deadlineMs = 50;
  actsAnswered = manifest.collections["apps"]!.acts;
  manifest(): HostManifest {
    return { collections: { apps: { ...manifest.collections["apps"]!, acts: this.actsAnswered } } };
  }
  private of(seat: Principal): HostRecord[] {
    return this.apps.get(seat.id ?? "") ?? [];
  }
  private async wait(): Promise<void> {
    if (this.slow) await new Promise((settle) => setTimeout(settle, 200));
  }
  async read(seat: Principal, _kind: string, ids: readonly string[]): Promise<readonly (HostRecord | null)[]> {
    this.asked.push({ call: "read", seat: seat.id });
    await this.wait();
    return ids.map((id) => this.of(seat).find((record) => record.id === id) ?? null);
  }
  async find(seat: Principal): Promise<{ records: readonly HostRecord[] }> {
    this.asked.push({ call: "find", seat: seat.id });
    await this.wait();
    return { records: this.of(seat) };
  }
  async act(seat: Principal, _kind: string, act: string, id: string | null, args: Readonly<Record<string, unknown>>): Promise<HostActed> {
    this.asked.push({ call: `act:${act}`, seat: seat.id, args });
    await this.wait();
    return this.answer(seat, act, id, args);
  }
}

export const record = (id: string, fields: Record<string, unknown>, version = "1"): HostRecord => ({ id, fields, version });
