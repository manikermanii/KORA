import { invoke } from "@tauri-apps/api/core";
import type { ApiServiceKind } from "../providers/config";
import { isTauriRuntime } from "./filePicker";

/** Strictly isolated API keys per service — never shared across providers. */
export type ApiCredentialsMap = Record<ApiServiceKind, string>;

export const emptyApiCredentials: ApiCredentialsMap = {
  gemini: "",
  "openai-compatible": "",
};

export interface CredentialWriteResult {
  persisted: boolean;
  error?: string;
}

const ALL_SERVICES: ApiServiceKind[] = ["gemini", "openai-compatible"];

/**
 * Loads isolated provider API keys from Windows Credential Manager (when running
 * inside the Tauri desktop shell). Outside Tauri, returns empty strings so keys
 * remain strictly session-only in React memory.
 */
export async function loadStoredApiCredentials(): Promise<ApiCredentialsMap> {
  if (!isTauriRuntime()) {
    return { ...emptyApiCredentials };
  }

  const next: ApiCredentialsMap = { ...emptyApiCredentials };
  await Promise.all(
    ALL_SERVICES.map(async (service) => {
      try {
        const value = await invoke<string | null>("get_api_key", {
          providerId: service,
        });
        next[service] = typeof value === "string" ? value : "";
      } catch {
        // Leave empty on keyring read error; never fall back to localStorage.
        next[service] = "";
      }
    }),
  );
  return next;
}

/**
 * Persists a single provider's API key in Windows Credential Manager (or clears
 * it when empty). Never touches localStorage and never echoes the secret value.
 */
export async function saveStoredApiCredential(
  service: ApiServiceKind,
  secret: string,
): Promise<CredentialWriteResult> {
  if (!isTauriRuntime()) {
    return { persisted: false };
  }

  const trimmed = secret.trim();
  try {
    if (!trimmed) {
      await invoke("delete_api_key", { providerId: service });
    } else {
      await invoke("set_api_key", { providerId: service, secret: trimmed });
    }
    return { persisted: true };
  } catch (err) {
    return {
      persisted: false,
      error:
        typeof err === "string"
          ? err
          : "Could not save credential to the OS credential store.",
    };
  }
}

export async function clearAllStoredApiCredentials(): Promise<CredentialWriteResult> {
  if (!isTauriRuntime()) {
    return { persisted: false };
  }
  try {
    await Promise.all(
      ALL_SERVICES.map((service) =>
        invoke("delete_api_key", { providerId: service }),
      ),
    );
    return { persisted: true };
  } catch (err) {
    return {
      persisted: false,
      error:
        typeof err === "string"
          ? err
          : "Could not remove credentials from the OS credential store.",
    };
  }
}
