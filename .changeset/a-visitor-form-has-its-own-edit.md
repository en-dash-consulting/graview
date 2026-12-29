---
"@graview/core": patch
"@graview/skills": patch
---

A visitors' form is added, changed and removed by a named edit that says what it did (Graview HQ feature:f-visitor-form-has-its-own-edit). `editDocument` takes `set-form` (`{ name, form }`, set or replaced whole, its shape judged there) and `remove-form` (`{ name }`), and `diffDocuments` says a form added, changed or taken away in the same sentence however the change was made, a JSON patch on `forms` included, where it said nothing of forms. A grant's `roles: ["*"]` is read as `"*"`, everybody, which is how the checker's own words say it, where it was refused as naming a role; a sight's list is still refused. The graview-visitor-forms skill says the two edits.

Compatibility: two new edits, refused by a build before them as edits it does not know; a preview of a change to a form now has sentences where it had none, and a document whose grant says `roles: ["*"]` now compiles where it was refused.
