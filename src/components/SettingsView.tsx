import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileCode2,
  FolderOpen,
  Info,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { ApiCredentialsMap } from "../core/native/credentials";
import { isTauriRuntime, pickLocalPath } from "../core/native/filePicker";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
  MODEL_OPTIONS,
  defaultModelsConfig,
  resolveActiveProfile,
  type ApiServiceKind,
  type ModelOptionId,
  type ModelsConfig,
  type QwenRuntimeMode,
} from "../core/providers/config";
import {
  testProviderConnection,
  type ConnectionState,
  type ConnectionTestResult,
} from "../core/providers/client";
import type { SettingsTab, WorkspacePreferences } from "../core/workspace";
import { KoraMark } from "./KoraMark";

interface SettingsViewProps {
  activeTab: SettingsTab;
  onChangeTab: (tab: SettingsTab) => void;
  modelsConfig: ModelsConfig;
  apiCredentials: ApiCredentialsMap;
  credentialSaveError: string | null;
  connectionStates: Record<ModelOptionId, ConnectionState>;
  preferences: WorkspacePreferences;
  conversationCount: number;
  onSaveModelsConfig: (
    nextConfig: ModelsConfig,
    nextCredentials: ApiCredentialsMap,
    changedServices: ApiServiceKind[],
  ) => Promise<{ persistedToOs: boolean; error?: string }>;
  onClearAllCredentials: () => Promise<void>;
  onConnectionResult: (optionId: ModelOptionId, state: ConnectionState) => void;
  onUpdatePreferences: (patch: Partial<WorkspacePreferences>) => void;
  onClearConversations: () => void;
}

const STATE_LABEL: Record<ConnectionState, string> = {
  unconfigured: "Not tested",
  testing: "Testing…",
  connected: "Connected",
  error: "Failed",
};

function OptionGlyph({ id }: { id: ModelOptionId }) {
  if (id === "api-key") return <KeyRound size={16} />;
  if (id === "ollama") return <Cpu size={16} />;
  return <KoraMark size={16} />;
}

export function SettingsView({
  activeTab,
  onChangeTab,
  modelsConfig,
  apiCredentials,
  credentialSaveError,
  connectionStates,
  preferences,
  conversationCount,
  onSaveModelsConfig,
  onClearAllCredentials,
  onConnectionResult,
  onUpdatePreferences,
  onClearConversations,
}: SettingsViewProps) {
  const [selectedOption, setSelectedOption] = useState<ModelOptionId>(
    modelsConfig.activeOption,
  );
  const [draftConfig, setDraftConfig] = useState<ModelsConfig>(() =>
    structuredClone(modelsConfig),
  );
  const [draftKeys, setDraftKeys] = useState<ApiCredentialsMap>({
    ...apiCredentials,
  });
  const [showKey, setShowKey] = useState(false);

  const [dirty, setDirty] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<
    Partial<Record<ModelOptionId, ConnectionTestResult>>
  >({});
  const [pickerNotes, setPickerNotes] = useState<
    Partial<Record<ModelOptionId, string>>
  >({});
  const [qwenBrowseMode, setQwenBrowseMode] = useState<"file" | "directory">(
    "file",
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmClearKeys, setConfirmClearKeys] = useState(false);

  const inDesktopRuntime = isTauriRuntime();

  // Only resync when not holding unsaved user edits
  useEffect(() => {
    if (!dirty) {
      setDraftConfig(structuredClone(modelsConfig));
      setDraftKeys({ ...apiCredentials });
    }
  }, [modelsConfig, apiCredentials, dirty]);

  function markDirty() {
    setDirty(true);
    setSavedNotice(null);
    setSaveError(null);
  }

  async function handleSave(setAsActive: boolean) {
    setSaveError(null);
    const cleaned: ModelsConfig = {
      ...draftConfig,
      activeOption: setAsActive ? selectedOption : draftConfig.activeOption,
      apiKey: {
        ...draftConfig.apiKey,
        baseUrl: draftConfig.apiKey.baseUrl.trim(),
        model: draftConfig.apiKey.model.trim(),
        serviceModels: {
          gemini:
            draftConfig.apiKey.service === "gemini"
              ? draftConfig.apiKey.model.trim() || DEFAULT_GEMINI_MODEL
              : draftConfig.apiKey.serviceModels?.gemini || DEFAULT_GEMINI_MODEL,
          "openai-compatible":
            draftConfig.apiKey.service === "openai-compatible"
              ? draftConfig.apiKey.model.trim() || DEFAULT_OPENAI_MODEL
              : draftConfig.apiKey.serviceModels?.["openai-compatible"] ||
                DEFAULT_OPENAI_MODEL,
        },
      },
      ollama: {
        ...draftConfig.ollama,
        modelLocation: draftConfig.ollama.modelLocation.trim(),
        baseUrl: draftConfig.ollama.baseUrl.trim(),
        model: draftConfig.ollama.model.trim(),
      },
      qwen: {
        ...draftConfig.qwen,
        modelLocation: draftConfig.qwen.modelLocation.trim(),
        baseUrl: draftConfig.qwen.baseUrl.trim(),
        model: draftConfig.qwen.model.trim(),
      },
    };

    const nextKeys: ApiCredentialsMap = {
      gemini: draftKeys.gemini.trim(),
      "openai-compatible": draftKeys["openai-compatible"].trim(),
    };

    const changedServices: ApiServiceKind[] = [];
    if (nextKeys.gemini !== apiCredentials.gemini) {
      changedServices.push("gemini");
    }
    if (nextKeys["openai-compatible"] !== apiCredentials["openai-compatible"]) {
      changedServices.push("openai-compatible");
    }

    const result = await onSaveModelsConfig(cleaned, nextKeys, changedServices);
    setDirty(false);
    if (result.error) {
      setSaveError(result.error);
      setSavedNotice(null);
    } else {
      setSavedNotice(
        result.persistedToOs
          ? "Saved (keys stored in OS credential store)"
          : "Saved",
      );
      window.setTimeout(() => setSavedNotice(null), 2600);
    }
  }

  function handleResetCurrentOption() {
    setDraftConfig((prev) => {
      if (selectedOption === "api-key") {
        return { ...prev, apiKey: structuredClone(defaultModelsConfig.apiKey) };
      }
      if (selectedOption === "ollama") {
        return { ...prev, ollama: { ...defaultModelsConfig.ollama } };
      }
      return { ...prev, qwen: { ...defaultModelsConfig.qwen } };
    });
    setTestResults((prev) => ({ ...prev, [selectedOption]: undefined }));
    setPickerNotes((prev) => ({ ...prev, [selectedOption]: undefined }));
    markDirty();
  }

  function handleSwitchApiService(nextService: ApiServiceKind) {
    setDraftConfig((prev) => {
      const currentService = prev.apiKey.service;
      const savedModels: Partial<Record<ApiServiceKind, string>> = {
        ...prev.apiKey.serviceModels,
        [currentService]: prev.apiKey.model.trim(),
      };
      const nextModel =
        savedModels[nextService] ||
        (nextService === "gemini" ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL);
      return {
        ...prev,
        apiKey: {
          ...prev.apiKey,
          service: nextService,
          model: nextModel,
          serviceModels: savedModels,
        },
      };
    });
    setShowKey(false);
    setTestResults((prev) => ({ ...prev, "api-key": undefined }));
    markDirty();
  }

  async function handleBrowseOllama() {
    const result = await pickLocalPath({
      mode: "directory",
      title: "Select Ollama models directory",
    });
    if (result.canceled || !result.path) return;
    setDraftConfig((prev) => ({
      ...prev,
      ollama: { ...prev.ollama, modelLocation: result.path ?? "" },
    }));
    setPickerNotes((prev) => ({ ...prev, ollama: result.note }));
    markDirty();
  }

  async function handleBrowseQwen() {
    const result = await pickLocalPath({
      mode: qwenBrowseMode,
      title:
        qwenBrowseMode === "file"
          ? "Select local Qwen model file"
          : "Select local Qwen model folder",
      acceptExtensions:
        qwenBrowseMode === "file"
          ? [".gguf", ".safetensors", ".bin", ".pt", ".pth", ".onnx"]
          : undefined,
    });
    if (result.canceled || !result.path) return;
    setDraftConfig((prev) => ({
      ...prev,
      qwen: { ...prev.qwen, modelLocation: result.path ?? "" },
    }));
    setPickerNotes((prev) => ({ ...prev, qwen: result.note }));
    markDirty();
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResults((prev) => ({ ...prev, [selectedOption]: undefined }));
    onConnectionResult(selectedOption, "testing");

    if (selectedOption === "qwen" && draftConfig.qwen.runtime === "direct") {
      const honest: ConnectionTestResult = {
        ok: false,
        message:
          "Direct local file loading is not implemented in the Rust backend yet. No model was loaded. Switch runtime to Via Ollama to run Qwen models right now.",
      };
      setTesting(false);
      setTestResults((prev) => ({ ...prev, qwen: honest }));
      onConnectionResult("qwen", "error");
      return;
    }

    const profile = resolveActiveProfile(draftConfig, selectedOption);
    const keyForTest =
      selectedOption === "api-key"
        ? draftKeys[draftConfig.apiKey.service]
        : undefined;
    const result = await testProviderConnection(profile, keyForTest);

    if (selectedOption === "qwen" && result.ok) {
      const wanted = draftConfig.qwen.model.trim().toLowerCase();
      const installed = (result.models ?? []).map((m) => m.toLowerCase());
      const hasMatch =
        wanted &&
        installed.some(
          (tag) =>
            tag === wanted ||
            tag.startsWith(`${wanted}:`) ||
            wanted.startsWith(tag),
        );

      if (wanted && installed.length > 0 && !hasMatch) {
        const refined: ConnectionTestResult = {
          ok: false,
          latencyMs: result.latencyMs,
          models: result.models,
          message: `Connected to Ollama, but “${draftConfig.qwen.model}” is not installed yet. Run “ollama pull ${draftConfig.qwen.model}” or pick an installed model below.`,
        };
        setTesting(false);
        setTestResults((prev) => ({ ...prev, qwen: refined }));
        onConnectionResult("qwen", "error");
        return;
      }

      if (wanted && hasMatch) {
        const refined: ConnectionTestResult = {
          ...result,
          message: `Connected to Ollama and verified “${draftConfig.qwen.model}” is available.`,
        };
        setTesting(false);
        setTestResults((prev) => ({ ...prev, qwen: refined }));
        onConnectionResult("qwen", "connected");
        return;
      }
    }

    setTesting(false);
    setTestResults((prev) => ({ ...prev, [selectedOption]: result }));
    onConnectionResult(selectedOption, result.ok ? "connected" : "error");
  }

  const currentApiService = draftConfig.apiKey.service;
  const currentApiKeyDraft = draftKeys[currentApiService];
  const hasAnyKey = Boolean(
    apiCredentials.gemini.trim() || apiCredentials["openai-compatible"].trim(),
  );
  const isActiveOption = draftConfig.activeOption === selectedOption;
  const currentState = connectionStates[selectedOption] ?? "unconfigured";
  const currentTest = testResults[selectedOption];
  const currentPickerNote = pickerNotes[selectedOption];

  return (
    <section className="page-scroll" aria-label="Settings">
      <div className="page-container">
        <div
          className="settings-tabs"
          role="tablist"
          aria-label="Settings sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "models"}
            className={`settings-tab ${activeTab === "models" ? "active" : ""}`}
            onClick={() => onChangeTab("models")}
          >
            Models
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "appearance"}
            className={`settings-tab ${activeTab === "appearance" ? "active" : ""}`}
            onClick={() => onChangeTab("appearance")}
          >
            Appearance
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "privacy"}
            className={`settings-tab ${activeTab === "privacy" ? "active" : ""}`}
            onClick={() => onChangeTab("privacy")}
          >
            Privacy
          </button>
        </div>

        {activeTab === "models" && (
          <div>
            <div className="page-intro">
              <p>
                Choose how KORA connects to a language model. Select one of the
                three model sources below to configure and test it.
              </p>
            </div>

            <div
              className="model-options-grid"
              role="radiogroup"
              aria-label="Model source"
            >
              {MODEL_OPTIONS.map((option) => {
                const isSelected = selectedOption === option.id;
                const isActive = modelsConfig.activeOption === option.id;
                const state = connectionStates[option.id] ?? "unconfigured";
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`model-option-card ${isSelected ? "selected" : ""}`}
                    onClick={() => setSelectedOption(option.id)}
                  >
                    <span className={`row-icon ${isActive ? "accent" : ""}`}>
                      <OptionGlyph id={option.id} />
                    </span>
                    <span className="model-option-card-body">
                      <span className="model-option-card-title">
                        <strong>{option.label}</strong>
                      </span>
                      <span className="model-option-card-desc">
                        {option.shortDesc}
                      </span>
                      <span
                        className={`model-option-card-state ${isActive ? "active" : ""}`}
                      >
                        {isActive ? "Active · " : ""}
                        {STATE_LABEL[state]}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="provider-editor">
              <div className="provider-editor-header">
                <div className="provider-editor-title">
                  <span className={`row-icon ${isActiveOption ? "accent" : ""}`}>
                    <OptionGlyph id={selectedOption} />
                  </span>
                  <div>
                    <h2>
                      {selectedOption === "api-key"
                        ? "API Key"
                        : selectedOption === "ollama"
                          ? "Ollama"
                          : "Qwen"}
                    </h2>
                    <p>
                      {selectedOption === "api-key"
                        ? "Connect using separate credentials for Google Gemini or OpenAI-compatible APIs."
                        : selectedOption === "ollama"
                          ? "Run models locally through your Ollama desktop service."
                          : "Configure local Qwen model location, runtime, and parameters."}
                    </p>
                  </div>
                </div>

                <span
                  className={`row-status-text ${
                    currentState === "connected"
                      ? "ok"
                      : currentState === "error"
                        ? "err"
                        : ""
                  }`}
                >
                  {currentState === "connected" && <CheckCircle2 size={14} />}
                  {currentState === "error" && <AlertCircle size={14} />}
                  {currentState === "testing" && (
                    <Loader2 size={14} className="thinking-spinner" />
                  )}
                  <span>{STATE_LABEL[currentState]}</span>
                </span>
              </div>

              {/* ── PANEL A: API KEY (STRICTLY ISOLATED PER SERVICE) ────────── */}
              {selectedOption === "api-key" && (
                <>
                  <div className="field-group">
                    <span className="field-label">API service</span>
                    <div
                      className="segmented-control"
                      role="group"
                      aria-label="API service"
                    >
                      {(
                        [
                          { id: "gemini", label: "Google Gemini" },
                          {
                            id: "openai-compatible",
                            label: "OpenAI-compatible",
                          },
                        ] as Array<{ id: ApiServiceKind; label: string }>
                      ).map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          className={`segmented-btn ${currentApiService === svc.id ? "active" : ""}`}
                          onClick={() => handleSwitchApiService(svc.id)}
                        >
                          {svc.label}
                        </button>
                      ))}
                    </div>
                    <span className="field-hint">
                      Google Gemini and OpenAI-compatible store completely
                      separate API keys and are never shared across services.
                    </span>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="api-key-input">
                      {currentApiService === "gemini"
                        ? "Google Gemini API Key"
                        : "OpenAI-compatible API Key"}
                    </label>
                    <div className="input-with-action">
                      <input
                        id="api-key-input"
                        type={showKey ? "text" : "password"}
                        className="text-input mono-input"
                        value={currentApiKeyDraft}
                        onChange={(e) => {
                          const value = e.target.value;
                          setDraftKeys((prev) => ({
                            ...prev,
                            [currentApiService]: value,
                          }));
                          markDirty();
                        }}
                        placeholder={
                          currentApiService === "gemini"
                            ? "Enter Google AI Studio API key"
                            : "Enter Bearer API key"
                        }
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <button
                        type="button"
                        className="input-eye-btn"
                        onClick={() => setShowKey((s) => !s)}
                        aria-label={showKey ? "Hide API key" : "Show API key"}
                      >
                        {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    <span className="field-hint">
                      {inDesktopRuntime
                        ? "Saved securely in Windows Credential Manager when you click Save configuration. Never written to localStorage."
                        : "Browser preview mode: held in memory for this session only. On Windows desktop builds, keys persist in Windows Credential Manager."}
                    </span>
                  </div>

                  <div className="form-two-col">
                    <div className="field-group">
                      <label className="field-label" htmlFor="api-model-input">
                        Model
                      </label>
                      <input
                        id="api-model-input"
                        className="text-input mono-input"
                        value={draftConfig.apiKey.model}
                        onChange={(e) => {
                          const value = e.target.value;
                          setDraftConfig((prev) => ({
                            ...prev,
                            apiKey: {
                              ...prev.apiKey,
                              model: value,
                              serviceModels: {
                                ...prev.apiKey.serviceModels,
                                [prev.apiKey.service]: value,
                              },
                            },
                          }));
                          markDirty();
                        }}
                        placeholder={
                          currentApiService === "gemini"
                            ? DEFAULT_GEMINI_MODEL
                            : DEFAULT_OPENAI_MODEL
                        }
                      />
                    </div>

                    {currentApiService === "openai-compatible" && (
                      <div className="field-group">
                        <label className="field-label" htmlFor="api-base-url">
                          Base URL
                        </label>
                        <input
                          id="api-base-url"
                          className="text-input mono-input"
                          value={draftConfig.apiKey.baseUrl}
                          onChange={(e) => {
                            const value = e.target.value;
                            setDraftConfig((prev) => ({
                              ...prev,
                              apiKey: { ...prev.apiKey, baseUrl: value },
                            }));
                            markDirty();
                          }}
                          placeholder="https://api.openai.com/v1"
                        />
                        <span className="field-hint">
                          Desktop CSP allows{" "}
                          <span className="mono">https://api.openai.com</span>.
                          Custom third-party hosts must be added to{" "}
                          <span className="mono">connect-src</span> in{" "}
                          <span className="mono">tauri.conf.json</span>.
                        </span>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* ── PANEL B: OLLAMA ──────────────────────────────────────────── */}
              {selectedOption === "ollama" && (
                <>
                  <div className="field-group">
                    <label
                      className="field-label"
                      htmlFor="ollama-location-input"
                    >
                      Model location
                    </label>
                    <div className="path-picker-row">
                      <div className="path-picker-input">
                        <FolderOpen size={15} />
                        <input
                          id="ollama-location-input"
                          value={draftConfig.ollama.modelLocation}
                          onChange={(e) => {
                            const value = e.target.value;
                            setDraftConfig((prev) => ({
                              ...prev,
                              ollama: { ...prev.ollama, modelLocation: value },
                            }));
                            markDirty();
                          }}
                          placeholder="Select or paste local Ollama models folder (e.g. C:\Users\You\.ollama\models)"
                          spellCheck={false}
                        />
                      </div>
                      <button
                        type="button"
                        className="browse-btn"
                        onClick={handleBrowseOllama}
                      >
                        <FolderOpen size={15} />
                        <span>Browse</span>
                      </button>
                    </div>
                    {currentPickerNote && (
                      <div className="picker-note">{currentPickerNote}</div>
                    )}
                    <span className="field-hint">
                      Saved as your local{" "}
                      <span className="mono">OLLAMA_MODELS</span> directory
                      reference. Ollama serves models from the Base URL below.
                    </span>
                  </div>

                  <div className="form-two-col">
                    <div className="field-group">
                      <label className="field-label" htmlFor="ollama-url-input">
                        Connection address (Base URL)
                      </label>
                      <input
                        id="ollama-url-input"
                        className="text-input mono-input"
                        value={draftConfig.ollama.baseUrl}
                        onChange={(e) => {
                          const value = e.target.value;
                          setDraftConfig((prev) => ({
                            ...prev,
                            ollama: { ...prev.ollama, baseUrl: value },
                          }));
                          markDirty();
                        }}
                        placeholder="http://localhost:11434"
                      />
                    </div>

                    <div className="field-group">
                      <label
                        className="field-label"
                        htmlFor="ollama-model-input"
                      >
                        Model name
                      </label>
                      <input
                        id="ollama-model-input"
                        className="text-input mono-input"
                        value={draftConfig.ollama.model}
                        onChange={(e) => {
                          const value = e.target.value;
                          setDraftConfig((prev) => ({
                            ...prev,
                            ollama: { ...prev.ollama, model: value },
                          }));
                          markDirty();
                        }}
                        placeholder="llama3.2:latest"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* ── PANEL C: QWEN ────────────────────────────────────────────── */}
              {selectedOption === "qwen" && (
                <>
                  <div className="field-group">
                    <span className="field-label">Execution runtime</span>
                    <div
                      className="segmented-control"
                      role="group"
                      aria-label="Qwen runtime"
                    >
                      {(
                        [
                          { id: "ollama", label: "Via Ollama (supported)" },
                          { id: "direct", label: "Direct local file" },
                        ] as Array<{ id: QwenRuntimeMode; label: string }>
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          className={`segmented-btn ${draftConfig.qwen.runtime === mode.id ? "active" : ""}`}
                          onClick={() => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              qwen: { ...prev.qwen, runtime: mode.id },
                            }));
                            setTestResults((prev) => ({
                              ...prev,
                              qwen: undefined,
                            }));
                            markDirty();
                          }}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {draftConfig.qwen.runtime === "ollama" ? (
                    <div className="security-callout">
                      <Info size={16} />
                      <span>
                        KORA currently runs local Qwen models through{" "}
                        <strong>Ollama</strong>. Selecting a local model file or
                        folder saves the path for reference, while Ollama loads
                        and serves the model tag below.
                      </span>
                    </div>
                  ) : (
                    <div className="runtime-notice">
                      <AlertCircle size={16} />
                      <span>
                        <strong>Native loader backend required.</strong> Direct
                        loading of <span className="mono">.gguf</span> /{" "}
                        <span className="mono">.safetensors</span> files is not
                        implemented in <span className="mono">src-tauri</span>{" "}
                        yet. You can save your model path now and switch to{" "}
                        <strong>Via Ollama</strong> to run Qwen today.
                      </span>
                    </div>
                  )}

                  <div className="field-group">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <label
                        className="field-label"
                        htmlFor="qwen-location-input"
                      >
                        Model file location
                      </label>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className={`model-choice-btn ${qwenBrowseMode === "file" ? "active" : ""}`}
                          onClick={() => setQwenBrowseMode("file")}
                        >
                          File
                        </button>
                        <button
                          type="button"
                          className={`model-choice-btn ${qwenBrowseMode === "directory" ? "active" : ""}`}
                          onClick={() => setQwenBrowseMode("directory")}
                        >
                          Folder
                        </button>
                      </div>
                    </div>
                    <div className="path-picker-row">
                      <div className="path-picker-input">
                        {qwenBrowseMode === "file" ? (
                          <FileCode2 size={15} />
                        ) : (
                          <FolderOpen size={15} />
                        )}
                        <input
                          id="qwen-location-input"
                          value={draftConfig.qwen.modelLocation}
                          onChange={(e) => {
                            const value = e.target.value;
                            setDraftConfig((prev) => ({
                              ...prev,
                              qwen: { ...prev.qwen, modelLocation: value },
                            }));
                            markDirty();
                          }}
                          placeholder={
                            qwenBrowseMode === "file"
                              ? "Select or paste .gguf / .safetensors model file path"
                              : "Select or paste local Qwen model folder"
                          }
                          spellCheck={false}
                        />
                      </div>
                      <button
                        type="button"
                        className="browse-btn"
                        onClick={handleBrowseQwen}
                      >
                        <FolderOpen size={15} />
                        <span>Browse</span>
                      </button>
                    </div>
                    {draftConfig.qwen.modelLocation.trim() && (
                      <div className="selected-path-preview">
                        Selected path: {draftConfig.qwen.modelLocation.trim()}
                      </div>
                    )}
                    {currentPickerNote && (
                      <div className="picker-note">{currentPickerNote}</div>
                    )}
                  </div>

                  <div className="form-two-col">
                    <div className="field-group">
                      <label className="field-label" htmlFor="qwen-model-input">
                        Model name
                      </label>
                      <input
                        id="qwen-model-input"
                        className="text-input mono-input"
                        value={draftConfig.qwen.model}
                        onChange={(e) => {
                          const value = e.target.value;
                          setDraftConfig((prev) => ({
                            ...prev,
                            qwen: { ...prev.qwen, model: value },
                          }));
                          markDirty();
                        }}
                        placeholder="qwen2.5:7b"
                      />
                    </div>

                    {draftConfig.qwen.runtime === "ollama" && (
                      <div className="field-group">
                        <label className="field-label" htmlFor="qwen-url-input">
                          Ollama Base URL
                        </label>
                        <input
                          id="qwen-url-input"
                          className="text-input mono-input"
                          value={draftConfig.qwen.baseUrl}
                          onChange={(e) => {
                            const value = e.target.value;
                            setDraftConfig((prev) => ({
                              ...prev,
                              qwen: { ...prev.qwen, baseUrl: value },
                            }));
                            markDirty();
                          }}
                          placeholder="http://localhost:11434"
                        />
                      </div>
                    )}
                  </div>

                  <div className="form-two-col">
                    <div className="field-group">
                      <label className="field-label" htmlFor="qwen-ctx-input">
                        Context length
                      </label>
                      <input
                        id="qwen-ctx-input"
                        type="number"
                        min={512}
                        max={131072}
                        step={512}
                        className="text-input mono-input"
                        value={draftConfig.qwen.contextLength}
                        onChange={(e) => {
                          const value = Number(e.target.value) || 8192;
                          setDraftConfig((prev) => ({
                            ...prev,
                            qwen: { ...prev.qwen, contextLength: value },
                          }));
                          markDirty();
                        }}
                      />
                    </div>

                    <div className="field-group">
                      <label className="field-label" htmlFor="qwen-temp-input">
                        Temperature
                      </label>
                      <input
                        id="qwen-temp-input"
                        type="number"
                        min={0}
                        max={2}
                        step={0.1}
                        className="text-input mono-input"
                        value={draftConfig.qwen.temperature}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          setDraftConfig((prev) => ({
                            ...prev,
                            qwen: {
                              ...prev.qwen,
                              temperature: Number.isFinite(value) ? value : 0.7,
                            },
                          }));
                          markDirty();
                        }}
                      />
                    </div>
                  </div>
                </>
              )}

              {(saveError || credentialSaveError) && (
                <div className="connection-feedback err" role="alert">
                  <AlertCircle size={16} />
                  <span>{saveError || credentialSaveError}</span>
                </div>
              )}

              {currentTest && (
                <div
                  className={`connection-feedback ${currentTest.ok ? "ok" : "err"}`}
                  role="status"
                >
                  {currentTest.ok ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                  <div>
                    <span>{currentTest.message}</span>
                    {typeof currentTest.latencyMs === "number" && (
                      <span
                        className="mono"
                        style={{ opacity: 0.8, marginLeft: 8 }}
                      >
                        {currentTest.latencyMs} ms
                      </span>
                    )}
                  </div>
                </div>
              )}

              {currentTest?.models && currentTest.models.length > 0 && (
                <div className="discovered-models">
                  <span className="field-label">
                    {selectedOption === "api-key"
                      ? "Available models"
                      : "Installed Ollama models"}
                  </span>
                  <div className="discovered-model-list">
                    {currentTest.models.map((modelName) => {
                      const activeModel =
                        selectedOption === "api-key"
                          ? draftConfig.apiKey.model
                          : selectedOption === "ollama"
                            ? draftConfig.ollama.model
                            : draftConfig.qwen.model;
                      return (
                        <button
                          key={modelName}
                          type="button"
                          className={`model-choice-btn ${activeModel === modelName ? "active" : ""}`}
                          onClick={() => {
                            setDraftConfig((prev) => {
                              if (selectedOption === "api-key") {
                                return {
                                  ...prev,
                                  apiKey: {
                                    ...prev.apiKey,
                                    model: modelName,
                                    serviceModels: {
                                      ...prev.apiKey.serviceModels,
                                      [prev.apiKey.service]: modelName,
                                    },
                                  },
                                };
                              }
                              if (selectedOption === "ollama") {
                                return {
                                  ...prev,
                                  ollama: { ...prev.ollama, model: modelName },
                                };
                              }
                              return {
                                ...prev,
                                qwen: { ...prev.qwen, model: modelName },
                              };
                            });
                            markDirty();
                          }}
                        >
                          {modelName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="provider-editor-footer">
                <div className="footer-left-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleTestConnection}
                    disabled={testing}
                  >
                    {testing ? (
                      <Loader2 size={14} className="thinking-spinner" />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    <span>
                      {testing
                        ? "Testing…"
                        : selectedOption === "qwen"
                          ? "Test / load model"
                          : "Test connection"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleResetCurrentOption}
                    title="Reset this configuration to defaults"
                  >
                    <RotateCcw size={13} />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="footer-right-actions">
                  {savedNotice && (
                    <span className="save-toast">
                      <Check size={13} />
                      <span>{savedNotice}</span>
                    </span>
                  )}
                  {dirty && !savedNotice && (
                    <span className="unsaved-note">Unsaved changes</span>
                  )}
                  {!isActiveOption && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => void handleSave(true)}
                    >
                      Save & set active
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void handleSave(isActiveOption)}
                  >
                    Save configuration
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "appearance" && (
          <div className="section-block">
            <div className="page-intro">
              <p>
                Adjust workspace layout, message sending shortcuts, and default
                instructions.
              </p>
            </div>
            <div className="list-surface">
              <div className="list-row">
                <div className="list-row-main">
                  <div className="row-copy">
                    <strong>Collapse sidebar by default</strong>
                    <span>
                      Keep navigation compact on the left edge for maximum
                      writing space.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.sidebarCollapsed}
                  aria-label="Collapse sidebar by default"
                  className="toggle-btn"
                  onClick={() =>
                    onUpdatePreferences({
                      sidebarCollapsed: !preferences.sidebarCollapsed,
                    })
                  }
                >
                  <span className="toggle-thumb" />
                </button>
              </div>

              <div className="list-row">
                <div className="list-row-main">
                  <div className="row-copy">
                    <strong>Send message with Enter</strong>
                    <span>
                      Press Enter to send and Shift + Enter for a new line. When
                      off, use Ctrl + Enter to send.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.sendWithEnter}
                  aria-label="Send message with Enter"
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
                  <div className="row-copy">
                    <strong>Auto-scroll during responses</strong>
                    <span>
                      Scroll smoothly to the newest message when a response
                      arrives.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.autoScroll}
                  aria-label="Auto-scroll during responses"
                  className="toggle-btn"
                  onClick={() =>
                    onUpdatePreferences({ autoScroll: !preferences.autoScroll })
                  }
                >
                  <span className="toggle-thumb" />
                </button>
              </div>

              <div
                className="list-row"
                style={{ flexDirection: "column", alignItems: "stretch" }}
              >
                <div className="field-group">
                  <label className="field-label" htmlFor="default-system-prompt">
                    Default system instruction
                  </label>
                  <textarea
                    id="default-system-prompt"
                    className="textarea-input"
                    value={preferences.defaultSystemPrompt}
                    onChange={(e) =>
                      onUpdatePreferences({
                        defaultSystemPrompt: e.target.value,
                      })
                    }
                    placeholder="Optional instruction sent when a conversation has no project-specific instruction."
                    rows={4}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "privacy" && (
          <div className="section-block">
            <div className="page-intro">
              <p>
                Review how KORA stores workspace data and isolated provider
                credentials on your device.
              </p>
            </div>
            <div className="list-surface">
              <div className="list-row">
                <div className="list-row-main">
                  <div className="row-icon accent">
                    <ShieldCheck size={16} />
                  </div>
                  <div className="row-copy">
                    <strong>Isolated credential storage</strong>
                    <span>
                      {inDesktopRuntime
                        ? "Google Gemini and OpenAI-compatible keys are stored separately in Windows Credential Manager and never written to localStorage."
                        : "Google Gemini and OpenAI-compatible keys are isolated in memory for this browser session and never written to localStorage."}
                    </span>
                  </div>
                </div>
                {confirmClearKeys ? (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setConfirmClearKeys(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => {
                        void onClearAllCredentials();
                        setDraftKeys({ gemini: "", "openai-compatible": "" });
                        setConfirmClearKeys(false);
                      }}
                    >
                      Remove keys
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={!hasAnyKey}
                    onClick={() => setConfirmClearKeys(true)}
                  >
                    Clear keys
                  </button>
                )}
              </div>

              <div className="list-row">
                <div className="list-row-main">
                  <div className="row-copy">
                    <strong>Clear conversation history</strong>
                    <span className="tabular">
                      Permanently remove all {conversationCount} saved{" "}
                      {conversationCount === 1
                        ? "conversation"
                        : "conversations"}{" "}
                      from local workspace storage.
                    </span>
                  </div>
                </div>
                {confirmClear ? (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => {
                        onClearConversations();
                        setConfirmClear(false);
                      }}
                    >
                      Confirm clear
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={conversationCount === 0}
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 size={14} />
                    <span>Clear all</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
