# CAI 3801 Studio feature and course review

Baseline: main at 895225f. PR #7 proposes scoped TA invitations, safer link handling, and a staging checklist. PR #8 proposes manual model IDs and compatible endpoints. Both were open at review time. Verify those changes together before a pilot.

The inventory covers shipped classroom entry points, role views, course tools, and the supporting platform. The lesson map covers all fourteen weeks and every reading currently listed in the companion unit index. Findings come from source and existing test evidence. The proposed changes are acceptance criteria, not claims of browser or hosted verification.

## Classroom pages and user workflows

| Surface | What people do today | Next change and acceptance check |
|---|---|---|
| Login, sign-out, session | Sign in with classroom credentials and resume saved work | Announce validation errors, preserve the email field, support password managers, and confirm shared devices cannot see the previous user's saved work. |
| Setup | Professor creates the course and sets the term | Turn the post-setup checklist into live status for dates, resources, TA scope, enrollment and Canvas export. Test with an empty database. |
| Join and Canvas announcement | Students enter through a class code and select a section | Reconcile a fictional roster with Canvas identities. Explain wrong course, closed enrollment and section mistakes in place. |
| TA invite, forgot password and reset | Staff issue one-time links | Review PR #7. Require explicit section scope, support cancellation and rehearse expiration, reissue and revoked staff access. |
| Privacy and account | Consent, password change, key settings and personal data download | Explain what is sent to providers, what the course records, and what peers see. Test consent changes across state, exports, retention and deletion. |
| Student Home | Current week, next action, catch-up and fresh feedback | Keep next action first. Add instructor announcements and distinguish overdue, optional and review-needed work. Verify with a learner who missed two weeks. |
| Schedule and week detail | Browse the course map and Read, Check, Apply, Reflect | Show objective, evidence to submit, due date when configured and AI rule together. Test deep links, browser Back and a phone layout with long titles. |
| Apply and reflect | Draft work and send submissions | Show Draft saved, Submitted, In review and Feedback ready from actual state. Rehearse stale tabs, network interruption and retry. |
| Grades, feedback and appeals | Read released scores and request review | Put latest rubric feedback first and show an accessible appeal status and result. Verify with a resubmitted assignment and an appeal. |
| My activity, My skills, practice XP | Track work, engagement and competencies | Label recorded activity, demonstrated mastery and XP separately. Add a review-needed indicator after a wrong answer. Test that a retry cannot earn duplicate XP. |
| My prompting and Review what you missed | View prompt practice and revisit checks | Link each review item to one concept and a fresh example. Verify that declining prompt storage works without hiding the student's learning progress. |
| Readings and tutor | Read nine units, search, ask for hints and follow citations | Keep a citation visible next to the claim it supports. Add a usable no-model route and test screen-reader focus when moving between reading and Studio. |
| Practice hub and Prompt Library | Pick a sandbox or reusable prompt | Surface the relevant tool inside its teaching week. Tag templates by work product, allowed inputs and evidence check. |
| Prompt Lab and Fact-check the AI | Compare a draft, a model answer and source evidence | Use the same fictional evidence for both answers. Grade the verification decision and explanation. Demonstrate with a wrong total and an unsupported claim. |
| Workflow Trainer and App Builder | Reorder steps, prompt a builder and inspect its tests | Add recoverable failure and version-comparison tasks. Require one student-written test and an explanation of what it catches. |
| Agent Builder and Client Meeting | Change guardrails and practice a stakeholder interview | Add fixed starting evidence and debrief. Compare which decisions should remain with a person. Keep the scripted version available. |
| Discount Desk in Studio and standalone | Reconcile, forecast, test a cap, supervise requests, write a memo, submit or export | Give each stage a visible checkpoint and a text equivalent for charts. Test a missing policy row, a cancelled save and re-opening the same case. Clarify standalone file upload versus in-class submission. |
| Study Pods and help requests | Post check-ins, share screenshots, reply, mark solved and escalate | Explain who sees each post. Offer text evidence alongside screenshots, test transfer between sections, and check helper attribution and duplicate rewards. |
| Bell, push and announcements | Read notices, control push and get deadline reminders | Put important announcements on Home. Test opt-out and delivery with an idle host. Schedule hosted reminders independently of page traffic if delivery is required. |
| TA overview, My students, activity and check-ins | See work to review and students who may need support | Put assigned sections and actionable work first. Treat engagement signals as leads for a conversation. Make outreach drafts neutral and show their evidence. |
| Staff prompt insights | Review prompts students elected to share | Prefer aggregate patterns, open a sample deliberately, and explain consent scope. Verify revoked consent disappears across staff views and exports. |
| Grading queue, Lab evidence and signoff | Page through submissions, inspect objective checks, review or release | Open evidence and rubric side by side when space permits. Keep AI suggestions visibly provisional. Test stale grade versions, keyboard review, appeals and the professor signoff path. |
| Professor overview, cohort and calibration | Inspect course progress, compare rubric decisions and release routed grades | Show the relevant queue or group on click. Separate participation from outcomes, and calibrate staff using several fictional anchor submissions. |
| Course plan | Edit due dates, activity text, points, AI rules and checks | Preview the student version and warn on incomplete settings. Test permissions, a midterm date change, and settings for past work. |
| Roster and invitations, reports and exports | Search students, place TAs, respond to reports and export records | Test scoped search and CSV matching. Add clear loading and failure states. Separate operational exports from backups in labels and help. |
| Help, demo, blueprint and proposal | Learn the app or explore fictional personas | Keep demo and classroom links distinct in distribution. Mark examples, keep proposal pages out of student navigation, and link help to the task the user is doing. |

Before declaring accessibility complete, run the full student and TA journey with a keyboard, 320–375 px widths, zoom, and a screen reader. Include external embeds and charts. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Complete curriculum map

USF's catalog emphasizes business data summarization, predictive methods, visualization and application across business functions. The Studio follows the Spring 2027 order in `CONTENT-GUIDE.md`. The instructor owns the graded syllabus. IDs below refer to the actual companion index. A reading can also be linked from other weeks. [USF CAI 3801 catalog](https://cloud.usf.edu/academic-programs/details/prefix/CAI/code/3801)

| Week | Companion readings and existing work | Next improvement and evidence to collect |
|---|---|---|
| 1. AI, generative AI and agents | 1d, 1a, 1b, 1c. Classify five systems, sketch the final project. | Classify the same task as a rule, a prediction and an agent. |
| 2. How AI works and fails | 2a, 2b. Mark a made-up claim and explain it. | Compare repeatability and correctness separately. |
| 3. Prompt Engineering | 2d. Three versions, then a control total. | Score every version against one fixed checklist. |
| 4. Setup week | 3a, 3d. Prove each tool works. | Track which step students get stuck on. |
| 5. Descriptive | 4a, 4c, 6a, 6b, 6c. Tableau to Make, then audit the summary. | Grade the reconciled numbers before the caption. |
| 6. Context Engineering | 2f, 4e. Two valid margins and a metric contract. | Swap contracts and see whether a partner gets the same number. |
| 7. Diagnostic | 4b, 4d. A trend that changes by group. | Ask for two explanations and one thing that could confuse them. |
| 8. Predictive | 5a. Range against a threshold. | An optional spreadsheet replay with a seasonal baseline. |
| 9. Prescriptive | 5b, 5c, 5d. Campaign memo with a control group, then a discount cap. | Submit the one change that would reverse the recommendation. |
| 10. Agentic AI | 7a, 3b, 3c. Draft, approve, publish. | Resume after a partial write without a duplicate report. |
| 11. Tokonomics | 6e, 6d, 2c, 9b. Test the agent, then brief Finance. | Rotate the business function across teams. |
| 12. Governance | 2e, 7b, 7d, 7c. Guardrail agent, then the Discount Desk. | Ask for a reason on every exception. |
| 13. Capstone prep | 8b, 9a. Trace one number and reconcile the pieces. | Reuse one evaluation pack in Week 14. |
| 14. Executive demonstration | 8a, 8c. Final project, rehearsal and evidence portfolio. | Name the owner, the rollback rule and the expected impact. |

Companion entries 1d, 2d, 2e, 2f, 3d, 4e, 5d, 6d, 6e, 8b, 8c, 9a and 9b are still marked draft in source. Have the topic owner check numbers, readability, external links, dates, and the fit between every Check and submission rubric.

## Research to apply to the Studio

| Reference | What to adopt | How to tell it helped |
|---|---|---|
| [MIT Sloan's The Analytics Edge](https://ocw.mit.edu/courses/15-071-the-analytics-edge-spring-2017/pages/syllabus/) | Connect each analytic method to a decision with operational consequences. In Weeks 4–7, move from control totals to baseline forecast to scenario choice using a common dataset. | A student can explain both the error metric and why the selected decision changes. |
| [Harvard CS50 AI Shopping](https://cs50.harvard.edu/ai/projects/4/shopping/) | Use a confusion matrix and examine both kinds of mistakes. Apply the idea to missed approvals and unnecessary buyer review in Week 13. | Students can justify who pays for each type of error even when accuracy looks high. |
| [Teaching CS50 with AI](https://cs.harvard.edu/malan/publications/V1fp0567-liu.pdf) | Let Desk Tutor respond with a cited hint or ask for the student's reasoning. Test if it gives away graded work, invents a citation, or answers beyond the source. | A TA reviews the same fictional questions across shortlisted models and records citation accuracy, hint quality and appropriate abstention. |
| [Stanford CS 329S](https://stanford-cs329s.github.io/) | Give the capstone a post-launch check covering monitoring, human ownership and changing data. Use the idea with the business course's existing technical level. | Each team can say when to pause the workflow and who makes that decision. |
| [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework) | Give Weeks 10–14 a one-page record of purpose, risks, evidence, responsible person and action on failure. | Students connect each failure mode to a test, a policy boundary or a named reviewer. |

For the Week 10 retry exercise, ask pairs to mark the last step with independent evidence, then describe what they would do if the draft lookup returned zero or two results. Finish by asking how they would know whether a timed-out delivery reached the recipient. Compare this with the provider's documented recovery options. [Make error handling](https://help.make.com/Overview-of-error-handling)

## Tool inventory and decisions

| Tool or platform | Where it fits today | Decision and trade-off |
|---|---|---|
| Studio practice, browser charts and deterministic cases | Lessons, prompt examples, forecast, simulator, objective case checks | Keep these as the default accessible path. Extend them before adding another required platform. |
| Excel or Google Sheets, plus Docs and Forms | Tabular checks, source rows, policy sheets, intake and reports | Keep interchangeable where the objective is analysis. Publish a CSV and starter formula guide. Teach how to inspect a reference and reconcile numbers. |
| Tableau and Tableau Public | Visualization labs, examples and the regional capstone | Keep Tableau for the instructor's workflow. Use fictional or approved public data for public publishing. Supply an annotated example and an accessible data-table route. [Tableau Public FAQ](https://help.tableau.com/current/pro/desktop/en-us/public_faq.htm) |
| Make | Reporting and agent workflow demonstrations | Keep one supported Make walkthrough with a fixture, a failure case and a manual replay path. A web automation tool should earn its place by helping students reason about workflow behavior. |
| Python and scikit-learn | Optional extension suggested by the official curriculum | Pilot one short Week 8 notebook with plain CSV, a time-ordered split and a baseline. Ship spreadsheet instructions too. [TimeSeriesSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html) |
| Google Colab or JupyterLite | Possible ways to deliver the notebook | Pilot one. Colab is easy to share and its managed resources have limits. JupyterLite runs in the browser and needs testing with the specific package set and devices. [Colab FAQ](https://research.google.com/colaboratory/faq.html) · [Project Jupyter](https://blog.jupyter.org/posts/2026/jupyterlite-officially-joins-project-jupyter/) |
| OpenRefine and DuckDB-Wasm | Possible short extensions for data quality or SQL | Keep optional. OpenRefine shows how clustering helps clean inconsistent labels. DuckDB-Wasm could support a later browser SQL lab. Pick one only after students can complete the base control-total task. [OpenRefine](https://openrefine.org/docs/manual/cellediting) · [DuckDB-Wasm](https://duckdb.org/docs/clients/wasm/overview) |
| Canvas and SharePoint or Drive links | Enrollment announcements, course resources, student artifact sharing and CSV grade transfer | During the pilot, confirm permissions with a student test account and preview the CSV. Evaluate LTI 1.3 grade services after the institutional integration owner and scopes are agreed. [Canvas grading services](https://developerdocs.instructure.com/services/canvas/external-tools/lti/file.assignment_tools) |
| Browser AI providers, Ollama and Claude-hosted previews | Student BYOK, local demo and scripted fallback | Review PR #8. Keep equivalent no-key activities and verify actual provider accessibility and JSON responses. Put the provider and model in activity results when relevant. |
| Server model adapters, mock provider, retrieval and grader | Course-managed AI, tutor and AI suggestions | Evaluate with fictional items before sending student work. Use structured evidence with source identifiers. Enforce course policy and budgets for shared AI, and keep staff review. |
| PWA and web push | Optional install and reminders | Test service-worker updates and revoke-device flows. Keep an in-classroom inbox for the same notice. |
| Node and Express, SQLite and libSQL | Live classroom and durable records. Memory store supports rehearsals. | Keep the classroom stack for a pilot. Run staged restore and compare realistic database reads and save behavior. Validate locks across a deployment. |
| Cloud Run, Render and Turso | Candidate hosting and managed database | Choose one after approval and a measured staging test. Confirm region, secrets, backup window, costs and operating owner. |
| Firestore, BigQuery, API and MCP scaffolding, Terraform and Cloud Build | Separate backend capabilities and infrastructure | Keep out of the pilot critical path unless a named course requirement needs them. Inventory access and deployment separately. |
| Docker, GitHub Actions, synthetic seed and rehearsal scripts, grading CLI | Reproducible build, role flow tests, backup drills, benchmarking and offline lab grading | Use CI source/artifact consistency, authenticated browser journeys and operational alerts for failures. Confirm all paths use the same rubric version on one fictional case. |
| External citations, product demos and course links | Supplemental reading, videos and references in the companion and blueprint | Treat these as reference material. Assign a content owner to verify availability, permissions, accessibility, and whether any link is inadvertently required to finish an activity. |

## AI features to build in order

1. **Tutor evaluation before tutor expansion.** Create a small staff-owned evaluation set with known citations, insufficient-evidence turns, bad arithmetic and requests for a graded answer. Store synthetic fixtures in version control. Gate any retrieval or prompt change on the same cases.
2. **Evidence comparison in the existing Prompt Lab.** Let students compare two outputs on identical source rows and see a claim checklist. Include a precomputed path. Grade the student's verification and final choice.
3. **Structured feedback for student revision.** Give the student one rubric-mapped question and one next action, with the supporting sentence from their own work. Keep grades with the teaching team.
4. **Capstone simulation with a decision log.** Run normal, edge, missing-data and handoff cases. Let the TA inspect the expected outcome, model proposal, human decision and reason. Keep all real-world actions outside the exercise.
5. **Model capability labels and course-managed access.** Separate tested text, JSON and context behavior. Approve data destinations, budgets and a manual path before wiring more endpoints into graded interactions.

## Suggested sequence

- **Before pilot:** review #7 and #8, complete the course setup rehearsal, agree on grading and data rules, approve the 14-week map, and run a keyboard and phone walkthrough from a Canvas link to released feedback.
- **During a one-section pilot:** measure successful joins and submissions, staff review time, bad tutor citations and repeated support requests. Review a sample of artifacts rather than using XP or reading time as learning outcomes.
- **After the pilot:** ship one improvement each to tutor evaluation, staff payloads and curriculum. Expand the tool set when a measured course gap warrants it.

This audit did not rerun every page in a physical browser, review all external link destinations, use live student records or verify any vendor account.
