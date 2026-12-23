#!/usr/bin/env node
// Writes docs/larger-apps-inventory.json: every consumer that reads the whole
// app, docs/larger-apps.md section 3's rows and the census's, as data
// (scripts/lib/larger-apps-inventory.mjs says what each row holds).
//
//   node scripts/larger-apps-inventory.mjs
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inventory } from "./lib/larger-apps-inventory.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const made = inventory();
writeFileSync(resolve(root, "docs/larger-apps-inventory.json"), `${JSON.stringify(made, null, 2)}\n`);
console.log(`docs/larger-apps-inventory.json: ${made.counts.design} rows from the design, ${made.counts.census} from the census, ${made.counts.heldByTheOracle} held by the oracle.`);
