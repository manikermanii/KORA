import { starterProviders } from "./registry";
import type { ProviderProfile } from "./types";

export type ModelOptionId = "api-key" | "ollama" | "qwen";
export type ApiServiceKind = "gemini" | "openai-compatible";
export type QwenRuntimeMode = "ollama" | "direct";

export interface ApiKeyConfig {
  service: ApiServiceKind;
  baseUrl: string;
  model: string;
  /** Remember separate model IDs per API service so toggling does not lose input. */
  serviceModels?: Partial<Record<ApiServiceKind, string>>;
}

export interface OllamaConfig {
  modelLocation: string;
  baseUrl: string;
  model: string;
}

export interface QwenConfig {
  runtime: QwenRuntimeMode;
  modelLocation: string;
  baseUrl: string;
  model: string;
  contextLength: number;
  temperature: number;
}

export interface ModelsConfig {
  activeOption: ModelOptionId;
  apiKey: ApiKeyConfig;
  ollama: OllamaConfig;
  qwen: QwenConfig;
}

const geminiStarter =
  starterProviders.find((p) => p.kind === "gemini") ?? starterProviders[0];
const ollamaStarter =
  starterProviders.find((p) => p.kind === "ollama") ?? starterProviders[1];

export const DEFAULT_GEMINI_MODEL = geminiStarter.model || "gemini-2.0-flash";
export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

export const defaultModelsConfig: ModelsConfig = {
  activeOption: "ollama",
  apiKey: {
    service: "gemini",
    baseUrl: "https://api.openai.com/v1",
    model: DEFAULT_GEMINI_MODEL,
    serviceModels: {
      gemini: DEFAULT_GEMINI_MODEL,
      "openai-compatible": DEFAULT_OPENAI_MODEL,
    },
  },
  ollama: {
    modelLocation: "",
    baseUrl: ollamaStarter.baseUrl ?? "http://localhost:11434",
    model: "llama3.2:latest",
  },
  qwen: {
    runtime: "ollama",
    modelLocation: "",
    baseUrl: ollamaStarter.baseUrl ?? "http://localhost:11434",
    model: ollamaStarter.model || "qwen2.5:7b",
    contextLength: 8192,
    temperature: 0.7,
  },
};

export interface ModelOptionMeta {
  id: ModelOptionId;
  label: string;
  shortDesc: string;
}

export const MODEL_OPTIONS: ModelOptionMeta[] = [
  {
    id: "api-key",
    label: "API Key",
    shortDesc: "Cloud API service",
  },
  {
    id: "ollama",
    label: "Ollama",
    shortDesc: "Local Ollama server",
  },
  {
    id: "qwen",
    label: "Qwen",
    shortDesc: "Local Qwen model",
  },
];

/** Converts the selected 3-option configuration into the existing AIProvider profile contract. */
export function resolveActiveProfile(
  config: ModelsConfig,
  optionId: ModelOptionId = config.activeOption,
): ProviderProfile {
  if (optionId === "api-key") {
    const { service, baseUrl, model } = config.apiKey;
    return {
      id: "api-key",
      name:
        service === "gemini"
          ? "API Key · Gemini"
          : "API Key · OpenAI-compatible",
      kind: service,
      baseUrl: service === "openai-compatible" ? baseUrl : undefined,
      model:
        model.trim() ||
        (service === "gemini" ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL),
      enabled: true,
    };
  }

  if (optionId === "qwen") {
    return {
      id: "qwen",
      name: "Qwen",
      kind: "ollama",
      baseUrl: config.qwen.baseUrl,
      model: config.qwen.model.trim() || "qwen2.5:7b",
      enabled: config.qwen.runtime === "ollama",
    };
  }

  return {
    id: "ollama",
    name: "Ollama",
    kind: "ollama",
    baseUrl: config.ollama.baseUrl,
    model: config.ollama.model.trim() || "llama3.2:latest",
    enabled: true,
  };
}

export function getOptionDisplayModel(
  config: ModelsConfig,
  optionId: ModelOptionId,
): string {
  if (optionId === "api-key") return config.apiKey.model || "Not set";
  if (optionId === "qwen") return config.qwen.model || "qwen2.5:7b";
  return config.ollama.model || "Not set";
}

export function getOptionDisplayName(optionId: ModelOptionId): string {
  return MODEL_OPTIONS.find((m) => m.id === optionId)?.label ?? optionId;
}
