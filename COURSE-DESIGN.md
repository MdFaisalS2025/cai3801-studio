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

Each item is tagged with the thinking skill it builds (critical, design, computational, systems
thinking, creativity, communication), as the meeting asked.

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

Practice sets, Prompt Library templates and the week each tool belongs to live in
`studio-lessons.js`. Each item is plain data (see the comment at the top of the file). After editing:
`node build-site.js`, then `node --test tests/lessons.test.js` checks every item is well formed.
