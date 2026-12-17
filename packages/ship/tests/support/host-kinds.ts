import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import type { GraviewDocument } from "@graview/core/document";
import "@graview/core/field-sight";
import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration, type HostActed, type HostManifest, type HostRecord, type KindHost } from "@graview/core/host";

/*
 * AN APP THAT KEEPS ITS APPS IN ITS HOST, and a host that answers each seat
 * its own (Graview HQ feature:f-host-backed-kinds): what the handler's tests
 * of reading and acting on a host's records share.
 */

export const manifest: HostManifest = { collections: { apps: { fields: { name: "string", secret: "string" }, acts: ["app.leave", "app.rename"] } } };

export const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  roles: ["member", "guest"],
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true }, secret: { type: "string" } } },
    pin: { fields: { note: { type: "string" } } },
  },
  acts: {
    "add-pin": { creates: "pin", writes: ["note"] },
    "leave-app": { title: "Leave", on: "app", host: "app.leave", by: ["person"] },
    "rename-app": { title: "Rename", on: "app", host: "app.rename", by: ["person", "agent"], args: { name: { type: "string" } } },
  },
  policy: {
    grants: [{ roles: ["member", "guest"], mutations: "*" }],
    sees: [
      { roles: ["member"], kinds: ["app", "pin"] },
      { roles: ["guest"], kinds: ["app", "pin"], hide: ["secret"] },
    ],
  },
} as unknown as GraviewDocument;

export const APP_ID = "app_yours";

export function compiledYours(): GraviewApp<AnySchema> {
  const compiled = compileDocument(yours, { system: systemDeclaration({ manifest, hashes: [declarationHash(yours)], app: APP_ID }), app: APP_ID });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

export const storeOf = (app: GraviewApp<AnySchema>): Store<AnySchema> => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });

export const ada: Principal = { kind: "human", id: "ada", name: "Ada", roles: ["member"] };
export const bo: Principal = { kind: "human", id: "bo", name: "Bo", roles: ["guest"] };
export const SEATS: Record<string, Principal> = { ada, bo };

export const record = (id: string, fields: Record<string, unknown>, version = "1"): HostRecord => ({ id, fields, version });

/** A host that keeps each seat's own apps, and says every call it was asked. */
export class FakeHost implements KindHost {
  readonly asked: { readonly call: string; readonly seat: string | undefined }[] = [];
  readonly apps = new Map<string, HostRecord[]>();
  answer: () => HostActed = () => ({ ok: true });
  slow = false;
  deadlineMs = 50;
  rereadEveryMs?: number;
  manifest(): HostManifest {
    return manifest;
  }
  private async wait(): Promise<void> {
    if (this.slow) await new Promise((settle) => setTimeout(settle, 200));
  }
  async read(seat: Principal, _kind: string, ids: readonly string[]): Promise<readonly (HostRecord | null)[]> {
    this.asked.push({ call: "read", seat: seat.id });
    await this.wait();
    return ids.map((id) => (this.apps.get(seat.id ?? "") ?? []).find((one) => one.id === id) ?? null);
  }
  async find(seat: Principal): Promise<{ records: readonly HostRecord[] }> {
    this.asked.push({ call: "find", seat: seat.id });
    await this.wait();
    return { records: this.apps.get(seat.id ?? "") ?? [] };
  }
  async act(seat: Principal, _kind: string, act: string): Promise<HostActed> {
    this.asked.push({ call: `act:${act}`, seat: seat.id });
    await this.wait();
    return this.answer();
  }
}
