# Writing course content

Agreed on 28 November 2026: each team member owns **2 topics** and writes their content. Every
topic must build thinking skills, creativity and communication. AI is the tool we teach with, not
the point of the course.

## The sequence (Dr. Uddin)

| Week | Topic | Readings now | Assignment now | Owner |
|---|---|---|---|---|
| 1 | AI and analytics for business: terms, the difference, the map | 1.1 (draft), 1.2–1.4 | Classify five business systems | |
| 2 | **Prompt Engineering for Business**: system vs user prompts, tests, a change log | 2.1 (draft), 2.2 API key | Prompt Lab: improve one prompt three times, then test it | |
| 3 | **Context Engineering for Business**: what the model reads, tokens, grounding, use in companies | 3.5 (draft), 3.1, 3.2, 3.3 (draft), 3.4 | Build a context pack; compare before and after (the practice set has a no-account version) | |
| 4 | Descriptive analytics with an LLM | 4.1, 4.3 | Control totals, then an AI summary you checked | |
| 5 | Diagnostic analytics: asking why | 4.2 | Descriptive and diagnostic lab | |
| 6 | Predictive analytics: forecasting | 5.1 | Forecast against target | |
| 7 | Prescriptive analytics: what-if | 5.2, 5.3 | Predictive and prescriptive lab | |
| 8 | Building the dashboard (Tableau) | 6.1–6.3 | Guided Tableau lab with an answer check | |
| 9 | **Tokonomics for Business**: cost per usable result, quality floor, telling it to leadership | 6.5 (draft), 6.4 (draft), 4.3 | One-page AI cost brief for Finance | |
| 10 | Automating the workflow (Make): agentic lab 1 | 7.1, 7.2 | Make lab with a check step | |
| 11 | **Agentic AI for Business**: workflow or agent, tools, stop rule, approval | 7.3 | Design brief | |
| 12 | Guardrails and the human gate: agentic lab 2 | 7.4, 7.5 | Discount Desk lab | |
| 13 | Agents across the business: marketing, operations, supply chain, management | 8.1 (draft), 3.4 | Test set for one function's agent | |
| 14 | Final project demo | 9.1 | Agent with a human gate | |

### Proposed topics for owners (from the meeting: 8 to 10 topics, 2 per person)

Put your name next to two topics in the team chat, then fill in the Owner column above.

| Topic | Weeks |
|---|---|
| 1. AI vs analytics for business: the key terms | 1 |
| 2. Generative AI and prompting (system vs user prompts) | 2 |
| 3. Inside LLMs: tokens, temperature, grounding, company use | 3 |
| 4. Descriptive and diagnostic analytics with an LLM | 4, 5 |
| 5. Predictive and prescriptive analytics | 6, 7 |
| 6. Dashboards and storytelling (Tableau) | 8, 9 |
| 7. Automating workflows (Make), workflows vs agents | 10, 11 |
| 8. Guardrails and the human gate | 12 |
| 9. Agents across the business, final project | 13, 14 |

Use the [course review matrix](docs/COURSE-FEATURE-REVIEW.md#complete-curriculum-map) for the companion reading IDs.

"Draft" readings were written to fill gaps in the new order. The topic owner reviews and rewrites
them, then removes `draft:true`.

## What every topic needs

1. **Reading first.** Short (5 to 8 minutes), with one definition, 3 or 4 sections, and 2 check
   questions. Students must read before the assignment. The timer and participation points track
   it.
2. **Test yourself.** The first check question becomes the week's quick check.
3. **The assignment or lab.** Steps in the outside tool, an answer check only a finished piece of
   work can answer, and a link to the work. Set these in the Lesson planner.
4. **Reflection.** One question in the student's own words.
5. **AI rule** for each activity (AI OK, AI tutor OK, AI OK but disclose, No AI), set in the
   Lesson planner.

## The competencies

**Critical thinking, critical design and communication are in every week.** What each week's work must
show is written once, in `core/week-skills.js`. The week page, the assignment and the grading rubric (3
criteria, 5 points each) all read it, so change it there. Week 12 is the Discount Desk lab and keeps the
lab's own points. Every practice set has at least one item for each of the three.

The others are tags for weeks where they fit (the `comps` list in `studio.src.html`):

| Skill | What an assignment can ask |
|---|---|
| Critical thinking | Check a number, find the flaw in an AI answer, defend a judgment. |
| Critical design | Who is the user, what do they decide, sketch before building. |
| Computational thinking | Break a process into steps, spot where to add a check. |
| Systems thinking | Trace how one change ripples through the business. |
| Creativity | Several options, then pick one and say why. |
| Communication | Headline first, one chart per point, say what's uncertain. |

## Choosing tools

A tool can change from semester to semester if it is:

1. **Free**, or less than about $50 for the term (instead of a textbook). Never require payment.
2. **Easy to set up** for non-technical business students.
3. **Used in industry**, so the skill is worth having.

## Where content lives in the code

| What | File | Look for |
|---|---|---|
| Readings and check questions | `companion.html` | `const R={` (one entry per reading) and `const UNITS=[` (order) |
| Weeks and reflections | `studio.src.html` | `const LESSONS=[` |
| Practice items, assignments and mission briefs | `studio-lessons.js` | `LSETS` and `MISSIONS` |
| Default guided-lab steps | `studio.src.html` | `const ACT_DEFAULT=` |
| Prompt Lab tasks | `studio-prompts.js` | `PROMPT_TASKS` |
| The lab | `desk.src.html` | |

After editing, run `node build-site.js` and check the week in the browser. Follow
`CONTRIBUTING.md` for branches and pull requests.
