# Day 1 readiness review

Scope: current local Azeem worktree, reviewed with fake test accounts and records only. Coverage below counts authored, practice checks; it does not count student attempts, assessment demos, or unverified records. `O` means an optional check, marked in the page, outside the original weekly practice total.

## F1 · Weekly alignment

`tests/weeks.test.js` and `tests/lessons.test.js` check all 14 weeks: each topic, skill line and tag matches the Spring 2027 order, each week opens its own readings, and the built pages match the week folders. `core/weekly-map.json` is an older list that no code reads, so edit `content/weeks/` instead.

## F3 · Competency coverage

The four transferable skill cells per week show verified practice checks, with optional checks marked `O`:

| Week | Critical thinking | Critical design | Communication | Creativity |
|---:|---:|---:|---:|---:|
| 1 | 2 | 1 | 1 | O |
| 2 | 1 | 1 | 1 | O |
| 3 | 1 | 1 | 1 | O |
| 4 | 2 | 1 | 1 | O |
| 5 | 3 | 2 | 2 | O |
| 6 | 3 | 2 | 1 | O |
| 7 | 3 | 1 | 1 | O |
| 8 | 2 | 2 | 1 | O |
| 9 | 1 | 1 | 1 | O |
| 10 | 1 | 1 | 1 | O |
| 11 | 3 | O | 1 | O |
| 12 | 2 | 1 | 1 | O |
| 13 | 2 | 1 | 1 | O |
| 14 | 3 | 1 | 3 | O |

All practice items (137) have a reviewed primary competency; **0 unresolved items**. Checks have unique stable reporting IDs that remain attached when item order changes. All **39 rubric criteria** (35 course criteria and 4 available lab rows) have valid reporting competency tags; **0 missing rubric tags**. Week 11’s optional critical-design check fills its one uncovered transferable skill. The optional checks are not part of the existing practice totals and are not evidence of student mastery until a real, authenticated attempt is recorded.

## F5 · Starting and closing assessments

The 20-item bank has unique IDs, valid server-owned keys and rationales, passes arithmetic checks, and is excluded from static output. In the SQLite save/resume test, a fake student saved Week 1 at revision 1 with two responses and a comfort rating. After closing and reopening the database, the same revision, responses and rating resumed. Week 14 created a distinct attempt with the same form and cohort version. API responses did not expose answer keys or rationales. Other tests cover wrong-student access, disabled access, duplicate finalization and withheld explanations.

The staff-monitor test used fake seeded records: it counted **18 unique finalized Week 1 baselines out of 20 eligible enrollments (90%)**, ignored a duplicate, excluded a Week 14 record and an out-of-class record, scoped the TA to **1/1**, and hid counts after the TA scope became unverifiable. A verified zero denominator returned 0/0 with no percentage. These are test results only; **no live roster or student completion count was verified**.

## Release dependencies

| Feature | Team dependency before release |
|---|---|
| F2 · Roster and privacy | Confirm the production roster source and eligible-enrollment rules; approve privacy, retention and student-data handling. Current verification uses fake data. |
| F4 · TA permissions | Verify production TA section assignments and the intended monitoring scope. The app hides counts when scope is unverifiable. |
| F6 · Canvas | Confirm the Canvas course shell, activity/grade mapping and integration owner; run an authorized Canvas check. No live Canvas sync is verified here. |

**Release status:** alignment and competency checks pass, and assessment save/resume behavior is verified in tests. Production release remains blocked on the F2, F4 and F6 team dependencies above. The assessment stays off unless the server has `ASSESSMENT_DRAFTS_ENABLED=1`. Keep it off for graded or research use: its questions and answers are in this public repository, and the week 1 and 14 tests in Canvas already do this job (Term evidence).
