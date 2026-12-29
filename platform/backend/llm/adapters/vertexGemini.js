// Gemini on Vertex AI through the Google Gen AI SDK (@google/genai) in Vertex mode.
// Auth: Application Default Credentials (the Cloud Run service account, or
// `gcloud auth application-default login` locally). No API key is used.
//
// Env: GOOGLE_CLOUD_PROJECT (required), GOOGLE_CLOUD_LOCATION (default us-central1),
//      GEMINI_MODEL (default gemini-3.5-flash, on Vertex until at least 19 May 2027; Vertex retires 3.6 Flash on 28 January 2027), LLM_TEMPERATURE (default 0.2)

import { parseJson } from '../parseJson.js';

/** Reasons Gemini gives for not answering. The text is then empty or cut off, so it is never shown. */
const REFUSED = new Set(['SAFETY', 'RECITATION', 'LANGUAGE', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'MODEL_ARMOR']);

/** deps.httpOptions and deps.googleAuthOptions are for tests with a local server. */
export async function create(env = process.env, deps = {}) {
  const project = env.GOOGLE_CLOUD_PROJECT;
  if (!project) throw new Error('vertex-gemini needs GOOGLE_CLOUD_PROJECT.');
  const location = env.GOOGLE_CLOUD_LOCATION || 'us-central1';
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash';
  const temperature = Number(env.LLM_TEMPERATURE ?? 0.2);
  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ vertexai: true, project, location, httpOptions: deps.httpOptions, googleAuthOptions: deps.googleAuthOptions });

  return {
    id: 'vertex-gemini',
    model,
    async complete({ system, messages = [], json = false, maxTokens, signal } = {}) {
      let res;
      try {
        res = await ai.models.generateContent({
          model,
          contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          config: {
            ...(system ? { systemInstruction: system } : {}),
            ...(json ? { responseMimeType: 'application/json' } : {}),
            temperature,
            // thinking counts toward this limit, so the tasks ask for more than their longest answer
            ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
            ...(signal ? { abortSignal: signal } : {}),
          },
        });
      } catch (err) {
        // Google's own text is left out on purpose: an error can repeat the prompt.
        if (signal?.aborted) throw signal.reason;
        const status = Number.isInteger(err?.status) ? err.status : undefined;
        throw Object.assign(new Error(`vertex-gemini request failed: ${status ? `HTTP ${status}` : 'no answer'}`), { status });
      }
      const refused = !!res.promptFeedback?.blockReason || REFUSED.has(res.candidates?.[0]?.finishReason);
      const text = refused ? '' : res.text || '';
      return { text, json: json ? parseJson(text) : null, model, provider: 'vertex-gemini', refused, tokens: res.usageMetadata?.totalTokenCount };
    },
  };
}
