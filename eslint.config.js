// Two rules only: names that don't exist, and names nobody uses. Run: npx eslint@9
// The page scripts (studio-*.js and friends) share one global scope once they are joined, so a check
// of one file at a time can't tell what is defined. They are left out.
const names = (s) => Object.fromEntries(s.split(" ").map((n) => [n, "readonly"]));
const node = names("process console Buffer URL URLSearchParams fetch setTimeout clearTimeout setInterval clearInterval setImmediate structuredClone AbortController AbortSignal TextEncoder TextDecoder performance crypto Headers Request Response FormData Blob btoa atob queueMicrotask globalThis");
// ABBR_STATE is an unused table in core/case-core.js, left alone because that file is the grading record.
const rules = {
  "no-undef": "error",
  "no-unused-vars": ["error", { args: "none", varsIgnorePattern: "^ABBR_STATE$", caughtErrors: "none", ignoreRestSiblings: true }],
};
module.exports = [
  { ignores: ['.claude/**', "**/node_modules/", "site/", "**/data/"] },
  { linterOptions: { reportUnusedDisableDirectives: "off" } },
  { files: ["platform/backend/**/*.js", "platform/backend/**/*.mjs"], languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: node }, rules },
  { files: ["build-*.js", "sync-tutor.js", "core/*.js", "content/**/*.js", "grader/*.js", "tests/*.js"], languageOptions: { ecmaVersion: 2024, sourceType: "commonjs", globals: { ...node, ...names("__dirname __filename") } }, rules },
];
