import type { ProviderProfile } from "./types";

/** Provider catalog / connection profiles. Actual adapters are added in Phase 2. */
export const starterProviders: ProviderProfile[] = [
  { id: "gemini-main", name: "Google Gemini", kind: "gemini", model: "gemini-2.0-flash", enabled: false },
  { id: "ollama-local", name: "Ollama (Local)", kind: "ollama", baseUrl: "http://localhost:11434", model: "qwen2.5:7b", enabled: false },
  { id: "openai-custom", name: "OpenAI-compatible API", kind: "openai-compatible", baseUrl: "https://api.openai.com/v1", model: "model-name", enabled: false }
];
