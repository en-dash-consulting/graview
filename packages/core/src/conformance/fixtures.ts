/**
 * THE CONFORMANCE FIXTURES — APPEND-ONLY. Written by
 * `node scripts/conformance-fixtures.mjs`, which only ever adds a fixture
 * whose id is new; an existing one changes only with an entry in
 * ANNOUNCED naming the version and what changed, and the lock
 * (packages/core/tests/conformance.lock.json) holds the rest still.
 */
import type { Operation } from "../ops/types.js";

export interface DocumentFixture {
  readonly id: string;
  /** The framework version that recorded it. */
  readonly since: string;
  readonly kind: "document";
  readonly document: unknown;
  readonly expect: { readonly compiles: boolean; readonly findings: readonly string[]; readonly tools: Readonly<Record<string, unknown>> };
}

export interface LogFixture {
  readonly id: string;
  readonly since: string;
  readonly kind: "log";
  /** The document fixture whose declaration the log is folded under. */
  readonly document: string;
  readonly ops: readonly Operation[];
  readonly expect: { readonly hash: string };
}

export type ConformanceFixture = DocumentFixture | LogFixture;

/** A difference made on purpose: the fixture, the version that made it, and what changed — recorded instead of editing the past in silence. */
export interface Announcement {
  readonly fixture: string;
  readonly version: string;
  readonly what: string;
}

export const ANNOUNCED: readonly Announcement[] = [
  {
    "fixture": "document:vendors",
    "version": "0.1.14",
    "what": "FR-110: edit-category takes name — add-to-category makes a vendor named $name and no longer counts as writing the category's name — and edit-category and edit-vendor refuse an argument they do not take (additionalProperties: false)."
  },
  {
    "fixture": "document:two-lines",
    "version": "0.1.14",
    "what": "FR-110: edit-chore refuses an argument it does not take (additionalProperties: false)."
  },
  {
    "fixture": "document:vendors",
    "version": "0.1.15",
    "what": "FR-121: every act refuses an argument it does not take — add-category, add-vendor, add-to-category, set-quote, book, decline, file-under, unfile and remove-category and remove-vendor say additionalProperties: false."
  },
  {
    "fixture": "document:two-lines",
    "version": "0.1.15",
    "what": "FR-121: add-chore and remove-chore refuse an argument they do not take (additionalProperties: false)."
  },
  {
    "fixture": "document:vendors",
    "version": "0.1.21",
    "what": "A role that only reads is not warned: the viewer role, which may run nothing and reads every kind where the policy keeps none, no longer draws warning:role-may-do-nothing. The warning stays for a role that can neither act nor see a kind."
  },
  {
    "fixture": "document:vendors",
    "version": "0.1.29",
    "what": "FR-173: every kind is given archive-<kind>, unarchive-<kind> ({ id }) and merge-<kind> ({ id, into }) — archive-category, unarchive-category, merge-category, archive-vendor, unarchive-vendor and merge-vendor are new tools."
  },
  {
    "fixture": "document:two-lines",
    "version": "0.1.29",
    "what": "FR-173: archive-chore, unarchive-chore and merge-chore are new tools."
  },
  {
    "fixture": "document:shortlist-0.1.10",
    "version": "0.1.29",
    "what": "FR-173: archive-category, unarchive-category, merge-category, archive-vendor, unarchive-vendor and merge-vendor are new tools."
  },
  {
    "fixture": "document:vendors",
    "version": "0.1.29",
    "what": "A number marked as money says so to a model: add-category budget, add-vendor and set-quote quote, and edit-category budget carry \"x-graview-format\": \"money\" and a description saying the amount is money in no named currency, kept as a plain number."
  },
  {
    "fixture": "document:vendors",
    "version": "0.1.30",
    "what": "Every kind is given leave-alone-<kind> and allow-tidying-<kind> ({ id }), the mark a person sets so the app's own actor leaves a record alone — leave-alone-category, allow-tidying-category, leave-alone-vendor and allow-tidying-vendor are new tools."
  },
  {
    "fixture": "document:two-lines",
    "version": "0.1.30",
    "what": "leave-alone-chore and allow-tidying-chore are new tools."
  },
  {
    "fixture": "document:shortlist-0.1.10",
    "version": "0.1.30",
    "what": "leave-alone-category, allow-tidying-category, leave-alone-vendor and allow-tidying-vendor are new tools."
  },
  {
    "fixture": "document:shortlist-0.1.10",
    "version": "0.1.37",
    "what": "Every relation is given connect-<kind>-<relation> and disconnect-<kind>-<relation> ({ id, to }) unless an act of the app connects or severs it — the vendor's fills relation, which no act made or broke, gives connect-vendor-fills and disconnect-vendor-fills, new tools."
  },
  {
    "fixture": "document:vendors",
    "version": "0.1.56",
    "what": "Roadmap f-partial-dates: a document's date takes a month or a year alone, so add-vendor's and edit-vendor's due say the pattern ^\\d{4}(?:-(?:0[1-9]|1[0-2])(?:-\\d{2})?)?$. Roadmap f-add-id-kind-prefix: the id a creating act takes begins with its kind, and add-category's, add-vendor's and add-to-category's id say so (\"vendor:\")."
  },
  {
    "fixture": "document:two-lines",
    "version": "0.1.56",
    "what": "Roadmap f-add-id-kind-prefix: add-chore's id begins with its kind, and its description says so (\"chore:\")."
  },
  {
    "fixture": "document:vendors",
    "version": "0.4.10",
    "what": "Graview HQ feature:f-add-acts-take-links: an act that creates a kind takes each to-one relation of that kind as an optional record argument of the relation's name, linked as the record is made — add-vendor takes fills (a category), judged as file-under."
  }
];

export const FIXTURES: readonly ConformanceFixture[] = [
  {
    "id": "document:vendors",
    "since": "0.1.1",
    "kind": "document",
    "document": {
      "format": "graview-document",
      "formatVersion": 2,
      "name": "Wedding vendors",
      "description": "Who we're hiring, what they quoted, and who's booked.",
      "kinds": {
        "category": {
          "noun": "category",
          "plural": "categories",
          "description": "A kind of vendor we need one of.",
          "fields": {
            "name": {
              "type": "string",
              "required": true
            },
            "budget": {
              "type": "number",
              "format": "money"
            }
          }
        },
        "vendor": {
          "noun": "vendor",
          "plural": "vendors",
          "description": "Someone we might hire.",
          "fields": {
            "name": {
              "type": "string",
              "required": true
            },
            "status": {
              "type": "enum",
              "options": [
                "researching",
                "contacted",
                "booked",
                "declined"
              ],
              "default": "researching",
              "required": true
            },
            "quote": {
              "type": "number",
              "format": "money"
            },
            "due": {
              "type": "date",
              "description": "when they need an answer"
            },
            "notes": {
              "type": "text"
            }
          },
          "describe": "{status} · {quote|money}",
          "lifecycle": {
            "field": "status",
            "retired": [
              "declined"
            ]
          },
          "edges": {
            "fills": {
              "to": [
                "category"
              ],
              "cardinality": "one",
              "description": "the category it fills",
              "inverse": "vendors for it"
            }
          }
        }
      },
      "acts": {
        "add-category": {
          "title": "Add a category",
          "creates": "category",
          "description": "Start tracking a kind of vendor you need, optionally with a budget for it."
        },
        "add-vendor": {
          "title": "Add a vendor",
          "creates": "vendor",
          "description": "Add a vendor you are considering, before you know which category they fill."
        },
        "add-to-category": {
          "title": "Add a vendor to this category",
          "on": "category",
          "args": {
            "name": {
              "type": "string",
              "required": true
            }
          },
          "effects": [
            {
              "create": "vendor",
              "as": "new",
              "set": {
                "name": "$name"
              }
            },
            {
              "connect": "fills",
              "from": "$new",
              "to": "$subject"
            }
          ],
          "description": "Add a vendor you are considering for this category."
        },
        "set-quote": {
          "title": "Set the quote",
          "on": "vendor",
          "writes": [
            "quote"
          ],
          "description": "Record what a vendor quoted, in the app's currency."
        },
        "book": {
          "title": "Book",
          "on": "vendor",
          "sets": {
            "status": "booked"
          },
          "allowedWhen": "status != 'declined'",
          "refusal": "{name} was declined; reopen them first",
          "description": "Mark a vendor as booked once you have committed to them."
        },
        "decline": {
          "title": "Decline",
          "on": "vendor",
          "sets": {
            "status": "declined"
          },
          "description": "Mark a vendor as declined; they drop behind the horizon but are not deleted."
        },
        "file-under": {
          "title": "File under a category",
          "on": "vendor",
          "connects": "fills",
          "description": "Say which category a vendor is for.",
          "fromTheOtherEnd": "Add one of our vendors"
        },
        "unfile": {
          "title": "Take out of its category",
          "on": "vendor",
          "severs": "fills",
          "description": "Take a vendor out of the category they were filed under.",
          "fromTheOtherEnd": "Take a vendor out of this category"
        }
      },
      "rules": {
        "booked-needs-quote": {
          "title": "A booked vendor has a quote",
          "over": "vendor",
          "when": "status == 'booked'",
          "require": "quote != null",
          "says": "{name} is booked but has no quote",
          "repairs": [
            {
              "act": "set-quote",
              "label": "Add the quote"
            }
          ]
        },
        "one-booked-per-category": {
          "title": "One vendor booked per category",
          "over": "category",
          "require": "count(in('fills') where status == 'booked') <= 1",
          "says": "{name} has more than one vendor booked"
        },
        "within-budget": {
          "title": "Booked vendors fit the category's budget",
          "over": "category",
          "when": "present(budget)",
          "require": "sum(in('fills') where status == 'booked', 'quote') <= budget",
          "says": "{name} is over its {budget|money} budget"
        }
      },
      "roles": [
        "owner",
        "planner",
        "viewer"
      ],
      "policy": {
        "grants": [
          {
            "roles": [
              "owner",
              "planner"
            ],
            "mutations": "*"
          }
        ]
      },
      "brand": {
        "accent": "#a8456a"
      }
    },
    "expect": {
      "compiles": true,
      "findings": [],
      "tools": {
        "add-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "name": {
              "type": "string",
              "maxLength": 500
            },
            "budget": {
              "type": "number",
              "x-graview-format": "money",
              "description": "An amount of money, in no named currency: a plain number."
            },
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Optional: the id for the category this makes, beginning with its kind (\"category:\"). Refused if the graph already has it; left out, one is minted from the label."
            }
          },
          "required": [
            "name"
          ],
          "additionalProperties": false
        },
        "add-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "name": {
              "type": "string",
              "maxLength": 500
            },
            "status": {
              "type": "string",
              "enum": [
                "researching",
                "contacted",
                "booked",
                "declined"
              ]
            },
            "quote": {
              "type": "number",
              "x-graview-format": "money",
              "description": "An amount of money, in no named currency: a plain number."
            },
            "due": {
              "type": "string",
              "pattern": "^\\d{4}(?:-(?:0[1-9]|1[0-2])(?:-\\d{2})?)?$",
              "description": "when they need an answer"
            },
            "notes": {
              "type": "string",
              "maxLength": 20000
            },
            "fills": {
              "type": "string",
              "minLength": 1,
              "description": "The category it fills. Optional: linked as it is made. Id of a node (category)."
            },
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Optional: the id for the vendor this makes, beginning with its kind (\"vendor:\"). Refused if the graph already has it; left out, one is minted from the label."
            }
          },
          "required": [
            "name"
          ],
          "additionalProperties": false
        },
        "add-to-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            },
            "name": {
              "type": "string",
              "maxLength": 500
            }
          },
          "required": [
            "id",
            "name"
          ],
          "additionalProperties": false
        },
        "set-quote": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "quote": {
              "type": "number",
              "x-graview-format": "money",
              "description": "An amount of money, in no named currency: a plain number."
            }
          },
          "required": [
            "id",
            "quote"
          ],
          "additionalProperties": false
        },
        "book": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "decline": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "file-under": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "to": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id",
            "to"
          ],
          "additionalProperties": false
        },
        "unfile": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "to": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id",
            "to"
          ],
          "additionalProperties": false
        },
        "edit-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            },
            "name": {
              "type": "string",
              "maxLength": 500
            },
            "budget": {
              "type": "number",
              "x-graview-format": "money",
              "description": "An amount of money, in no named currency: a plain number."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "edit-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "name": {
              "type": "string",
              "maxLength": 500
            },
            "due": {
              "type": "string",
              "pattern": "^\\d{4}(?:-(?:0[1-9]|1[0-2])(?:-\\d{2})?)?$",
              "description": "when they need an answer"
            },
            "notes": {
              "type": "string",
              "maxLength": 20000
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "remove-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "archive-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "unarchive-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "merge-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            },
            "into": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id",
            "into"
          ],
          "additionalProperties": false
        },
        "leave-alone-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "allow-tidying-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "remove-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "archive-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "unarchive-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "merge-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "into": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id",
            "into"
          ],
          "additionalProperties": false
        },
        "leave-alone-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "allow-tidying-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        }
      }
    }
  },
  {
    "id": "document:two-lines",
    "since": "0.1.1",
    "kind": "document",
    "document": {
      "format": "graview-document",
      "formatVersion": 2,
      "name": "Chores",
      "kinds": {
        "chore": {
          "fields": {
            "title": {
              "type": "string",
              "required": true
            },
            "done": {
              "type": "boolean"
            }
          }
        }
      },
      "acts": {
        "add-chore": {
          "title": "Add a chore",
          "creates": "chore"
        }
      }
    },
    "expect": {
      "compiles": true,
      "findings": [
        "warning:mutation-undescribed"
      ],
      "tools": {
        "add-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "title": {
              "type": "string",
              "maxLength": 500
            },
            "done": {
              "type": "boolean"
            },
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Optional: the id for the chore this makes, beginning with its kind (\"chore:\"). Refused if the graph already has it; left out, one is minted from the label."
            }
          },
          "required": [
            "title"
          ]
        },
        "edit-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            },
            "title": {
              "type": "string",
              "maxLength": 500
            },
            "done": {
              "type": "boolean"
            }
          },
          "required": [
            "id"
          ]
        },
        "remove-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            }
          },
          "required": [
            "id"
          ]
        },
        "archive-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "unarchive-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "merge-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            },
            "into": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            }
          },
          "required": [
            "id",
            "into"
          ],
          "additionalProperties": false
        },
        "leave-alone-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "allow-tidying-chore": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (chore)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        }
      }
    }
  },
  {
    "id": "log:vendors-booked-then-taken-back",
    "since": "0.1.1",
    "kind": "log",
    "document": "document:vendors",
    "ops": [
      {
        "id": "op1",
        "seq": 0,
        "batch": "batch:1",
        "author": {
          "kind": "human",
          "id": "nick",
          "roles": [
            "owner"
          ]
        },
        "intent": "Add a category: Florist",
        "mutation": {
          "name": "add-category",
          "args": {
            "name": "Florist",
            "budget": 3000
          }
        },
        "primitives": [
          {
            "op": "add-node",
            "node": {
              "id": "category:florist",
              "kind": "category",
              "name": "Florist",
              "budget": 3000
            }
          }
        ],
        "inverse": [
          {
            "op": "remove-node",
            "node": {
              "id": "category:florist",
              "kind": "category",
              "name": "Florist",
              "budget": 3000
            }
          }
        ],
        "reads": [
          "category:florist"
        ],
        "writes": [
          "category:florist"
        ],
        "at": "2026-10-02T09:00:00.000Z"
      },
      {
        "id": "op2",
        "seq": 1,
        "batch": "batch:2",
        "author": {
          "kind": "human",
          "id": "nick",
          "roles": [
            "owner"
          ]
        },
        "intent": "Add a vendor: Bloom & Co",
        "mutation": {
          "name": "add-vendor",
          "args": {
            "name": "Bloom & Co"
          }
        },
        "primitives": [
          {
            "op": "add-node",
            "node": {
              "id": "vendor:bloom-co",
              "kind": "vendor",
              "status": "researching",
              "name": "Bloom & Co"
            }
          }
        ],
        "inverse": [
          {
            "op": "remove-node",
            "node": {
              "id": "vendor:bloom-co",
              "kind": "vendor",
              "status": "researching",
              "name": "Bloom & Co"
            }
          }
        ],
        "reads": [
          "vendor:bloom-co"
        ],
        "writes": [
          "vendor:bloom-co"
        ],
        "at": "2026-10-02T09:00:01.000Z"
      },
      {
        "id": "op3",
        "seq": 2,
        "batch": "batch:3",
        "author": {
          "kind": "human",
          "id": "nick",
          "roles": [
            "owner"
          ]
        },
        "intent": "File under a category: Bloom & Co",
        "mutation": {
          "name": "file-under",
          "args": {
            "id": "vendor:bloom-co",
            "to": "category:florist"
          }
        },
        "primitives": [
          {
            "op": "add-edge",
            "edge": {
              "kind": "fills",
              "from": "vendor:bloom-co",
              "to": "category:florist"
            }
          }
        ],
        "inverse": [
          {
            "op": "remove-edge",
            "edge": {
              "kind": "fills",
              "from": "vendor:bloom-co",
              "to": "category:florist"
            }
          }
        ],
        "reads": [
          "vendor:bloom-co",
          "category:florist"
        ],
        "writes": [
          "vendor:bloom-co",
          "category:florist"
        ],
        "at": "2026-10-02T09:00:02.000Z"
      },
      {
        "id": "op4",
        "seq": 3,
        "batch": "batch:4",
        "author": {
          "kind": "human",
          "id": "nick",
          "roles": [
            "owner"
          ]
        },
        "intent": "Set the quote: Bloom & Co",
        "mutation": {
          "name": "set-quote",
          "args": {
            "id": "vendor:bloom-co",
            "quote": 2400
          }
        },
        "primitives": [
          {
            "op": "patch-node",
            "id": "vendor:bloom-co",
            "before": {
              "quote": "\u0000graview:unset"
            },
            "after": {
              "quote": 2400
            }
          }
        ],
        "inverse": [
          {
            "op": "patch-node",
            "id": "vendor:bloom-co",
            "before": {
              "quote": 2400
            },
            "after": {
              "quote": "\u0000graview:unset"
            }
          }
        ],
        "reads": [
          "vendor:bloom-co"
        ],
        "writes": [
          "vendor:bloom-co"
        ],
        "at": "2026-10-02T09:00:03.000Z"
      },
      {
        "id": "op5",
        "seq": 4,
        "batch": "batch:5",
        "author": {
          "kind": "human",
          "id": "nick",
          "roles": [
            "owner"
          ]
        },
        "intent": "Book: Bloom & Co",
        "mutation": {
          "name": "book",
          "args": {
            "id": "vendor:bloom-co"
          }
        },
        "primitives": [
          {
            "op": "patch-node",
            "id": "vendor:bloom-co",
            "before": {
              "status": "researching"
            },
            "after": {
              "status": "booked"
            }
          }
        ],
        "inverse": [
          {
            "op": "patch-node",
            "id": "vendor:bloom-co",
            "before": {
              "status": "booked"
            },
            "after": {
              "status": "researching"
            }
          }
        ],
        "reads": [
          "vendor:bloom-co"
        ],
        "writes": [
          "vendor:bloom-co"
        ],
        "at": "2026-10-02T09:00:04.000Z"
      },
      {
        "id": "op6",
        "seq": 5,
        "batch": "undo:6",
        "author": {
          "kind": "human",
          "id": "nick",
          "roles": [
            "owner"
          ]
        },
        "intent": "Undo: Book: Bloom & Co",
        "mutation": null,
        "primitives": [
          {
            "op": "patch-node",
            "id": "vendor:bloom-co",
            "before": {
              "status": "booked"
            },
            "after": {
              "status": "researching"
            }
          }
        ],
        "inverse": [
          {
            "op": "patch-node",
            "id": "vendor:bloom-co",
            "before": {
              "status": "researching"
            },
            "after": {
              "status": "booked"
            }
          }
        ],
        "reads": [
          "vendor:bloom-co"
        ],
        "writes": [
          "vendor:bloom-co"
        ],
        "at": "2026-10-02T09:00:05.000Z",
        "undoes": "op5"
      }
    ],
    "expect": {
      "hash": "sha256:db231bcf2f82d2a821f53ae69dba7c24f438c216f0e158d56ddf6d2dfb701a2f"
    }
  },
  {
    "id": "log:two-lines-made-and-done",
    "since": "0.1.1",
    "kind": "log",
    "document": "document:two-lines",
    "ops": [
      {
        "id": "op1",
        "seq": 0,
        "batch": "batch:1",
        "author": {
          "kind": "human",
          "id": "kai"
        },
        "intent": "Add a chore: Water the beds",
        "mutation": {
          "name": "add-chore",
          "args": {
            "title": "Water the beds"
          }
        },
        "primitives": [
          {
            "op": "add-node",
            "node": {
              "id": "chore:water-the-beds",
              "kind": "chore",
              "title": "Water the beds"
            }
          }
        ],
        "inverse": [
          {
            "op": "remove-node",
            "node": {
              "id": "chore:water-the-beds",
              "kind": "chore",
              "title": "Water the beds"
            }
          }
        ],
        "reads": [
          "chore:water-the-beds"
        ],
        "writes": [
          "chore:water-the-beds"
        ],
        "at": "2026-10-02T09:00:00.000Z"
      },
      {
        "id": "op2",
        "seq": 1,
        "batch": "batch:2",
        "author": {
          "kind": "human",
          "id": "kai"
        },
        "intent": "Change Water the beds: done → true",
        "mutation": {
          "name": "edit-chore",
          "args": {
            "id": "chore:water-the-beds",
            "done": true
          }
        },
        "primitives": [
          {
            "op": "patch-node",
            "id": "chore:water-the-beds",
            "before": {
              "done": "\u0000graview:unset"
            },
            "after": {
              "done": true
            }
          }
        ],
        "inverse": [
          {
            "op": "patch-node",
            "id": "chore:water-the-beds",
            "before": {
              "done": true
            },
            "after": {
              "done": "\u0000graview:unset"
            }
          }
        ],
        "reads": [
          "chore:water-the-beds"
        ],
        "writes": [
          "chore:water-the-beds"
        ],
        "at": "2026-10-02T09:00:01.000Z"
      }
    ],
    "expect": {
      "hash": "sha256:b29541a9aba631c123aaa684556f463846c22f3471b098e0147469e864874eb5"
    }
  },
  {
    "id": "document:shortlist-0.1.10",
    "since": "0.1.16",
    "kind": "document",
    "document": {
      "format": "graview-document",
      "formatVersion": 2,
      "name": "Vendor shortlist",
      "kinds": {
        "category": {
          "fields": {
            "name": {
              "type": "string",
              "required": true
            }
          },
          "plural": "categories"
        },
        "vendor": {
          "fields": {
            "name": {
              "type": "string",
              "required": true
            },
            "status": {
              "type": "enum",
              "options": [
                "researching",
                "booked",
                "declined"
              ],
              "required": true
            },
            "quote": {
              "type": "number"
            }
          },
          "plural": "vendors",
          "edges": {
            "fills": {
              "to": [
                "category"
              ],
              "cardinality": "one",
              "description": "the category it fills"
            }
          }
        }
      },
      "rules": {
        "booked-has-a-quote": {
          "over": "vendor",
          "require": "quote != null",
          "when": "status == 'booked'",
          "says": "{name} is booked without a quote",
          "title": "A booked vendor has a quote"
        }
      },
      "settings": [
        {
          "name": "text-size",
          "title": "Text size",
          "description": "Applies everywhere: the picture, the panes and the pages.",
          "honoured": "root-font-size",
          "initial": "browser",
          "options": [
            {
              "value": "14px",
              "label": "Smaller"
            },
            {
              "value": "browser",
              "label": "As your browser has it"
            },
            {
              "value": "20px",
              "label": "Larger"
            },
            {
              "value": "32px",
              "label": "Largest"
            }
          ]
        },
        {
          "name": "motion",
          "title": "Motion",
          "honoured": "root-attribute",
          "initial": "system",
          "options": [
            {
              "value": "system",
              "label": "As your system has it"
            },
            {
              "value": "reduce",
              "label": "Reduced"
            },
            {
              "value": "full",
              "label": "Full"
            }
          ]
        }
      ]
    },
    "expect": {
      "compiles": true,
      "findings": [
        "warning:edge-without-inverse"
      ],
      "tools": {
        "edit-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            },
            "name": {
              "type": "string",
              "maxLength": 500
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "edit-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "name": {
              "type": "string",
              "maxLength": 500
            },
            "status": {
              "type": "string",
              "enum": [
                "researching",
                "booked",
                "declined"
              ]
            },
            "quote": {
              "type": "number"
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "remove-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "remove-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "archive-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "unarchive-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "merge-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            },
            "into": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id",
            "into"
          ],
          "additionalProperties": false
        },
        "leave-alone-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "allow-tidying-category": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "archive-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "unarchive-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "merge-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "into": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id",
            "into"
          ],
          "additionalProperties": false
        },
        "leave-alone-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "allow-tidying-vendor": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            }
          },
          "required": [
            "id"
          ],
          "additionalProperties": false
        },
        "connect-vendor-fills": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "to": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id",
            "to"
          ],
          "additionalProperties": false
        },
        "disconnect-vendor-fills": {
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (vendor)."
            },
            "to": {
              "type": "string",
              "minLength": 1,
              "description": "Id of a node (category)."
            }
          },
          "required": [
            "id",
            "to"
          ],
          "additionalProperties": false
        }
      }
    }
  }
] as never;
