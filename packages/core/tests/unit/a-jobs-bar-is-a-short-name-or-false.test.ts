import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checkApp } from "../../src/check.js";
import { documentJsonSchema } from "../../src/cli/document-schema.js";
import { createSchema, defineApp, defineNode } from "../../src/index.js";
import { jobsOffered } from "../../src/job-places.js";

/**
 * A JOB'S BAR IS A SHORT NAME OR FALSE (Graview HQ
 * feature:f-job-without-a-bar-item): `defineApp` is judged by the checker
 * as a document is by its shape (`job-bar`), the JSON schema an editor
 * reads says it, and the jobs the bar is offered carry it.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }) });
const schema = createSchema([task]);
const appWith = (bar: unknown) => defineApp({ name: "Chores", schema, mutations: [], purpose: { jobs: [{ name: "all", ask: "What is there to do?", kind: "task", bar } as never] } });

describe("a job's bar", () => {
  it("is held by the checker to a short name or false", () => {
    for (const bar of ["Chores", false, undefined]) expect(checkApp(appWith(bar)).findings.filter((f) => f.code === "job-bar"), JSON.stringify(bar)).toEqual([]);
    for (const bar of ["", " ", "x".repeat(41), true, 3]) {
      expect(checkApp(appWith(bar)).findings.filter((f) => f.code === "job-bar").map((f) => f.where), JSON.stringify(bar)).toEqual(["defineApp(…).purpose.jobs[0].bar"]);
    }
  });

  it("is offered with the job, and said in the document's JSON schema", () => {
    expect(jobsOffered(appWith("Chores"), undefined)).toEqual([{ name: "all", ask: "What is there to do?", kind: "task", bar: "Chores" }]);
    expect(jobsOffered(appWith(false), undefined)).toEqual([{ name: "all", ask: "What is there to do?", kind: "task", bar: false }]);
    expect(jobsOffered(appWith(undefined), undefined)).toEqual([{ name: "all", ask: "What is there to do?", kind: "task" }]);
    expect(JSON.stringify(documentJsonSchema())).toContain('"bar":{"anyOf":[{"type":"string","minLength":1,"maxLength":40},{"type":"boolean","const":false}]}');
  });
});
