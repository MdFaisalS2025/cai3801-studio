# How the course is designed

The research behind the weekly lessons, what other AI courses do, and how the pieces of the Studio
connect. Written 1 December 2026 for the team taking over content and features.

## What the research says

| Finding | What it means here |
|---|---|
| **Retrieval practice works.** Classroom quizzing improves learning by about half a standard deviation, and it still helps when students get answers wrong, as long as they see feedback ([meta-analysis summary](https://pmc.ncbi.nlm.nih.gov/articles/PMC10950551); [CMU](https://www.cmu.edu/teaching/resources/instructionalstrategies/activelearningstrategies/retrievalpractice/)). | Every week has a short practice set after the reading, with feedback on every item, right or wrong. |
| **Spacing and mixing topics help** (spaced g ≈ 0.74 in one meta-analysis; interleaving g ≈ 0.42, with a lot of variation) ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6973304); [caveats](https://doi.org/10.1007/s42087-023-00383-1)). | Items a student missed come back as a warm-up in later weeks, mixed with other topics. |
| **Worked examples help novices, then fade** (math meta-analysis g ≈ 0.48; the benefit drops as skill grows) ([Educational Psychology Review](https://link.springer.com/content/pdf/10.1007/s10648-023-09745-1.pdf)). | Each set starts easier (recognize, match) and ends harder (decide, write a prompt). The App Builder and Prompt Lab show an example first. |
| **Partly-filled and reordering exercises are efficient** (faded Parsons problems taught programming patterns well in a 237-student study) ([Berkeley](https://acelab.berkeley.edu/wp-content/papercite-data/pdf/parsons-chi2021.pdf); [review](https://acris.aalto.fi/ws/portalfiles/portal/131069230/Parsons_Problems_and_Beyond_-_Systematic_Literature_Review_and_Empirical_Study_Designs_.pdf)). | "Put the steps in order" and "fill in the blank" items for Tableau and Make procedures. |
| **Unrestricted AI can hurt learning; a guardrailed tutor didn't** (Bastani et al., PNAS 2025: a ChatGPT-like tool lowered later exam scores by 17%; a tutor that gives hints did not) ([PNAS via RePEc](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html); [Wharton](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education)). | Students commit their own answer before seeing what the AI says ("Make the call"). The tutor gives hints, not answers. |
| **A structured AI tutor beat an active-learning class in one trial** (Harvard physics, N = 194; the tutor gave one step at a time and had the solutions) ([Scientific Reports, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/)). | The tutor is grounded in the course readings and explains one step at a time. |
| **Students avoid a tutor that only asks questions** (Khanmigo studies: many stopped using it when it wouldn't answer) ([MindShift](https://www.kqed.org/mindshift/66662/students-didnt-get-answers-from-khanmigo-they-didnt-want-its-questions-either)). | Hints appear after a wrong try, where they are wanted, not before. |
| **Gamification raises engagement, with side effects** (streaks and leaderboards can cause pressure; effects on learning are understudied) ([review](https://informahealthcare.com/doi/full/10.1080/09588221.2021.1933540); [case study](https://arxiv.org/pdf/2203.16175.pdf)). | XP, streaks and badges stay, but there is no public leaderboard, and XP is never a grade. |

## What other AI courses do

| Course | Format | What we took |
|---|---|---|
| [Elements of AI](https://course.elementsofai.com/) (Helsinki) | Chapters of short sections, each ending in an auto-graded exercise | Every reading section has a check; progress is "x of y exercises". |
| [Google AI Essentials](https://grow.google/ai-essentials) | 5 modules, 20+ hands-on activities in workplace scenarios | Every exercise is a business situation, not a definition to recite. |
| [Generative AI for Everyone](https://learn.deeplearning.ai/courses/generative-ai-for-everyone) (DeepLearning.AI) | Short videos, quizzes, a few code examples, no coding needed | Short items, no coding; labs use point-and-click tools. |
| [AI Fluency](https://www.anthropic.com/ai-fluency) (Anthropic, with Ringling and UCC) | The 4D framework: Delegation, Description, Discernment, Diligence | Each week's practice covers at least one: when to use AI, how to prompt it, how to check it, how to use it responsibly. |
| [Prompt Engineering Interactive Tutorial](https://github.com/anthropics/prompt-eng-interactive-tutorial) (Anthropic) | 9 chapters, each a lesson plus exercises: clear and direct, roles, separating data from instructions, output format, step by step, avoiding hallucinations | The prompt parts the Studio checks (Task, Context, References, Format, Rules) and the Prompt Library templates. |
| [Brilliant](https://brilliant.org/ai/) | ~15-minute lessons built from interactive problems; hints when stuck, then the same idea in a new setting | Each weekly set is about 10 minutes, with feedback on every try and a second try. |
| [Wharton Interactive](https://interactive.wharton.upenn.edu/teaching-with-ai) (Mollick) | AI-powered business simulations and role-play | The client-meeting role play, the Discount Desk lab and "Make the call" decisions. |
| [Day of AI](https://openlearning.mit.edu/news/day-ai-teaches-k-12-students-about-artificial-intelligence-mit-way) (MIT RAISE) | Free 30 to 60 minute activities where students build something small | The App Builder: build a small app, then test it. |
| Stanford's course (the reference Dr. Uddin asked the team to explore; screenshots still to be shared) | As described in the team's notes: students build apps with a code agent and explain their reasoning. Not confirmed from a public page. | The App Builder's test lights and the two "explain" questions. |

## Teaching business prediction in CAI 3801

USF lists CAI 3801, *Artificial Intelligence and Analytics for Organizations*, as a three-credit Muma College of Business course. Students summarize business data, visualize patterns and apply predictive methods across functions. The catalog gives Excel, Tableau and Python as example tools. The Studio's 14-week sequence is the project team's implementation. The professor's section syllabus determines assignments and grades. [USF course inventory](https://cloud.usf.edu/academic-programs/details/prefix/CAI/code/3801)

| Teaching decision | Where students do it | University example |
|---|---|---|
| Compare a prediction to a simple rule on the same evidence. | Week 8 introduces the naive forecast. In Week 11 the student compares an assistant to the existing purchasing shortcut. | MIT Sloan's *The Analytics Edge* builds a baseline before evaluating an election forecast. [MIT recitation](https://ocw.mit.edu/courses/15-071-the-analytics-edge-spring-2017/pages/logistic-regression/election-forecasting-predicting-the-winner-before-any-votes-are-cast-recitation/video-3-a-sophisticated-baseline-method/) |
| Count mistakes separately for the cases that need intervention. | Week 11 asks whether a buyer should pilot an assistant when missed approvals are rare and reviews take staff time. | Harvard CS50 AI's Shopping project measures sensitivity and specificity on customer data. [Harvard project](https://cs50.harvard.edu/ai/projects/4/shopping/) |

**Hands-on version (item `approval-tests`).** Before the counts are given, students sort eight orders by the policy, count each agent version's missed approvals and unnecessary reviews, choose one to pilot, find the shared cause of the failures, and advise the buyer. Both versions score 6 of 8, so accuracy can't settle it. The 100-order question that follows is the fresh case. Checks are fixed rules; the TA reads the written advice.

**Same thread in Weeks 11 and 14.** The Week 11 ledger (`cost-ledger`) prices three of the Week 6 context setups per usable answer, with a person's checking time included. The Week 14 evidence portfolio brings forward the student's Week 6 and 11 results and adds a decision log and a pilot plan to the final submission. The Week 14 rubric is unchanged. All figures and agent results are synthetic, and no AI key is needed.

**Ten-minute Week 11 discussion.** Students make the purchasing decision individually in Check, then compare with the simulated assistant's advice. In pairs, draw four boxes for required versus routine approvals and flagged versus cleared orders. Fill them with 4, 1, 6 and 89 in the corresponding cells. The TA asks each pair to point to one missed approval and one unnecessary review on its diagram. The professor then reduces the buyer's capacity to six reviews and asks which evidence the team needs before selecting four flags to defer. For an exit ticket, each student writes a pilot condition and names a measurement that could change their recommendation. The exercise uses fictional counts and works without a model account.

## Gap analysis: judging a model on data it never saw (Week 8, "Hold back a year")

Written 20 December 2026. Three kinds of evidence, kept apart:

**(a) What the published course goals say.** The USF catalog says CAI 3801 teaches AI concepts and machine learning methods, applied to business data with spreadsheet, visualization and programming tools. It also teaches data summarization and predictive techniques for decision-making, in marketing, finance, operations and HR. The catalog page lists no formal learning outcomes. [USF course inventory](https://cloud.usf.edu/academic-programs/details/prefix/CAI/code/3801)

**(b) What peer courses cover.**

| Course | Where it checks a model on data the model did not learn from |
|---|---|
| MIT Sloan, *The Analytics Edge* (15.071, OCW Spring 2017) | Each predictive unit splits training and test data and compares the model with a simple baseline: [Validating the Model](https://ocw.mit.edu/courses/15-071-the-analytics-edge-spring-2017/pages/logistic-regression/the-framingham-heart-study-evaluating-risk-factors-to-save-lives/video-4-validating-the-model/), [Test Set Predictions](https://ocw.mit.edu/courses/15-071-the-analytics-edge-spring-2017/pages/logistic-regression/election-forecasting-predicting-the-winner-before-any-votes-are-cast-recitation/video-5-test-set-predictions/). Units listed in the [unit index](https://ocw.mit.edu/courses/15-071-the-analytics-edge-spring-2017/pages/unit-index). |
| Harvard CS50's Introduction to AI with Python | Lecture 4 (Learning) covers overfitting, training and test sets, holdout and k-fold cross-validation ([notes](https://cs50.harvard.edu/ai/notes/4/)). The [Shopping project](https://cs50.harvard.edu/ai/projects/4/shopping/) tests a classifier on held-out sessions and reports sensitivity and specificity. |
| Hyndman and Athanasopoulos, *Forecasting: Principles and Practice* (3rd ed.) | Section 5.8 says forecast accuracy can only be judged on a test set that was not used to fit the model, and that a model with enough parameters can always fit the past perfectly ([FPP3 5.8](https://otexts.com/fpp3/accuracy.html)). MASE comes from Hyndman and Koehler, "Another look at measures of forecast accuracy", *International Journal of Forecasting* 22(4), 679 to 688, 2006, [doi:10.1016/j.ijforecast.2006.03.001](https://doi.org/10.1016/j.ijforecast.2006.03.001). |

**(c) Choices our team made.** The 14 weeks use Tableau, Make and an AI model instead of Python. Prediction appears once as a model students build: the Week 8 Tableau forecast. Students read its MASE in Describe Forecast. Tableau chooses its smoothing to minimize within-sample one-step-ahead errors ([Tableau help](https://help.tableau.com/current/pro/desktop/en-us/forecast_describe.htm)), and no week asked students to hold data back. Week 11 already covers base rates and counting the two kinds of mistake (see above). Week 9 already covers testing a what-if with a pilot. Optimization (Analytics Edge Units 8 and 9, CS50 Lecture 3) is also missing, but the course's prescriptive week works through a single what-if parameter.

**Why this gap first.** The catalog promises machine learning and predictive techniques for decisions. Both peer courses treat "test on data the model did not see" as the first rule of evaluating any model. It was the one rule the Studio never taught. It is also the mistake with the most direct business cost: a model or vendor claim judged on the data it learned from looks better than it will perform. Students will meet that claim in every AI purchase they review. Optimization is a larger gap in topics, but it needs a solver and new tools; this gap fits the existing Week 8 forecast and needs no new software.

**What we built.** Item 8 of the Week 8 practice set (Check step), id `holdout`. Dana Reyes must pick the forecast purchasing will order stock from. A vendor's 36-adjustment model has an average error of $550 on the months it learned from, against $6,500 for Tableau's model. On the held-back year it is $14,200 against $6,900, and the naive "same month last year" guess is $9,800. The figures are synthetic and labeled; the $48,000 monthly sales scale matches the course dataset ($2,297,201 over 48 months).

- **Learning objective (shown in the item):** choose between two forecasts by their error on months they never saw, and compute that error as a ratio to a naive guess. Measured two ways: the student types the ratio (1.45, within 0.05; two tries) and makes the final call (Model A).
- **The plausible wrong answer:** Model B, which the scripted AI recommends. After the decision, "Why the tempting answer is wrong" explains why a smart student picks it (smaller error is usually better, and it is the only column a sales deck shows) and why it fails (36 adjustments for 36 months memorize one-time spikes).
- **TA debrief:** a "TA debrief" panel opens after the student decides: what to look for, four common errors and three discussion questions. The same panel is the TA's script for a five-minute section discussion: ask for a show of hands on the first call, then ask a pair who changed their mind to explain the 2017 column.
- **No AI key needed.** The "AI suggests" step is scripted text in the item; the ratio check and all feedback run in the browser.
- **Accessible.** The evidence is a real table with a caption, column headers and row headers, inside a scrollable region that a keyboard can reach. The ratio field has a visible label and hint, and Enter checks it. After each step, focus moves to the next control. Right and wrong are stated in words, not color alone. Checked at 375 px wide.
- **Tests:** `tests/lessons.test.js` checks unique item ids, that every gap-analysis activity has an objective, a labeled synthetic table, a worked number, the tempting-answer text and a debrief with two or three questions. It also checks the answer key against the table (B's ratio is 1.45, A's is 0.70, "about 12 times" matches $6,500 over $550) and the item's place in Week 8.

## The weekly format

Every week has the same four steps, in order (meeting of 28 November: "read before the assignment"):

1. **Read.** One reading of 5 to 8 minutes, with a definition, short sections, a concept check and a
   "Make the call" decision. The timer and participation points track it.
2. **Check: the practice set.** 6 to 8 mixed items, about 10 minutes:
   multiple choice, select all that apply, fill in the blank, match the pairs, put the steps in order,
   spot the error, make the call (decide before you see the AI), and write a prompt.
   Two tries on most items, feedback every time. Anything missed comes back later as a warm-up.
3. **Apply.** The week's assignment or lab, in the real tool (Tableau, Make, Google Sheets), with an
   answer check where one exists.
4. **Reflect.** Two or three sentences in the student's own words, no AI.

Each item is tagged with the one competency it builds, from the fifteen in `core/competencies.js`. Students see them
as eight skill lines; staff see all fifteen. In "make the call" items the AI is right 10 times out of 23, so agreeing
or disagreeing by habit doesn't work.

## How the pieces connect

```
Reading ──► Practice set ──► Apply (assignment / lab)
   ▲            │  ▲               │
   │            │  └── missed items come back as warm-ups in later weeks
   │            ▼
   │     "Use it" links: Prompt Lab task · App Builder project · Tool Trainer · Prompt Library
   │            │
   └── every tool links back: "From Week N" ──► the week's reading and practice
                ▼
        Prompt Library: course templates by week + every prompt the student saved
        (from practice sets, Prompt Lab and App Builder) ──► reuse in Prompt Lab / App Builder
```

- A prompt written in a practice set can be saved to the Prompt Library and opened in the Prompt Lab or
  the App Builder with one click.
- The Prompt Lab and the App Builder have a "Save to my library" button.
- Each tool says which week it belongs to and links back to that week.
- My activity shows how many missed items are waiting for review.

## Adding or changing content

Each week has a folder, `content/weeks/NN`: `week.js` (lesson, Dana's message, skill lines), `items.js` (practice set)
and `moves.js` (weekly moves, class activity and hints). `content/index.js` explains the fields. Item kinds are listed at
the top of `studio-lessons.js`, which also holds the Prompt Library templates. After editing: `node build-site.js`, then
`node --test tests/*.test.js` checks every item is well formed.

- An item's `id` is permanent. Saved answers follow it.
- Raise `v` when the wording or the key changes.
- The items and their keys are public. They suit low-stakes practice; private questions belong in the question bank.

## First-time student walkthrough (4 December 2026)

A brand-new student joined a fresh classroom through the class-code link, with no AI key, in Week 1.
What they hit, and what changed:

| Found | Fixed |
|---|---|
| The Week 1 assignment said "Classify five business systems" but never named them; 11 of 14 weekly assignments had a title and nothing else. | Every week now opens with a brief from a recurring character, and every assignment lists its steps and what to submit. |
| Opening the reading marked "Read" as done before reading anything. | "Read" is done after 2 active minutes on the week's reading. |
| An empty join form complained about the last question first. | Errors come top to bottom, and the cursor goes to the field to fix. |
| A "Quick review" quizzed Week 1 material before Week 1 was read; next-step tips pointed a Week 1 student at Week 7. | Review starts once there is a past week; tips stay within weeks reached. |
| The sidebar always said "Fall 2026". | It shows the class's own term. |
| The sign-in page logged a 401 error for every visitor; every page tried to reach Ollama on localhost, which on a hosted site can trigger a browser "local network access" prompt. | A quiet sign-in check; Ollama is only tried when the page itself is on localhost. |
| Two "Next" buttons in the reader; "Answer" and "Submit" on steps not yet started; a crowded top bar on phones. | One "Next"; "Start" and "Open"; a one-line bar on phones. |
| Anthropic's key page moved; one blueprint reference pointed at a dead page with the wrong volume. | Both updated (the reference was checked against Crossref). |

Checked and fine: 141 links (the rest are bot-blocked sites, sign-in pages or API bases, not broken
links), security headers, an HttpOnly session cookie, the CSRF and cross-site guards, path traversal,
login rate limiting, and labels on every visible button and field.

## Notifications: what the research says, and the rules we chose

| Finding | Source | Rule in the Studio |
|---|---|---|
| Generic reminders to college students mostly do nothing; several large trials found no effect on grades or completion. | [NBER w26059](https://www.nber.org/papers/w26059), [NBER w25036](https://www.nber.org/papers/w25036) | Every reminder names one real thing: which week, how many steps are left, what is next, and a button that opens it. |
| Too many notifications drive people away; many users say 6 to 10 a week is enough to make them stop using an app. | [Statista](https://www.statista.com/statistics/826768/volume-push-notifications-prompt-smartphone-users-stop-using-app/) | Dot sends at most one a day and four a week. Quiet hours by default. |
| Duolingo found that the same message sent again loses its pull, and wins it back after a rest. | [Yancey and Settles, KDD 2020](https://research.duolingo.com/papers/yancey.kdd20.pdf) | Several wordings per reminder, rotated so none repeats within the last three. |
| Asking students to plan when they will do the work raised MOOC completion in one study; results elsewhere are mixed. | [Yeomans and Reich, LAK 2017](https://doi.org/10.1145/3027385.3027416) | Early in the week Dot asks "which day will you practice?" and reminds on that day only. |
| Web push works on iPhone only from the home screen, iOS 16.4+, after the person taps to allow it. | [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) | Push is opt-in from a button, with the steps shown on iPhone. The bell works with no push at all. |

Fun, but never guilt: Dot is playful by default and the student can switch to plain wording. Push
messages stay generic (no grades, no names), because lock screens are public.

## Modern tools and how the Studio uses them

| What strong courses use now | Evidence | In the Studio |
|---|---|---|
| **Learning by teaching** (teachable agents; LLM "protégés" that make mistakes on purpose) | Students who taught an agent worked harder and learned more, most for lower achievers ([Stanford, Betty's Brain](https://purl.stanford.edu/zm369yx3532)); students who diagnosed an erring LLM gained 0.72 points on a 6-point scale, preliminary ([BEA 2025](https://aclanthology.org/2025.bea-1.19)). | **Dot got it wrong**: one item a week where Dot explains the idea with one mistake; the student finds it and sets Dot straight in their own words. Works without an AI key. |
| **Story and a recurring character** (Duolingo characters, Wharton and HBS simulations) | AI simulations and role-play now run through HBS core courses ([report](https://completeaitraining.com/news/harvard-business-school-expands-ai-tools-and-simulations/)); [Wharton Interactive](https://interactive.wharton.upenn.edu/teaching-with-ai). | **The Superstore case file**: each week is a brief from Dana Reyes, VP of Sales at the fictional retailer in the dataset, from your first week to a region of your own. The client-meeting role play and the Discount Desk lab continue the story. |
| **Study modes that guide instead of answer** | [ChatGPT Study mode, Gemini Guided Learning, Claude learning modes](https://pearson.com/international-schools/international-schools-blog/2026/02/what-is-gemini_s-guided-learning-and-chatgpts-study-mode-.html). | Help has a **Study with AI, your way** section: which tools, and the course rule (learn with them; disclose; never for graded work). The Desk Tutor already gives hints, not answers. |
| **Notebook tools** (audio overviews, flashcards, quizzes from your own sources) | [NotebookLM for students](https://blog.google/technology/google-labs/notebooklm-student-features/); free in Google Workspace for Education. | Recommended in Help for turning a reading into flashcards or a podcast-style overview. |
| **Escape-room and breakout formats** | Engagement gains in small studies; evidence still thin ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC11834819)). | Not built. A good candidate for a Week 7 or Week 14 finale (see ROADMAP). |

## Weekly labs

Each assignment opens with a lab of 3 to 8 short stations (`studio-labs.js`). A station sets a goal, lets the student change something, and shows the result straight away. Hints point at the reasoning instead of giving the answer; after three misses the student can ask for a worked one. After the lab, students do the assignment with their own data in Tableau, Sheets and Make. Labs add no points. The lab record in the submission shows the TA what was done, and where the student looked at the answer.
