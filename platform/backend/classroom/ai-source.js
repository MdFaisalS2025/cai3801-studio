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

/** May this class use the open relay (POST /ai)? Only when it chose the course AI. A class from before this
 *  setting existed made no choice, so it keeps what it had (the route still needs a model on the server). */
export const relayOpen = (cls) => { const s = cls?.features?.aiSource; return s === undefined || s === 'usf'; };

/** May the server's model write a first pass on submitted work? */
export const firstPassOpen = (cls) => { const s = settingsOf(cls); return s.aiGrading && s.aiSource !== 'off'; };
