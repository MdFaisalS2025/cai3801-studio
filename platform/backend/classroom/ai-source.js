// Where a class's AI comes from (settings.js, aiSource) and what that means on the server.
//   'student'  each person may connect their own key. Calls go from their browser to the AI company.
//   'usf'      the course's own model on this server
//   'off'      no AI
import { settingsOf } from './settings.js';

/** The AI companies a personal key can use. The same origins as PROVIDERS in studio-ai.js (a test compares them). */
export const AI_HOSTS = Object.freeze([
  'https://generativelanguage.googleapis.com', 'https://api.openai.com', 'https://api.anthropic.com',
  'https://openrouter.ai', 'https://api.groq.com', 'https://api.x.ai',
]);
/** "Custom" in the AI key form: the page keeps the address the person typed in this cookie (origin only, never
 *  the key), and only their own page may call it. */
export const AI_HOST_COOKIE = 'cai_ai_host';
const customHost = (v) => {
  const s = String(v || '');
  return s.length < 200 && (/^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/.test(s) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(s)) ? s : null;
};
export function connectSrc(cls, cookie) {
  if (settingsOf(cls).aiSource !== 'student') return "'self'";
  const custom = customHost(cookie);
  return ["'self'", ...AI_HOSTS, ...(custom && !AI_HOSTS.includes(custom) ? [custom] : [])].join(' ');
}

/** Did faculty choose the course's own AI? It opens the named tasks (ai-gateway.js). */
export const aiChosen = (cls) => cls?.features?.aiSource === 'usf';

/** The open relay (POST /ai): only for a class from before this setting existed. It made no choice, so it keeps
 *  what it had. A class that has chosen any source, the course AI included, never uses it. */
export const relayOpen = (cls) => cls?.features?.aiSource === undefined;

/** May this class use the server's model at all? */
export const aiOpen = (cls) => aiChosen(cls) || relayOpen(cls);

/** May the server's model write a first pass on submitted work? */
export const firstPassOpen = (cls) => settingsOf(cls).aiGrading && aiOpen(cls);
