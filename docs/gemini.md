# Gemini through Google AI Studio

In the desktop app, open **Settings › Models and agents › Add a key › Google AI Studio**. Make a key at [Google AI Studio](https://aistudio.google.com/apikey), enter it, choose **Check key**, pick a Gemini model to start with, choose **Test** if you like, agree to save the key locally, then choose **Save & connect**. Every Gemini model the key can chat with then shows in the model picker (for example Gemini 4 Argon, Gemini 3.8 Flash, Gemini 3.5 Flash-Lite and previews such as Gemini 3.1 Pro), read live from Google's model list. Image, speech, live-audio, embedding, video and music models are left out because a chat can't use them.

Demesne talks to Gemini through Google's [OpenAI-compatible endpoint](https://ai.google.dev/gemini-api/docs/openai) (`https://generativelanguage.googleapis.com/v1beta/openai`). Use is billed per token to the key's Google Cloud project, or free within AI Studio's free-tier limits.

A provider saved before this change with only its default model in `allowed_models` now offers every Gemini chat model. Write your own `allowed_models` list to narrow it.

### Why an API key and not a Google AI plan

Google AI Pro and Ultra plans don't reach third-party apps, and Google ended Gemini CLI sign-in for personal accounts in June 2026. An AI Studio key is the supported way in. To use your Google account, pick an Antigravity model in the model picker (see [plan-models.md](plan-models.md)).

### Read more

- [Gemini models](https://ai.google.dev/gemini-api/docs/models): the lineup and model IDs
- [OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai): the endpoint Demesne uses
- [API keys](https://ai.google.dev/gemini-api/docs/api-key) and [pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Thought signatures](https://ai.google.dev/gemini-api/docs/thought-signatures): why Gemini's tool calls carry extra data back
