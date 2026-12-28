import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Folder,
  Loader2,
  RotateCcw,
  Settings,
  Square,
} from "lucide-react";
import {
  MODEL_OPTIONS,
  getOptionDisplayModel,
  getOptionDisplayName,
  type ModelOptionId,
  type ModelsConfig,
} from "../core/providers/config";
import type { ChatMessage, ProviderProfile } from "../core/providers/types";
import type { ConnectionState } from "../core/providers/client";
import {
  formatTime,
  getGreeting,
  starterPrompts,
  type Project,
} from "../core/workspace";
import { KoraMark } from "./KoraMark";
import { MessageContent } from "./MessageContent";
import { ModelOptionIcon } from "./PageHeader";

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: (overrideText?: string) => void;
  onStop: () => void;
  onRetry: () => void;
  isLoading: boolean;
  error: string | null;
  provider: ProviderProfile;
  modelsConfig: ModelsConfig;
  onSelectModelOption: (optionId: ModelOptionId) => void;
  connectionState: ConnectionState;
  activeProject: Project | null;
  sendWithEnter: boolean;
  autoScroll: boolean;
  onOpenSettings: () => void;
}

const CONNECTION_LABEL: Record<ConnectionState, string> = {
  unconfigured: "Not tested",
  testing: "Testing…",
  connected: "Connected",
  error: "Connection failed",
};

export function ChatWorkspace({
  messages,
  draft,
  onDraftChange,
  onSend,
  onStop,
  onRetry,
  isLoading,
  error,
  provider,
  modelsConfig,
  onSelectModelOption,
  connectionState,
  activeProject,
  sendWithEnter,
  autoScroll,
  onOpenSettings,
}: ChatWorkspaceProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const modelSourceLabel = getOptionDisplayName(modelsConfig.activeOption);

  // Close model selector popover on outside click or Escape
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setPickerOpen(false);
    }
    if (pickerOpen) {
      document.addEventListener("mousedown", handleOutside);
      document.addEventListener("keydown", handleEsc);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [pickerOpen]);

  // Auto-resize multiline composer
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  // Smooth auto-scroll on new messages
  useEffect(() => {
    if (!autoScroll) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, isLoading, error, autoScroll]);

  async function handleCopyMessage(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (sendWithEnter) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (draft.trim() && !isLoading) onSend();
      }
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (draft.trim() && !isLoading) onSend();
    }
  }

  const isEmpty = messages.length === 0 && !isLoading && !error;

  return (
    <section className="chat-workspace" aria-label="Conversation">
      <div className="chat-scroll" ref={scrollRef}>
        {isEmpty ? (
          <div className="welcome-stage">
            <div className="welcome-emblem">
              <KoraMark size={22} />
            </div>
            <h2 className="welcome-title">
              {activeProject ? activeProject.name : getGreeting()}
            </h2>
            <p className="welcome-subtitle">
              {activeProject
                ? activeProject.description ||
                  "Conversations here share this project’s context and instructions."
                : "What would you like to think through, draft, or build today?"}
            </p>

            <div className="starter-grid">
              {starterPrompts.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  className="starter-card"
                  onClick={() => {
                    onDraftChange(item.prompt);
                    textareaRef.current?.focus();
                  }}
                >
                  <strong>{item.title}</strong>
                  <span>{item.prompt}</span>
                </button>
              ))}
            </div>

            <div className="welcome-provider-note">
              <span>{CONNECTION_LABEL[connectionState]}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                className="text-link-btn"
                onClick={onOpenSettings}
              >
                Configure models
              </button>
            </div>
          </div>
        ) : (
          <div className="message-stream">
            {messages.map((message) => (
              <article
                key={message.id}
                className={`message-block ${message.role}`}
              >
                <div className="message-header">
                  <span className="message-author">
                    {message.role === "assistant" ? "KORA" : "You"}
                  </span>
                  <span className="message-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="message-time">
                    {formatTime(message.createdAt)}
                  </span>
                </div>

                {message.role === "user" ? (
                  <div className="message-surface-user">{message.content}</div>
                ) : (
                  <MessageContent content={message.content} />
                )}

                <div className="message-actions">
                  <button
                    type="button"
                    className="msg-action-btn"
                    onClick={() => handleCopyMessage(message)}
                    aria-label="Copy message"
                  >
                    {copiedId === message.id ? (
                      <Check size={12} />
                    ) : (
                      <Copy size={12} />
                    )}
                    <span>{copiedId === message.id ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </article>
            ))}

            {isLoading && (
              <div className="thinking-row" role="status" aria-live="polite">
                <Loader2 size={15} className="thinking-spinner" />
                <span>Waiting for response from {modelSourceLabel}…</span>
              </div>
            )}

            {error && (
              <div className="chat-error-banner" role="alert">
                <div className="chat-error-body">
                  <AlertCircle size={16} />
                  <div>
                    <strong>Unable to reach {modelSourceLabel}</strong>
                    <p>{error}</p>
                  </div>
                </div>
                <div className="chat-error-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={onRetry}
                  >
                    <RotateCcw size={13} />
                    <span>Retry</span>
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={onOpenSettings}
                  >
                    <Settings size={13} />
                    <span>Settings</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="composer-region">
        <div className="composer-shell">
          <div className="composer-box">
            <textarea
              ref={textareaRef}
              className="composer-textarea"
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                activeProject
                  ? `Message KORA in ${activeProject.name}…`
                  : "Ask KORA anything…"
              }
              rows={2}
              aria-label="Message input"
            />
            <div className="composer-bar">
              <div className="composer-meta">
                <div className="model-picker-wrap" ref={pickerRef}>
                  <button
                    type="button"
                    className="composer-model-btn"
                    aria-expanded={pickerOpen}
                    aria-haspopup="menu"
                    onClick={() => setPickerOpen((open) => !open)}
                    title="Switch active model"
                  >
                    <ModelOptionIcon id={modelsConfig.activeOption} size={13} />
                    <span>{modelSourceLabel}</span>
                    <span className="composer-model-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="composer-model-id mono">
                      {provider.model}
                    </span>
                    <ChevronDown size={13} className="chevron" />
                  </button>

                  {pickerOpen && (
                    <div className="model-popover upward" role="menu">
                      <div className="popover-heading">Model source</div>
                      {MODEL_OPTIONS.map((option) => {
                        const isSelected =
                          option.id === modelsConfig.activeOption;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="menuitem"
                            className={`model-option ${isSelected ? "selected" : ""}`}
                            onClick={() => {
                              onSelectModelOption(option.id);
                              setPickerOpen(false);
                            }}
                          >
                            <span className="model-option-icon">
                              <ModelOptionIcon id={option.id} size={14} />
                            </span>
                            <span className="model-option-text">
                              <strong>{option.label}</strong>
                              <span className="mono">
                                {getOptionDisplayModel(modelsConfig, option.id)}
                              </span>
                            </span>
                            {isSelected && (
                              <Check size={15} className="model-option-check" />
                            )}
                          </button>
                        );
                      })}
                      <div className="popover-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        className="popover-footer-btn"
                        onClick={() => {
                          setPickerOpen(false);
                          onOpenSettings();
                        }}
                      >
                        <Settings size={14} />
                        <span>Configure models…</span>
                      </button>
                    </div>
                  )}
                </div>

                {activeProject && (
                  <span className="composer-project-label">
                    <Folder size={12} />
                    <span>{activeProject.name}</span>
                  </span>
                )}
              </div>

              <div className="composer-controls">
                <span className="composer-hint">
                  {sendWithEnter ? "Enter to send" : "Ctrl+Enter to send"}
                </span>

                {isLoading ? (
                  <button
                    type="button"
                    className="stop-btn"
                    onClick={onStop}
                    aria-label="Stop generating"
                  >
                    <Square size={11} fill="currentColor" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="send-btn"
                    onClick={() => onSend()}
                    disabled={!draft.trim()}
                    aria-label="Send message"
                    title="Send message"
                  >
                    <ArrowUp size={16} strokeWidth={2.2} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="composer-caption">
            API keys are never saved to localStorage — stored in Windows
            Credential Manager on desktop, or session memory in browser previews.
          </div>
        </div>
      </div>
    </section>
  );
}
