import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
  defaultModelsConfig,
  type ModelsConfig,
} from "./providers/config";
import type { ChatMessage, ProviderProfile } from "./providers/types";

export type ActiveView = "chat" | "projects" | "tools" | "settings";
export type SettingsTab = "models" | "appearance" | "privacy";

export interface NavEntry {
  view: ActiveView;
  settingsTab?: SettingsTab;
  projectId?: string | null;
  conversationId?: string | null;
  /** True when inside the New / Edit Project sub-view */
  projectEditor?: "create" | string | null;
}

export interface Conversation {
  id: string;
  title: string;
  projectId: string | null;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspacePreferences {
  sendWithEnter: boolean;
  defaultSystemPrompt: string;
  autoScroll: boolean;
  sidebarCollapsed: boolean;
}

export interface PersistedWorkspace {
  conversations: Conversation[];
  projects: Project[];
  modelsConfig: ModelsConfig;
  preferences: WorkspacePreferences;
}

interface LegacyWorkspaceV1 {
  conversations?: Conversation[];
  projects?: Project[];
  profiles?: ProviderProfile[];
  selectedProviderId?: string;
  preferences?: Partial<WorkspacePreferences>;
}

const STORAGE_KEY = "kora_ai_workspace_v2";
const LEGACY_STORAGE_KEY = "kora_ai_workspace_v1";

export const defaultPreferences: WorkspacePreferences = {
  sendWithEnter: true,
  defaultSystemPrompt: "",
  autoScroll: true,
  sidebarCollapsed: false,
};

export function createConversation(projectId: string | null = null): Conversation {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title: "New conversation",
    projectId,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function deriveConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New conversation";
  if (cleaned.length <= 48) return cleaned;
  return `${cleaned.slice(0, 48).trimEnd()}…`;
}

export function navEntriesEqual(a: NavEntry, b: NavEntry): boolean {
  return (
    a.view === b.view &&
    (a.settingsTab ?? "models") === (b.settingsTab ?? "models") &&
    (a.projectId ?? null) === (b.projectId ?? null) &&
    (a.conversationId ?? null) === (b.conversationId ?? null) &&
    (a.projectEditor ?? null) === (b.projectEditor ?? null)
  );
}

/**
 * Migrates legacy v1 workspace records (`profiles`, `selectedProviderId`) into the
 * simplified 3-option `modelsConfig` format without losing saved user settings.
 */
export function migrateLegacyModelsConfig(
  legacy: LegacyWorkspaceV1,
): ModelsConfig {
  const next: ModelsConfig = structuredClone(defaultModelsConfig);
  const profiles = Array.isArray(legacy.profiles) ? legacy.profiles : [];
  if (profiles.length === 0) return next;

  const gemini = profiles.find((p) => p.kind === "gemini");
  const ollama = profiles.find((p) => p.kind === "ollama");
  const openai = profiles.find((p) => p.kind === "openai-compatible");

  const geminiModel = gemini?.model?.trim() || DEFAULT_GEMINI_MODEL;
  const openaiModel = openai?.model?.trim() || DEFAULT_OPENAI_MODEL;

  next.apiKey.serviceModels = {
    gemini: geminiModel,
    "openai-compatible": openaiModel,
  };

  if (openai?.baseUrl?.trim()) {
    next.apiKey.baseUrl = openai.baseUrl.trim();
  }

  if (ollama) {
    const model = ollama.model?.trim() || next.ollama.model;
    const baseUrl = ollama.baseUrl?.trim() || next.ollama.baseUrl;
    if (model.toLowerCase().includes("qwen")) {
      next.qwen.model = model;
      next.qwen.baseUrl = baseUrl;
    } else {
      next.ollama.model = model;
      next.ollama.baseUrl = baseUrl;
    }
  }

  const selected = legacy.selectedProviderId;
  if (selected && gemini && selected === gemini.id) {
    next.activeOption = "api-key";
    next.apiKey.service = "gemini";
    next.apiKey.model = geminiModel;
  } else if (selected && openai && selected === openai.id) {
    next.activeOption = "api-key";
    next.apiKey.service = "openai-compatible";
    next.apiKey.model = openaiModel;
  } else if (selected && ollama && selected === ollama.id) {
    next.activeOption = ollama.model?.toLowerCase().includes("qwen")
      ? "qwen"
      : "ollama";
  }

  return next;
}

export function loadWorkspace(): PersistedWorkspace {
  const fallback: PersistedWorkspace = {
    conversations: [],
    projects: [],
    modelsConfig: structuredClone(defaultModelsConfig),
    preferences: { ...defaultPreferences },
  };

  try {
    const v2Raw = window.localStorage.getItem(STORAGE_KEY);
    if (v2Raw) {
      const parsed = JSON.parse(v2Raw) as Partial<PersistedWorkspace>;
      const savedModels = parsed.modelsConfig;
      const modelsConfig: ModelsConfig = savedModels
        ? {
            activeOption:
              savedModels.activeOption === "api-key" ||
              savedModels.activeOption === "ollama" ||
              savedModels.activeOption === "qwen"
                ? savedModels.activeOption
                : defaultModelsConfig.activeOption,
            apiKey: {
              ...defaultModelsConfig.apiKey,
              ...(savedModels.apiKey ?? {}),
              serviceModels: {
                ...defaultModelsConfig.apiKey.serviceModels,
                ...(savedModels.apiKey?.serviceModels ?? {}),
              },
            },
            ollama: {
              ...defaultModelsConfig.ollama,
              ...(savedModels.ollama ?? {}),
            },
            qwen: {
              ...defaultModelsConfig.qwen,
              ...(savedModels.qwen ?? {}),
            },
          }
        : fallback.modelsConfig;

      return {
        conversations: Array.isArray(parsed.conversations)
          ? parsed.conversations
          : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        modelsConfig,
        preferences: {
          ...defaultPreferences,
          ...(parsed.preferences ?? {}),
        },
      };
    }

    const v1Raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!v1Raw) return fallback;
    const legacy = JSON.parse(v1Raw) as LegacyWorkspaceV1;
    return {
      conversations: Array.isArray(legacy.conversations)
        ? legacy.conversations
        : [],
      projects: Array.isArray(legacy.projects) ? legacy.projects : [],
      modelsConfig: migrateLegacyModelsConfig(legacy),
      preferences: {
        ...defaultPreferences,
        ...(legacy.preferences ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

/**
 * Persists non-sensitive workspace state only.
 * API keys are intentionally excluded and stored in the OS credential store
 * (Windows Credential Manager) or session memory outside Tauri.
 */
export function saveWorkspace(state: PersistedWorkspace): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or restricted context errors gracefully.
  }
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface ConversationGroup {
  label: string;
  items: Conversation[];
}

export function groupConversationsByDate(
  conversations: Conversation[],
): ConversationGroup[] {
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const yesterdayMs = todayMs - 24 * 60 * 60 * 1000;
  const weekMs = todayMs - 7 * 24 * 60 * 60 * 1000;

  const buckets: Record<string, Conversation[]> = {
    Today: [],
    Yesterday: [],
    "Previous 7 days": [],
    Earlier: [],
  };

  for (const conv of sorted) {
    if (conv.updatedAt >= todayMs) {
      buckets.Today.push(conv);
    } else if (conv.updatedAt >= yesterdayMs) {
      buckets.Yesterday.push(conv);
    } else if (conv.updatedAt >= weekMs) {
      buckets["Previous 7 days"].push(conv);
    } else {
      buckets.Earlier.push(conv);
    }
  }

  return Object.entries(buckets)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}

export interface StarterPrompt {
  title: string;
  prompt: string;
}

export const starterPrompts: StarterPrompt[] = [
  {
    title: "Plan a focused work session",
    prompt:
      "Help me structure a 90-minute deep work block for my highest-priority task today.",
  },
  {
    title: "Review an architecture decision",
    prompt:
      "Walk me through trade-offs between local-first storage and cloud sync for a desktop app.",
  },
  {
    title: "Refine a piece of writing",
    prompt:
      "Make a short product update clearer, calmer, and more direct without losing personality.",
  },
  {
    title: "Debug a TypeScript issue",
    prompt:
      "Help me diagnose a tricky TypeScript narrowing error step by step.",
  },
];
