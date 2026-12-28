import {
  CheckCircle2,
  Cpu,
  FolderLock,
  KeyRound,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { MODEL_OPTIONS, type ModelOptionId } from "../core/providers/config";
import type { ConnectionState } from "../core/providers/client";
import type { WorkspacePreferences } from "../core/workspace";

interface ToolsViewProps {
  connectionStates: Record<ModelOptionId, ConnectionState>;
  preferences: WorkspacePreferences;
  onUpdatePreferences: (patch: Partial<WorkspacePreferences>) => void;
}

export function ToolsView({
  connectionStates,
  preferences,
  onUpdatePreferences,
}: ToolsViewProps) {
  const verifiedCount = MODEL_OPTIONS.filter(
    (opt) => connectionStates[opt.id] === "connected",
  ).length;

  return (
    <section className="page-scroll" aria-label="Tools">
      <div className="page-container">
        <div className="page-intro">
          <p>
            Model connections, workspace behavior, and desktop permission
            boundaries.
          </p>
        </div>

        <div className="section-block">
          <div className="section-block-header">
            <h2>Active integrations</h2>
            <p>
              Three model sources wired behind KORA’s unified{" "}
              <span className="mono">AIProvider</span> contract: API Key,
              Ollama, and Qwen.
            </p>
          </div>

          <div className="list-surface">
            <div className="list-row">
              <div className="list-row-main">
                <div className="row-icon accent">
                  <Cpu size={16} />
                </div>
                <div className="row-copy">
                  <strong>Model source bridge</strong>
                  <span>
                    Supports API Key (Gemini or OpenAI-compatible), local Ollama
                    servers, and Qwen via Ollama.
                  </span>
                </div>
              </div>
              <span
                className={`row-status-text tabular ${verifiedCount > 0 ? "ok" : ""}`}
              >
                {verifiedCount > 0 && <CheckCircle2 size={14} />}
                <span>
                  {verifiedCount} / {MODEL_OPTIONS.length} verified
                </span>
              </span>
            </div>

            <div className="list-row">
              <div className="list-row-main">
                <div className="row-icon">
                  <ShieldCheck size={16} />
                </div>
                <div className="row-copy">
                  <strong>Enter to send</strong>
                  <span>
                    Send messages with Enter and insert new lines with Shift +
                    Enter. Disable to require Ctrl + Enter.
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.sendWithEnter}
                aria-label="Toggle Enter to send"
                className="toggle-btn"
                onClick={() =>
                  onUpdatePreferences({
                    sendWithEnter: !preferences.sendWithEnter,
                  })
                }
              >
                <span className="toggle-thumb" />
              </button>
            </div>

            <div className="list-row">
              <div className="list-row-main">
                <div className="row-icon">
                  <CheckCircle2 size={16} />
                </div>
                <div className="row-copy">
                  <strong>Auto-scroll conversation</strong>
                  <span>
                    Keep the newest message in view while responses arrive.
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.autoScroll}
                aria-label="Toggle auto-scroll"
                className="toggle-btn"
                onClick={() =>
                  onUpdatePreferences({ autoScroll: !preferences.autoScroll })
                }
              >
                <span className="toggle-thumb" />
              </button>
            </div>
          </div>
        </div>

        <div className="section-block">
          <div className="section-block-header">
            <h2>Native backend requirements</h2>
            <p>
              Capabilities that require additional Rust / Tauri plugins in{" "}
              <span className="mono">src-tauri</span>.
            </p>
          </div>

          <div className="list-surface">
            <div className="list-row">
              <div className="list-row-main">
                <div className="row-icon accent">
                  <FolderLock size={16} />
                </div>
                <div className="row-copy">
                  <strong>Native Windows file & folder dialog</strong>
                  <span>
                    <span className="mono">tauri-plugin-dialog</span> is wired
                    in <span className="mono">src-tauri</span> with{" "}
                    <span className="mono">dialog:allow-open</span> permission.
                    Verify on Windows desktop build.
                  </span>
                </div>
              </div>
              <span className="row-status-text ok">Wired</span>
            </div>

            <div className="list-row">
              <div className="list-row-main">
                <div className="row-icon accent">
                  <KeyRound size={16} />
                </div>
                <div className="row-copy">
                  <strong>OS credential store</strong>
                  <span>
                    Isolated Gemini and OpenAI-compatible keys use Windows
                    Credential Manager via <span className="mono">keyring</span>{" "}
                    v3 in <span className="mono">src-tauri</span>.
                  </span>
                </div>
              </div>
              <span className="row-status-text ok">Wired</span>
            </div>

            <div className="list-row">
              <div className="list-row-main">
                <div className="row-icon">
                  <Terminal size={16} />
                </div>
                <div className="row-copy">
                  <strong>Direct local Qwen file loader</strong>
                  <span>
                    Add a native inference backend (e.g. llama.cpp sidecar or
                    Candle) to load <span className="mono">.gguf</span> model
                    files without Ollama.
                  </span>
                </div>
              </div>
              <span className="row-status-text warn">Backend needed</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
