import type { AIProvider, ChatMessage, ProviderProfile } from "./types";

export interface ProviderCredentials {
  /** Isolated API keys keyed by provider kind/service. Never persisted to localStorage. */
  [providerId: string]: string | undefined;
}

export type ConnectionState = "unconfigured" | "testing" | "connected" | "error";

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs?: number;
  models?: string[];
}

export interface AdapterOptions {
  contextLength?: number;
  temperature?: number;
  timeoutMs?: number;
}

const DEFAULT_CHAT_TIMEOUT_MS = 90_000;
const DEFAULT_TEST_TIMEOUT_MS = 15_000;

/**
 * Validates and normalizes an endpoint Base URL to strictly http: or https:.
 * Rejects unsafe or malformed schemes (javascript:, file:, ftp:, etc.).
 */
export function validateHttpBaseUrl(
  baseUrl: string | undefined,
  fallback: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const candidate = (baseUrl ?? "").trim() || fallback;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      error: `Invalid Base URL “${candidate}”. Enter a full http:// or https:// URL.`,
    };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      error: `Unsupported URL protocol “${parsed.protocol}”. Only http:// and https:// endpoints are allowed.`,
    };
  }
  // Strip trailing slashes while preserving path prefix (e.g. /v1)
  return { ok: true, url: candidate.replace(/\/+$/, "") };
}

function sanitizeErrorMessage(raw: string, secret?: string): string {
  const key = (secret ?? "").trim();
  if (!key || key.length < 6) return raw;
  return raw.split(key).join("[REDACTED]");
}

interface CombinedSignal {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
}

function createRequestSignal(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): CombinedSignal {
  const controller = new AbortController();
  let timedOut = false;

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}

function formatFetchError(
  err: unknown,
  context: string,
  timedOut: boolean,
  timeoutMs: number,
  secret?: string,
): string {
  if (timedOut) {
    return `Request to ${context} timed out after ${Math.round(timeoutMs / 1000)}s. Verify the service is responsive and try again.`;
  }
  if (err instanceof DOMException && err.name === "AbortError") {
    return "Request canceled.";
  }
  if (err instanceof TypeError) {
    return `Could not reach ${context}. Verify the endpoint URL is running, reachable, and allowed by CORS / desktop CSP.`;
  }
  if (err instanceof Error && err.message) {
    return sanitizeErrorMessage(err.message, secret);
  }
  return `Unexpected error communicating with ${context}.`;
}

function buildSystemPrompt(systemInstruction?: string): string {
  return (systemInstruction ?? "").trim();
}

export function createProviderAdapter(
  profile: ProviderProfile,
  apiKey?: string,
  systemInstruction?: string,
  options?: AdapterOptions,
): AIProvider {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS;

  return {
    profile,
    async send(messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
      const systemPrompt = buildSystemPrompt(systemInstruction);

      if (profile.kind === "gemini") {
        const key = (apiKey ?? "").trim();
        if (!key) {
          throw new Error(
            "No Gemini API key configured. Add a key under Settings / Models > API Key (Google Gemini).",
          );
        }
        const model = profile.model.trim() || "gemini-2.0-flash";
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

        const contents = messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

        const body: Record<string, unknown> = { contents };
        if (systemPrompt) {
          body.systemInstruction = { parts: [{ text: systemPrompt }] };
        }

        const req = createRequestSignal(signal, timeoutMs);
        try {
          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": key,
            },
            body: JSON.stringify(body),
            signal: req.signal,
          });

          const data = (await response.json().catch(() => null)) as {
            error?: { message?: string };
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> };
            }>;
          } | null;

          if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
              throw new Error(
                "Gemini API rejected the API key. Check that the key is valid and has access to this model.",
              );
            }
            if (response.status === 404) {
              throw new Error(
                `Gemini model “${model}” was not found. Select a supported model in Settings / Models.`,
              );
            }
            throw new Error(
              sanitizeErrorMessage(
                data?.error?.message ?? `Gemini API returned HTTP ${response.status}.`,
                key,
              ),
            );
          }

          const text = data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? "")
            .join("")
            .trim();

          if (!text) {
            throw new Error("Gemini returned an empty response.");
          }
          return text;
        } catch (err) {
          throw new Error(
            formatFetchError(err, "Google Gemini API", req.didTimeout(), timeoutMs, key),
          );
        } finally {
          req.cleanup();
        }
      }

      if (profile.kind === "ollama") {
        const validated = validateHttpBaseUrl(
          profile.baseUrl,
          "http://localhost:11434",
        );
        if (!validated.ok) {
          throw new Error(validated.error);
        }
        const baseUrl = validated.url;
        const model = profile.model.trim();
        if (!model) {
          throw new Error(
            "No Ollama model specified. Set a model name in Settings / Models.",
          );
        }

        const payloadMessages: Array<{ role: string; content: string }> = [];
        if (systemPrompt) {
          payloadMessages.push({ role: "system", content: systemPrompt });
        }
        for (const m of messages) {
          payloadMessages.push({ role: m.role, content: m.content });
        }

        const ollamaBody: Record<string, unknown> = {
          model,
          messages: payloadMessages,
          stream: false,
        };
        if (
          options &&
          (options.contextLength || typeof options.temperature === "number")
        ) {
          ollamaBody.options = {
            ...(options.contextLength ? { num_ctx: options.contextLength } : {}),
            ...(typeof options.temperature === "number"
              ? { temperature: options.temperature }
              : {}),
          };
        }

        const req = createRequestSignal(signal, timeoutMs);
        try {
          const response = await fetch(`${baseUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(ollamaBody),
            signal: req.signal,
          });

          const data = (await response.json().catch(() => null)) as {
            error?: string;
            message?: { content?: string };
          } | null;

          if (!response.ok) {
            if (response.status === 404) {
              throw new Error(
                `Model “${model}” is not available in Ollama. Run “ollama pull ${model}” or pick an installed model in Settings / Models.`,
              );
            }
            throw new Error(
              data?.error ?? `Ollama returned HTTP ${response.status}.`,
            );
          }

          const text = data?.message?.content?.trim();
          if (!text) {
            throw new Error("Ollama returned an empty response.");
          }
          return text;
        } catch (err) {
          throw new Error(
            formatFetchError(err, `Ollama at ${baseUrl}`, req.didTimeout(), timeoutMs),
          );
        } finally {
          req.cleanup();
        }
      }

      // OpenAI-compatible provider
      const validated = validateHttpBaseUrl(
        profile.baseUrl,
        "https://api.openai.com/v1",
      );
      if (!validated.ok) {
        throw new Error(validated.error);
      }
      const baseUrl = validated.url;
      const model = profile.model.trim();
      if (!model) {
        throw new Error(
          "No model name specified for OpenAI-compatible provider. Update it in Settings / Models.",
        );
      }

      const key = (apiKey ?? "").trim();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (key) {
        headers.Authorization = `Bearer ${key}`;
      }

      const payloadMessages: Array<{ role: string; content: string }> = [];
      if (systemPrompt) {
        payloadMessages.push({ role: "system", content: systemPrompt });
      }
      for (const m of messages) {
        payloadMessages.push({ role: m.role, content: m.content });
      }

      const req = createRequestSignal(signal, timeoutMs);
      try {
        const response = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model,
            messages: payloadMessages,
          }),
          signal: req.signal,
        });

        const data = (await response.json().catch(() => null)) as {
          error?: { message?: string };
          choices?: Array<{ message?: { content?: string } }>;
        } | null;

        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            throw new Error(
              "The OpenAI-compatible endpoint rejected the API key. Check your key under Settings / Models > API Key.",
            );
          }
          if (response.status === 404) {
            throw new Error(
              `Model “${model}” or endpoint path “/chat/completions” was not found at ${baseUrl}.`,
            );
          }
          throw new Error(
            sanitizeErrorMessage(
              data?.error?.message ?? `Endpoint returned HTTP ${response.status}.`,
              key,
            ),
          );
        }

        const text = data?.choices?.[0]?.message?.content?.trim();
        if (!text) {
          throw new Error("The provider returned an empty response.");
        }
        return text;
      } catch (err) {
        throw new Error(
          formatFetchError(err, baseUrl, req.didTimeout(), timeoutMs, key),
        );
      } finally {
        req.cleanup();
      }
    },
  };
}

export async function testProviderConnection(
  profile: ProviderProfile,
  apiKey?: string,
  signal?: AbortSignal,
  timeoutMs: number = DEFAULT_TEST_TIMEOUT_MS,
): Promise<ConnectionTestResult> {
  const startedAt = performance.now();

  if (profile.kind === "gemini") {
    const key = (apiKey ?? "").trim();
    if (!key) {
      return {
        ok: false,
        message: "Enter a Gemini API key to test this connection.",
      };
    }

    const req = createRequestSignal(signal, timeoutMs);
    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models",
        {
          method: "GET",
          headers: { "x-goog-api-key": key },
          signal: req.signal,
        },
      );
      const latencyMs = Math.round(performance.now() - startedAt);
      const data = (await response.json().catch(() => null)) as {
        error?: { message?: string };
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      } | null;

      if (!response.ok) {
        return {
          ok: false,
          latencyMs,
          message:
            response.status === 401 || response.status === 403
              ? "Gemini API rejected the API key. Check that the key is valid."
              : sanitizeErrorMessage(
                  data?.error?.message ??
                    `Gemini API rejected the request (HTTP ${response.status}).`,
                  key,
                ),
        };
      }

      const models = (data?.models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
        .map((m) => (m.name ?? "").replace(/^models\//, ""))
        .filter(Boolean)
        .slice(0, 12);

      return {
        ok: true,
        latencyMs,
        models,
        message: `Connected to Google Gemini${models.length > 0 ? ` (${models.length} models listed)` : ""}.`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - startedAt),
        message: formatFetchError(
          err,
          "Google Gemini API",
          req.didTimeout(),
          timeoutMs,
          key,
        ),
      };
    } finally {
      req.cleanup();
    }
  }

  if (profile.kind === "ollama") {
    const validated = validateHttpBaseUrl(
      profile.baseUrl,
      "http://localhost:11434",
    );
    if (!validated.ok) {
      return { ok: false, message: validated.error };
    }
    const baseUrl = validated.url;
    const req = createRequestSignal(signal, timeoutMs);
    try {
      const response = await fetch(`${baseUrl}/api/tags`, {
        method: "GET",
        signal: req.signal,
      });
      const latencyMs = Math.round(performance.now() - startedAt);
      const data = (await response.json().catch(() => null)) as {
        models?: Array<{ name?: string }>;
      } | null;

      if (!response.ok) {
        return {
          ok: false,
          latencyMs,
          message: `Ollama responded with HTTP ${response.status}.`,
        };
      }

      const models = (data?.models ?? [])
        .map((m) => m.name ?? "")
        .filter(Boolean);

      return {
        ok: true,
        latencyMs,
        models,
        message:
          models.length > 0
            ? `Connected to Ollama (${models.length} local ${models.length === 1 ? "model" : "models"} found).`
            : "Connected to Ollama, but no local models are pulled yet.",
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - startedAt),
        message: formatFetchError(
          err,
          `Ollama at ${baseUrl}`,
          req.didTimeout(),
          timeoutMs,
        ),
      };
    } finally {
      req.cleanup();
    }
  }

  // OpenAI-compatible
  const validated = validateHttpBaseUrl(
    profile.baseUrl,
    "https://api.openai.com/v1",
  );
  if (!validated.ok) {
    return { ok: false, message: validated.error };
  }
  const baseUrl = validated.url;
  const key = (apiKey ?? "").trim();
  const headers: Record<string, string> = {};
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }

  const req = createRequestSignal(signal, timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/models`, {
      method: "GET",
      headers,
      signal: req.signal,
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    const data = (await response.json().catch(() => null)) as {
      error?: { message?: string };
      data?: Array<{ id?: string }>;
    } | null;

    if (!response.ok) {
      return {
        ok: false,
        latencyMs,
        message:
          response.status === 401 || response.status === 403
            ? "The OpenAI-compatible endpoint rejected the API key."
            : sanitizeErrorMessage(
                data?.error?.message ??
                  `Endpoint returned HTTP ${response.status}.`,
                key,
              ),
      };
    }

    const models = (data?.data ?? [])
      .map((m) => m.id ?? "")
      .filter(Boolean)
      .slice(0, 12);

    return {
      ok: true,
      latencyMs,
      models,
      message:
        models.length > 0
          ? `Connected (${models.length} models listed).`
          : "Connected to endpoint.",
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - startedAt),
      message: formatFetchError(err, baseUrl, req.didTimeout(), timeoutMs, key),
    };
  } finally {
    req.cleanup();
  }
}
