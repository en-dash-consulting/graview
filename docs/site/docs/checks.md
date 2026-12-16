# What `graview check` says

`graview check` reads a Graview app's declaration without a browser and reports what is wrong with it, in words. It can say 143 things, read here out of the checker's own source. An **error** should fail your build. A **warning** is a judgment call. A **note** is a question worth answering once.

## 90 errors

`binding-act-taken`, `brand-accent-not-a-hue`, `brand-accent-unknown-kind`, `brand-currency`, `brand-emoji`, `brand-locale`, `brand-logo`, `brand-mark`, `brand-time-zone`, `creates-unknown-kind`, `edge-claim-unknown-kind`, `edge-target-undeclared`, `field-cites`, `field-role-ill-typed`, `field-role-missing-field`, `figure-undrawable`, `figure-unknown-kind`, `fixed-unknown-field`, `form-act-not-granted`, `form-act-on-a-record`, `form-field-unfillable`, `form-field-unknown`, `form-omits-required`, `form-unknown-act`, `form-without-sight`, `glance-unknown-field`, `grant-gives-binding`, `grant-own-end-without-link`, `grant-unknown-kind`, `grant-unknown-mutation`, `host-kind-not-system`, `inherited-name`, `intelligence-decision-cannot-call`, `intelligence-reach-unknown`, `intelligence-unknown-mutation`, `invariant-scope-undeclared`, `kit-contrast-below-aa`, `lens-binding-empty`, `lens-binding-empty-path`, `lens-binding-fieldless-owner`, `lens-binding-missing-field`, `lens-binding-not-a-field`, `lens-binding-path-misses`, `lens-binding-undeclared-edge`, `lens-binding-undeclared-kind`, `lens-role-unbound`, `lifecycle-missing-field`, `lifecycle-never-retires`, `linked-personal`, `migration-gap`, `migration-not-single-step`, `migration-without-version`, `module-unknown-invariant`, `module-unknown-kind`, `module-unknown-mutation`, `module-unknown-requirement`, `mutation-subject-arg-missing`, `mutation-subject-undeclared`, `mutation-unreachable-by-any-role`, `mutation-untitled`, `node-ref-undeclared`, `page-field-twice`, `page-too-large`, `page-unknown-field`, `pages-list-arrangement`, `people-ambiguous`, `people-unsaid`, `plot-overlap`, `plural-slug-collision`, `proto-name`, `publishing-act-taken`, `publishing-nobody-working`, `publishing-unknown-role`, `repair-unknown-mutation`, `repair-wrong-kind`, `setting-name-taken`, `setting-name-unusable`, `setting-not-a-length`, `setting-not-honorable`, `setting-starts-nowhere`, `setting-without-a-choice`, `sight-hides-a-required-field`, `sight-names-an-unknown-field`, `sight-unknown-kind`, `sight-via-misses-people`, `sight-via-unknown-edge`, `theme-contrast-below-aa`, `touched-field-taken`, `view-for-undeclared-kind`, `writes-unknown-field`

## 41 warnings

`act-loses-nothing`, `act-reads-hidden-kind`, `act-without-far-end-reading`, `brand-unnamed`, `describe-template-in-code`, `edge-without-inverse`, `face-reads-content-beside-the-graph`, `field-without-writer`, `fixed-but-written`, `form-visitor-may-more`, `form-visitor-sees`, `frame-face-not-lent`, `grant-names-ungranted-act`, `intelligence-decision-prose-door`, `intelligence-key-without-storage`, `intelligence-local-without-bridge`, `intelligence-reach-on-graph`, `kind-without-view`, `kit-color-unreadable`, `lens-column-written-unsaid`, `lens-option`, `lens-title-repeated`, `module-edge-leak`, `mutation-title-ambiguous`, `mutation-title-is-an-identifier`, `mutation-undescribed`, `order-role-unknown`, `pages-filter-unknown`, `pages-history-not-a-boolean`, `pages-list-export-not-a-boolean`, `publishing-publisher-not-working`, `required-invariant-unregistered`, `role-may-do-nothing`, `rule-says-hidden-fact`, `sight-hides-a-labeled-field`, `sight-hides-required-ref`, `sight-skips-a-bound-owner`, `sight-unnamed-kind`, `theme-token-unreadable`, `tidying-votes-unreachable`, `typing-act-without-allowed-on`

## 12 notes

`blank-graph-has-no-door`, `blank-graph-unreachable`, `brand-hues-crowded`, `glance-unchosen`, `label-unbounded`, `lens-arrangement-unknown`, `lens-authored-here`, `lens-binding-disagrees-with-field-role`, `lens-column-unreached`, `rules-read-the-clock`, `sight-binds-the-owner`, `sight-owner-exempt`

---

Every one of the 143 things graview check can tell you, and how loudly.

The page: https://graview.dev/docs/checks.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
