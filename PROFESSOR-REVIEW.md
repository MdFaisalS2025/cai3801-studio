# Before the pilot: what Dr. Uddin needs to review

Each item needs a decision or a sign-off. None of them blocks a demo, but all of them should be settled before students use the lab for credit.

## 1. Rubric and grading

- [ ] **Point split.** Each step keeps its points: Check the data 10, Forecast 20, Set the cap 30, Supervise the agent 20, Write the memo 15, File the case 5. Of the 100, 69 are scored by script and 31 by the instructor (Q4 8, Q7 10, memo 8, reflection 5). Approve or change it.
- [ ] **Typical-month tolerance.** The script accepts a typical month within 40% or $300 of the model's forecast, because Tableau's exponential smoothing can differ from ours. Too loose or too tight?
- [ ] **MASE check.** Any value between 0 and 3 earns the points; the script can't see the student's workbook. Keep it, or grade MASE by hand?
- [ ] **Agent score.** 20 points pro-rated by how many of the 11 decisions match the policy. Should missing a trap cost more than missing a routine request?
- [ ] **Late and practice files.** The script flags them; it doesn't deduct. Decide the penalty.
- [ ] **How grades get to Canvas.** Nothing posts automatically. Enter totals in SpeedGrader, or import the edited gradebook CSV.

## 2. Case design

- [ ] **Second product in New York and California.** For both states the worst sub-categories are Tables and Bookcases, and Bookcases already breaks even at the 80% cap. The lab reports that as the answer (80%, meaning "no cap needed"). Is that the lesson you want, or should those states use a different second product?
- [ ] **Variants.** Each student gets one of five request variants for their state (different order, amounts, reps and trap wording), fixed by name. The policy answers and the practice agent's mistakes are the same in every variant, and the tests check this. Approve or turn variants off (everyone gets variant 0).
- [ ] **Name-based state assignment** uses the same letter ranges as Lab 2 (A–F Ohio, G–L Pennsylvania, M–R New York, S–Z California). Confirm.

## 3. Claims in the Companion

The Companion's **Source Notes** page lists every factual claim and its status.

- [x] **Deck figures checked online (1 December 2026).** Confirmed: McKinsey 88% and 79% (a 2026 edition now reports 89%), Moffatt v. Air Canada, PwC 38% and 20%, Klarna (two-thirds of chats, work of 700 agents), OpenAI deep research 26.6%, Gartner's 40% of agentic AI projects cancelled by 2027, BetterUp and Stanford's workslop figures (40%, about two hours), Lightcast's 28% and about $18,000.
- [ ] **Corrected; please confirm.** Visa: the deck says $33 billion; Visa's own releases say about $40 billion blocked in FY2023 (the reading now says $40 billion). USPS: no public source found for "98%" or "841,260,847 images in FY2025" (the reading now says "millions of images a day"). Lightcast: the report says "over half" of AI-skill postings are outside IT, not 51% (this is on the Canvas home page).
- [ ] **NYC budget example.** The course calls $109,104,788,703 the real adopted FY2025 budget. The City's published adopted budget is $112,431,582,240 (NYC Comptroller). The reading now says "the adopted version alone sums to $109,104,788,703", which is true of the file. The Canvas home page still says it is "what New York City actually budgeted".
- [ ] **"Instructor to confirm"** (3 claims): the NYC $218 billion example, the 20-point "accuracy and verification" rubric line, and the grade weights and milestone weeks.
- [ ] **HarborMart** is labelled as a teaching example, not a real company. Confirm it's fictional in the deck.
- [ ] **Provider terms** ("free-tier prompts may be used to improve products"). Recheck each term.
- [x] Dataset numbers (Superstore totals, the Texas example, Furniture and Technology figures, the "Sales N/A" amount) were recomputed from `superstore_sales_processed.csv`.

No citations or videos were invented. Every recording link points to an existing lecture recording in the Canvas course.

## 4. Links and access

- [ ] **Recording links are personal SharePoint/Stream links.** They open only for signed-in USF users. If the site is public, the links are visible but the videos stay protected. Confirm you're comfortable listing them, or swap in Canvas module links.
- [ ] **Canvas file links** point to course 2065356. Update them for a new term's course shell.
- [ ] **Class Tableau views.** `config.js` ships with two example views by other Tableau Public authors, clearly labelled as examples. Publish the class workbook and replace them.
- [ ] **Discount Guardrail Google Sheet.** Not set. Share a view-only copy and add the link to `config.js`.
- [ ] **Make scenario.** Currently the generic sign-in page. Add the class scenario link if there is one.

## 5. Hosting and privacy

- [ ] **Where to host.** GitHub Pages is free and public. The site contains only the practice dataset and course readings; no student data is ever sent to it. Confirm the readings can be public, or host on USF web space.
- [ ] **Canvas iframe.** Test that USF Canvas keeps the iframe when the assignment is saved. If it's stripped, post a link instead.
- [ ] **The tutor.** On the hosted site it only searches the readings. The Claude-powered tutor and agent run only in the claude.ai preview.

## 6. Pilot

- [ ] Choose a section and a week (Week 12 fits the Agentic AI module).
- [ ] Have a TA run one full case per state and grade it with the script.
- [ ] After the pilot, compare the class report's mistake counts with what you saw in the Q4/Q7 answers.

## 7. Canvas check, 29 November 2026

The Studio readings were compared with every module, assignment, lab document and announcement in the Canvas course. Readings now follow Canvas, with these open questions:

- [ ] **Lab states disagree in Canvas.** The Predictive and Prescriptive lab assigns M to R New York and S to Z California. The Discount Guardrail Agent lab document says M to R Illinois and S to Z Florida, and says it is "the same as Lab 2". The Studio and the Discount Desk use New York and California. Which is right?
- [ ] **Dashboard filters.** Reading 5.4 said the State filter applies to the KPIs, Segments and What-If. The dashboard lab says the KPI cards only. The reading now follows the lab.
- [ ] **Guardrail decisions.** Reading 12.4 said "approve, counter or escalate". The lab's rule book uses APPROVED, ESCALATE (offer the cap today) and NO POLICY. The reading now follows the rule book.
- [ ] **Evidence portfolio.** The Week 14 page now asks for a short decision log and pilot plan with the final project, and pulls in results from Weeks 6 and 11. It adds no points and doesn't change the rubric. Confirm it fits the Final Project instructions in Canvas.
- [ ] **Final project.** Reading 14.1 now describes Part 1 (regional dashboard, control total $2,297,201) and Part 2 (Pricing Desk agent, minimum price increase). The old "reconciliation checkpoint in Week 13" milestone wasn't in the Fall Canvas; Week 13 now has a checkpoint, as the Spring 2027 guide asks. Confirm the milestones.
- [ ] **New readings to review:** 7.2 Segments and KPI Cards (from the descriptive lab's Parts 3 and 4) and 12.3 Build the Guardrail Agent in Make (from the final weekly lab).
- [ ] **Spring 2027 readings to review:** 4.2 Prove Your Tools Work, 6.2 One Name, One Number (metric contracts), 9.3 Did the Campaign Work? (control groups), 11.4 Read the Run Log, 13.1 Trace One Number and 14.2 Rehearse, Then Check the Files. All figures in them are made up for practice, and the readings are marked Draft.
- [ ] **"Make the call" cases.** Nine readings now include a short decision: the student commits, sees an AI suggestion, then makes a final call. Seven AI suggestions are wrong and two are right, on purpose. The cases use course numbers or are clearly hypothetical; check that each answer matches how you teach it.

## 8. Grading changes, 30 November 2026

- [ ] **Discount Desk grade in the classroom.** It now uses the lab's own 100-point rubric, the same one the bulk grader uses: 69 automatic points recomputed on the server, plus 31 judgment points the TA scores (question 4: 8, question 7: 10, memo quality: 8, reflection: 5). Confirm these weights.
- [ ] **TA sections.** A TA with assigned sections now sees and grades only those sections; a TA with none covers the whole class. Confirm this is the rule you want.

## 9. Weekly practice sets, 1 December 2026

- [ ] **Practice sets replace the one-question quick check.** Each week now has 5 to 8 mixed items (multiple choice, select all, fill in the blank, match, order, spot the error, make the call, write a prompt), about 10 minutes, with feedback on every try. Finishing the set still counts as the week's Check step for participation. The items are in `studio-lessons.js`; please read them for accuracy and tone, especially the numbers, which come from the readings and the Canvas lab documents.
- [ ] **Prompt Library templates** (10, by week) are examples written by the course team. Confirm they match how you teach prompting.
