---
"@graview/core": patch
"@graview/pages": patch
"@graview/primitives": patch
---

A kind's glance and page may name the four every record keeps, as the release that brought them said they could (#734). `display: { glance: ["status", "updatedAt"] }` was refused by `graview check` as a field the kind does not declare (`glance-unknown-field`), and so was a page that named one (`page-unknown-field`); a document's `kinds.<kind>.glance` and `page` were refused alike (`glance-field`, `page-field`), and so was the `set-glance` edit. Now `createdAt`, `createdBy`, `updatedAt` and `updatedBy` are a glance's and a page's to name, and a name nothing keeps is still refused, its fix listing the four beside the kind's fields. A document written from a definition carries a glance or a page that names one, and a change to a kind no longer says its glance changed because it names one. Named, each is said in words on every card, row, list, table, record page and description: under the words a list sorts by ("Added", "Added by", "Last changed", "Last changed by"), when as a moment, and who as the person's record by its label, else "someone" — never the seat's id. `readableFields` takes `who`, how a surface says who made or touched a record, and `whoIn(graph, schema)` on `@graview/core/words` makes it from what a seat sees; without one, who is said as "someone". Held by a unit test of core (`a-glance-may-name-a-records-stamps`).

Compatibility: a declaration whose glance or page names one of the four now compiles where it was refused; every other finding is unchanged. `whoIn` and `readableFields`' `who` are new and optional.
