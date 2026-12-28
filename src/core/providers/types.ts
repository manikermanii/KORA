export type ProviderKind = "gemini" | "ollama" | "openai-compatible";

export interface ProviderProfile {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl?: string;
  model: string;
  enabled: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
}

/**
 * Every model adapter implements this contract.
 * Secrets must be stored in the OS credential store by the native layer,
 * never in localStorage or frontend configuration.
 */
export interface AIProvider {
  readonly profile: ProviderProfile;
  send(messages: ChatMessage[], signal?: AbortSignal): Promise<string>;
}
