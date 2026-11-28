# Working on the Studio together

The team agreed on this on 28 November 2026. It keeps `main` working while several people change
things at once.

## 1. Pick something first

- Choose 2 or 3 features from `ROADMAP.md` and 2 course topics from `CONTENT-GUIDE.md`.
- Post your picks in the TA group chat **before you start**, then put your name next to them in
  those files. That way, two people never build the same thing.

## 2. One branch per person or feature

```
git checkout main
git pull
git checkout -b azimjon/hint-ladder
```

Name the branch `yourname/short-topic`. Never push straight to `main`.

## 3. Stay up to date

Pull `main` into your branch every day or two, so it doesn't drift far behind:

```
git checkout main
git pull
git checkout yourname/topic
git merge main
```

In VS Code, turn on **Settings › Git: Autofetch**. The status bar then shows when `main` has new
commits (the ↓ number next to the branch name).

## 4. Before you open a pull request

```
node build-site.js
cd platform/backend
npm test
cd ../..
node --test tests/core.test.js tests/grader.test.js
```

Everything must pass. Then try your change in the browser with `start-local.ps1` (Windows) or
`start-local.sh` (Mac).

## 5. Pull request and review

- Push your branch, then open a pull request into `main` on GitHub.
- Say what changed and how you tested it. Add a screenshot for anything visible.
- One teammate reviews it. One person merges, every few days, so merges don't collide.

## Rules that never bend

- The repository is public. Never commit student data, API keys, `.env` files or anything under
  `platform/backend/data/`.
- AI keys stay in each person's browser. Don't add code that sends a key to our server.
- Everything students need must stay free, or cost less than a textbook (see `CONTENT-GUIDE.md`).
- Edit `tutor-engine.js`, not the copy of it inside `companion.html` (the build overwrites that
  copy).
