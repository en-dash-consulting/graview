---
id: "3f003de9-4881-471d-9ff4-db7125454655"
type: "change"
title: "The built-in home with one to three records shows no \"none yet\" chips and no quiet jobs"
slug: "f-built-in-home-few-records-no-zeros"
intent: "From HQ feature:f-built-in-home-few-records-no-zeros, left from feature:f-first-home-leads-with-jobs-not-zeros (#762). The composed home and an empty built-in home no longer show zeros, but the built-in home (packages/pages page-home.tsx) with one to three records still draws \"none yet\" chips for kinds with no records and quiet jobs (\"No designs right now.\"). Only apps with no composed home see it: TypeScript apps, or documents whose owner never took the composer's home. Also: the composed begin line ignores grants where the graph holds records the seat cannot see; it should name an act the seat may take, judged by what the seat sees."
acceptanceCriteria:
  - "The built-in home with one, two or three records draws no chip for a kind with no records and no job whose list is empty (unit test)"
  - "The composed begin line names an act the seat may take when the graph holds records the seat cannot see (unit test)"
  - "At 390 and 1280, a home with one to three records shows no \"none yet\" chip and no empty job (harness claim)"
priority: "medium"
tags:
  - "pages"
  - "home"
  - "hq:feature:f-built-in-home-few-records-no-zeros"
source: "Graview HQ feature:f-built-in-home-few-records-no-zeros"
---
