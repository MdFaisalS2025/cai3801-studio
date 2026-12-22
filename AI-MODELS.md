# AI models in CAI 3801 Studio

Open **Account & AI key** in the signed-in classroom. Choose Gemini, OpenAI, Anthropic, OpenRouter, Groq, xAI, or **Custom (OpenAI-compatible)**. Enter the provider's exact model ID, or use **Load models** to browse suggestions. **Save and test** makes a sample text request before switching the active connection. A manual ID works even if model discovery is restricted or unavailable.

For a custom service, enter its API base URL, such as `http://localhost:11434/v1` for local Ollama, and add a key if the service needs one. The service must accept Chat Completions requests from the classroom's browser origin. Remote endpoints require HTTPS. Native Gemini and Anthropic use their own APIs. The browser sends credentials directly to the selected provider and keeps keys per user and provider in the tab by default. A key saved for a custom endpoint is reused only with that endpoint.

These classroom features expect text and sometimes JSON. For a local or open-weight model, start with a chat-capable model served through a supported API. Image, audio and embedding endpoints need their own integrations. A successful text test confirms the connection and model ID. JSON quality, long conversations and provider limits vary by model.

## What the AI does

| Feature | Model use | Course check |
|---|---|---|
| Desk Tutor | Grounds hints and explanations in retrieved readings | Reading search without a model. Check citations and hint quality with each shortlisted model. |
| Prompt Lab and client meeting | Generates example responses and plays a business stakeholder | Scripted activities remain available. Students compare claims and numbers with the evidence. |
| App Builder and agent exercises | Uses prompts to build or revise an artifact or suggest a decision | Built-in tests, evidence and guardrails let students judge the output. |
| TA first pass | Requests tentative rubric scores and evidence when a model is available | Staff review scores and feedback before release. Test on institution-approved or fictional work. |
| Quizzes, lessons, participation and basic grading | Use course content, local checks and server records | Core study and grading remain available with AI off. |

## Next work, in order

1. **Test the real endpoints with fictional course content.** For each provider the course will endorse, try discovery, a manual model ID, a tutor question with citations, a JSON task, and a quota error. Compare browser support, response latency and pricing.
2. **Separate personal practice from staff processing.** Define where real submissions and student information may be sent. Prefer an approved course-managed endpoint for grading and keep staff release under human control. Add a visible destination notice before sending student work.
3. **Add a capability check.** Label separately whether a connection passed text and structured-output tests. Show feature-specific errors and keep scripted or manual paths clear. Record the provider and model ID with AI-generated suggestions where helpful.
4. **Evaluate tutor and grading quality per model.** Build a small fictional evaluation set for wrong numbers, missing citations, vague rubric evidence, long inputs and unsupported requests. Review results with a TA before making a provider the course default.
5. **Extend protocol support as teaching needs arise.** Add a dedicated adapter for models that need Responses or a different request format. Add image or audio only with an activity, data policy and accessible alternative. The administrator-managed server adapters are configured separately from this browser picker.
