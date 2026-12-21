# Studio interface redesign

Screens come from the classroom server with the fictional seed term (`node scripts/seed-term.mjs --week 7`).
`before/` is the branch this work starts from (claude/classroom-integration, f3e1a18). `after/` is this branch.

## What each role does, before and after

| Role | Main task | Before | After |
|---|---|---|---|
| Student | Find this week and the next step | Home hero had no task. The week sat at the bottom of a long page | Home opens on "Week 7 of 14", four step states and one next-step button |
| Student | Reach the current assignment | 3 taps and about 1,600 px of scrolling | 1 action when it is next, 2 otherwise (week page, then Open) |
| Student | Read released feedback | 3 taps and about 2,500 px of scrolling | 1 action: "Read your feedback" opens Grades with the newest feedback first |
| Student | Know what was submitted | XP chips only | Each step shows Not started, Draft saved, Submitted, In review or Feedback ready, from the server |
| Student | Catch up after a missed week | No path | "Catch up" lists up to 3 earlier weeks with a Resume button each |
| Student | Phone menu | House icon labelled "Minimize" | "Menu" button with a label, focus kept inside, Escape closes, page behind is inert |
| TA | Review a submission by keyboard | Focus fell to the page after each action. About 11 Tabs to the scores | Enter on a student moves focus to the review panel. 3 Tabs to the first score. Focus returns to the panel after approving |
| TA | Find assigned students | Under Overview | "Grading queue" and "My students" lead the menu |
| Professor | Sign off a TA's grade | 4+ actions on two pages, and the work was not visible while signing | Home shows "N awaiting sign-off". 2 actions: open, then "Sign off and release" next to the work |
| Professor | Set due dates | Hard coded and shifted by a day | Course plan has a date per week. Students see a date only when one is set |

## Accessibility checks

- axe-core (WCAG 2.0, 2.1 and 2.2 A and AA rules): 0 violations on student Home and the week page at 375 px and 1280 px, Grades at 375 px, the TA queue at 375 px and 1280 px, and the professor overview.
- Reflow: no horizontal scroll at 320 px on Home or the week page.
- Keyboard: skip link, visible focus, the phone menu traps focus and closes on Escape, a closed menu is `inert`, the queue panel takes focus after each action, score errors set `aria-invalid` and move focus to the field.
- Status messages go to one polite live region. Each page has its own title, such as "Week 7 · CAI 3801 Studio".
- Reduced motion turns off the celebration animations.

## Remaining gaps

- Not tested with a screen reader or on a real phone.
- The roster page is very long on a phone.
- Announcements appear only in the bell.
- The Check step still counts as done after one wrong answer, which keeps existing progress the same.
- The companion iframe, the login error state and the bell panel need their own accessibility pass.
