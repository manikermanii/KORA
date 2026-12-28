import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Settings } from "lucide-react";
import {
  clearAllStoredApiCredentials,
  emptyApiCredentials,
  loadStoredApiCredentials,
  saveStoredApiCredential,
  type ApiCredentialsMap,
} from "./core/native/credentials";
import {
  resolveActiveProfile,
  type ApiServiceKind,
  type ModelOptionId,
  type ModelsConfig,
} from "./core/providers/config";
import {
  createProviderAdapter,
  type ConnectionState,
} from "./core/providers/client";
import type { ChatMessage } from "./core/providers/types";
import {
  createConversation,
  deriveConversationTitle,
  loadWorkspace,
  navEntriesEqual,
  saveWorkspace,
  type ActiveView,
  type Conversation,
  type NavEntry,
  type Project,
  type SettingsTab,
  type WorkspacePreferences,
} from "./core/workspace";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { CommandPalette } from "./components/CommandPalette";
import { PageHeader, type BreadcrumbSegment } from "./components/PageHeader";
import { ProjectsView } from "./components/ProjectsView";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { ToolsView } from "./components/ToolsView";

const SETTINGS_TAB_LABELS: Record<SettingsTab, string> = {
  models: "Models",
  appearance: "Appearance",
  privacy: "Privacy",
};

export default function App() {
  const initial = useMemo(() => loadWorkspace(), []);

  // Real navigation history stack (prevents duplicate entries & loops)
  const initialEntry: NavEntry = {
    view: "chat",
    settingsTab: "models",
    projectId: null,
    conversationId: initial.conversations[0]?.id ?? null,
    projectEditor: null,
  };
  const [navStack, setNavStack] = useState<NavEntry[]>([initialEntry]);
  const currentNav = navStack[navStack.length - 1];

  const [conversations, setConversations] = useState<Conversation[]>(
    initial.conversations,
  );
  const [projects, setProjects] = useState<Project[]>(initial.projects);
  const [modelsConfig, setModelsConfig] = useState<ModelsConfig>(
    initial.modelsConfig,
  );
  const [preferences, setPreferences] = useState<WorkspacePreferences>(
    initial.preferences,
  );

  // Strictly isolated API keys per service — stored in Windows Credential Manager
  // on desktop, or in memory only outside Tauri. Never written to localStorage.
  const [apiCredentials, setApiCredentials] = useState<ApiCredentialsMap>({
    ...emptyApiCredentials,
  });
  const [credentialSaveError, setCredentialSaveError] = useState<string | null>(
    null,
  );
  const [connectionStates, setConnectionStates] = useState<
    Record<ModelOptionId, ConnectionState>
  >({
    "api-key": "unconfigured",
    ollama: "unconfigured",
    qwen: "unconfigured",
  });

  // Hydrate API keys from OS credential store on desktop startup.
  useEffect(() => {
    let cancelled = false;
    void loadStoredApiCredentials().then((loaded) => {
      if (!cancelled) {
        setApiCredentials(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Persist non-sensitive workspace state only (never API keys).
  useEffect(() => {
    saveWorkspace({
      conversations,
      projects,
      modelsConfig,
      preferences,
    });
  }, [conversations, projects, modelsConfig, preferences]);

  const activeView: ActiveView = currentNav.view;
  const activeSettingsTab: SettingsTab = currentNav.settingsTab ?? "models";
  const activeConversationId = currentNav.conversationId ?? null;
  const activeProjectId = currentNav.projectId ?? null;
  const activeProjectEditor = currentNav.projectEditor ?? null;

  const activeProvider = useMemo(
    () => resolveActiveProfile(modelsConfig),
    [modelsConfig],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  );

  const activeProject = useMemo(() => {
    const pid = activeConversation?.projectId ?? activeProjectId;
    return pid ? projects.find((p) => p.id === pid) ?? null : null;
  }, [activeConversation, activeProjectId, projects]);

  /** Push a new navigation entry while preventing duplicates and trivial back-and-forth loops. */
  const navigateTo = useCallback((next: NavEntry) => {
    setNavStack((prev) => {
      const top = prev[prev.length - 1];
      if (navEntriesEqual(top, next)) return prev;
      // Avoid A -> B -> A loop growth when jumping right back to previous item
      if (prev.length >= 2 && navEntriesEqual(prev[prev.length - 2], next)) {
        return prev.slice(0, -1);
      }
      return [...prev.slice(-24), next];
    });
  }, []);

  const handleBack = useCallback(() => {
    abortRef.current?.abort();
    setIsLoading(false);
    setChatError(null);

    setNavStack((prev) => {
      if (prev.length > 1) {
        return prev.slice(0, -1);
      }
      const current = prev[0];
      // Logical fallback when history stack has only 1 entry on a sub-page
      if (current.view === "projects" && current.projectEditor) {
        return [{ view: "projects", projectEditor: null }];
      }
      if (current.view !== "chat") {
        return [{ view: "chat", projectId: null, conversationId: activeConversationId }];
      }
      return prev;
    });
  }, [activeConversationId]);

  const handleSelectView = useCallback(
    (view: ActiveView, settingsTab?: SettingsTab) => {
      setChatError(null);
      if (view === "settings") {
        navigateTo({
          view: "settings",
          settingsTab: settingsTab ?? "models",
        });
      } else if (view === "projects") {
        navigateTo({
          view: "projects",
          projectEditor: null,
        });
      } else if (view === "tools") {
        navigateTo({ view: "tools" });
      } else {
        navigateTo({
          view: "chat",
          projectId: activeProjectId,
          conversationId: activeConversationId,
        });
      }
    },
    [navigateTo, activeProjectId, activeConversationId],
  );

  const handleNewChat = useCallback(
    (projectId: string | null = null) => {
      abortRef.current?.abort();
      setIsLoading(false);
      setChatError(null);
      setDraft("");
      const next = createConversation(projectId);
      setConversations((prev) => [next, ...prev]);
      navigateTo({
        view: "chat",
        projectId,
        conversationId: next.id,
      });
    },
    [navigateTo],
  );

  const handleToggleSidebar = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      sidebarCollapsed: !prev.sidebarCollapsed,
    }));
  }, []);

  // Global keyboard shortcuts (Ctrl/Cmd+K, Ctrl/Cmd+B)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        handleToggleSidebar();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleSidebar]);

  function handleSelectConversation(id: string) {
    abortRef.current?.abort();
    setIsLoading(false);
    setChatError(null);
    const target = conversations.find((c) => c.id === id);
    navigateTo({
      view: "chat",
      projectId: target?.projectId ?? null,
      conversationId: id,
    });
  }

  function handleRenameConversation(id: string, title: string) {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, title, updatedAt: Date.now() } : c,
      ),
    );
  }

  function handleDeleteConversation(id: string) {
    const remaining = conversations.filter((c) => c.id !== id);
    setConversations(remaining);
    if (activeConversationId === id) {
      const nextId = remaining[0]?.id ?? null;
      setNavStack((stack) =>
        stack.map((entry) =>
          entry.conversationId === id
            ? { ...entry, conversationId: nextId }
            : entry,
        ),
      );
      setChatError(null);
    }
  }

  function handleClearConversations() {
    abortRef.current?.abort();
    setIsLoading(false);
    setChatError(null);
    setConversations([]);
    setNavStack((stack) =>
      stack.map((entry) => ({ ...entry, conversationId: null })),
    );
  }

  function handleCreateProject(data: {
    name: string;
    description: string;
    systemPrompt: string;
  }) {
    const now = Date.now();
    const project: Project = {
      id: crypto.randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [project, ...prev]);
  }

  function handleUpdateProject(
    id: string,
    data: { name: string; description: string; systemPrompt: string },
  ) {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, ...data, updatedAt: Date.now() } : p,
      ),
    );
  }

  function handleDeleteProject(id: string) {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setConversations((prev) =>
      prev.map((c) => (c.projectId === id ? { ...c, projectId: null } : c)),
    );
    setNavStack((stack) =>
      stack.map((entry) =>
        entry.projectId === id || entry.projectEditor === id
          ? { ...entry, projectId: null, projectEditor: null }
          : entry,
      ),
    );
  }

  function handleOpenProjectChat(projectId: string) {
    const existing = conversations
      .filter((c) => c.projectId === projectId)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (existing) {
      setChatError(null);
      navigateTo({
        view: "chat",
        projectId,
        conversationId: existing.id,
      });
    } else {
      handleNewChat(projectId);
    }
  }

  function handleSelectModelOption(optionId: ModelOptionId) {
    setModelsConfig((prev) => ({
      ...prev,
      activeOption: optionId,
    }));
    setChatError(null);
  }

  async function handleSaveModelsConfig(
    nextConfig: ModelsConfig,
    nextCredentials: ApiCredentialsMap,
    changedServices: ApiServiceKind[],
  ): Promise<{ persistedToOs: boolean; error?: string }> {
    setModelsConfig(nextConfig);
    setApiCredentials(nextCredentials);
    setChatError(null);
    setCredentialSaveError(null);

    let persistedToOs = false;
    let firstError: string | undefined;

    for (const service of changedServices) {
      const res = await saveStoredApiCredential(
        service,
        nextCredentials[service],
      );
      if (res.persisted) persistedToOs = true;
      if (res.error && !firstError) firstError = res.error;
    }

    if (firstError) {
      setCredentialSaveError(firstError);
    }
    return { persistedToOs, error: firstError };
  }

  async function handleClearAllCredentials() {
    setApiCredentials({ ...emptyApiCredentials });
    const res = await clearAllStoredApiCredentials();
    if (res.error) {
      setCredentialSaveError(res.error);
    }
  }

  function handleConnectionResult(
    optionId: ModelOptionId,
    state: ConnectionState,
  ) {
    setConnectionStates((prev) => ({ ...prev, [optionId]: state }));
  }

  function handleUpdatePreferences(patch: Partial<WorkspacePreferences>) {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }

  async function runCompletion(conversationId: string, history: ChatMessage[]) {
    const optionId = modelsConfig.activeOption;

    // Honest guard for unimplemented direct local Qwen file loader
    if (optionId === "qwen" && modelsConfig.qwen.runtime === "direct") {
      setChatError(
        "Direct local Qwen file loading is not implemented in the Rust backend yet. Switch Qwen runtime to Via Ollama in Settings / Models to send messages.",
      );
      setConnectionStates((prev) => ({ ...prev, qwen: "error" }));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setChatError(null);

    const systemInstruction =
      activeProject?.systemPrompt?.trim() ||
      preferences.defaultSystemPrompt.trim();

    try {
      const apiKeyForActiveService =
        optionId === "api-key"
          ? apiCredentials[modelsConfig.apiKey.service]
          : undefined;
      const adapter = createProviderAdapter(
        activeProvider,
        apiKeyForActiveService,
        systemInstruction,
        optionId === "qwen"
          ? {
              contextLength: modelsConfig.qwen.contextLength,
              temperature: modelsConfig.qwen.temperature,
            }
          : undefined,
      );
      const reply = await adapter.send(history, controller.signal);

      if (controller.signal.aborted) return;

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: reply,
        createdAt: Date.now(),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                messages: [...c.messages, assistantMsg],
                updatedAt: assistantMsg.createdAt,
              }
            : c,
        ),
      );
      setConnectionStates((prev) => ({
        ...prev,
        [optionId]: "connected",
      }));
    } catch (err) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error ? err.message : "Failed to get a response.";
      setChatError(message);
      setConnectionStates((prev) => ({
        ...prev,
        [optionId]: "error",
      }));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsLoading(false);
      }
    }
  }

  function handleSend(overrideText?: string) {
    const content = (overrideText ?? draft).trim();
    if (!content || isLoading) return;

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
      createdAt: now,
    };

    let targetId = activeConversationId;
    let nextHistory: ChatMessage[] = [];

    if (!targetId || !conversations.some((c) => c.id === targetId)) {
      const created: Conversation = {
        id: crypto.randomUUID(),
        title: deriveConversationTitle(content),
        projectId: activeProjectId,
        messages: [userMsg],
        createdAt: now,
        updatedAt: now,
      };
      targetId = created.id;
      nextHistory = [userMsg];
      setConversations((prev) => [created, ...prev]);
      setNavStack((prev) =>
        prev.map((entry, idx) =>
          idx === prev.length - 1
            ? { ...entry, conversationId: created.id }
            : entry,
        ),
      );
    } else {
      const existing = conversations.find((c) => c.id === targetId)!;
      nextHistory = [...existing.messages, userMsg];
      const nextTitle =
        existing.messages.length === 0
          ? deriveConversationTitle(content)
          : existing.title;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? { ...c, title: nextTitle, messages: nextHistory, updatedAt: now }
            : c,
        ),
      );
    }

    if (!overrideText) setDraft("");
    void runCompletion(targetId, nextHistory);
  }

  function handleStop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
  }

  function handleRetry() {
    if (!activeConversation || activeConversation.messages.length === 0) return;
    void runCompletion(activeConversation.id, activeConversation.messages);
  }

  // ── Compute consistent PageHeader metadata for EVERY view ───────────────
  const currentMessages = activeConversation?.messages ?? [];
  const isRootHomeChat =
    activeView === "chat" && !activeProject && navStack.length <= 1;

  let headerTitle = "Chat";
  let breadcrumbs: BreadcrumbSegment[] = [{ label: "Chat" }];
  let showBack = !isRootHomeChat;
  let rightSlot: React.ReactNode = null;

  if (activeView === "chat") {
    const convTitle =
      activeConversation && activeConversation.messages.length > 0
        ? activeConversation.title
        : null;
    if (activeProject) {
      headerTitle = convTitle ?? activeProject.name;
      breadcrumbs = [
        {
          label: "Projects",
          onClick: () => handleSelectView("projects"),
        },
        {
          label: activeProject.name,
          onClick: convTitle
            ? () => handleOpenProjectChat(activeProject.id)
            : undefined,
        },
        ...(convTitle ? [{ label: convTitle }] : []),
      ];
      showBack = true;
    } else if (convTitle) {
      headerTitle = convTitle;
      breadcrumbs = [
        {
          label: "Chat",
          onClick: () => handleNewChat(null),
        },
        { label: convTitle },
      ];
    } else {
      headerTitle = "Chat";
      breadcrumbs = [{ label: "Chat" }];
    }
  } else if (activeView === "projects") {
    showBack = true;
    if (activeProjectEditor) {
      const target =
        activeProjectEditor === "create"
          ? null
          : projects.find((p) => p.id === activeProjectEditor) ?? null;
      headerTitle = target ? target.name : "New Project";
      breadcrumbs = [
        {
          label: "Projects",
          onClick: () => navigateTo({ view: "projects", projectEditor: null }),
        },
        { label: target ? target.name : "New Project" },
      ];
    } else {
      headerTitle = "Projects";
      breadcrumbs = [{ label: "Projects" }];
      rightSlot = (
        <button
          type="button"
          className="btn-primary"
          style={{ height: 34, padding: "0 13px" }}
          onClick={() => navigateTo({ view: "projects", projectEditor: "create" })}
        >
          <Plus size={14} />
          <span>New project</span>
        </button>
      );
    }
  } else if (activeView === "tools") {
    showBack = true;
    headerTitle = "Tools";
    breadcrumbs = [{ label: "Tools" }];
    rightSlot = (
      <button
        type="button"
        className="btn-secondary"
        style={{ height: 34, padding: "0 12px" }}
        onClick={() => handleSelectView("settings", "models")}
      >
        <Settings size={14} />
        <span>Models</span>
      </button>
    );
  } else if (activeView === "settings") {
    showBack = true;
    headerTitle = SETTINGS_TAB_LABELS[activeSettingsTab];
    breadcrumbs = [
      {
        label: "Settings",
        onClick:
          activeSettingsTab !== "models"
            ? () => navigateTo({ view: "settings", settingsTab: "models" })
            : undefined,
      },
      { label: SETTINGS_TAB_LABELS[activeSettingsTab] },
    ];
  }

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={preferences.sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        activeView={activeView}
        onSelectView={(v) => handleSelectView(v)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={handleOpenProjectChat}
        modelsConfig={modelsConfig}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenModelSettings={() => handleSelectView("settings", "models")}
      />

      <main className="main-panel">
        <PageHeader
          title={headerTitle}
          breadcrumbs={breadcrumbs}
          showBack={showBack}
          onBack={handleBack}
          sidebarCollapsed={preferences.sidebarCollapsed}
          onExpandSidebar={handleToggleSidebar}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          rightSlot={rightSlot}
        />

        {activeView === "chat" && (
          <ChatWorkspace
            messages={currentMessages}
            draft={draft}
            onDraftChange={setDraft}
            onSend={handleSend}
            onStop={handleStop}
            onRetry={handleRetry}
            isLoading={isLoading}
            error={chatError}
            provider={activeProvider}
            modelsConfig={modelsConfig}
            onSelectModelOption={handleSelectModelOption}
            connectionState={connectionStates[modelsConfig.activeOption]}
            activeProject={activeProject}
            sendWithEnter={preferences.sendWithEnter}
            autoScroll={preferences.autoScroll}
            onOpenSettings={() => handleSelectView("settings", "models")}
          />
        )}

        {activeView === "projects" && (
          <ProjectsView
            projects={projects}
            conversations={conversations}
            editorMode={activeProjectEditor}
            onOpenEditor={(mode) =>
              navigateTo({ view: "projects", projectEditor: mode })
            }
            onCloseEditor={() =>
              navigateTo({ view: "projects", projectEditor: null })
            }
            onCreateProject={handleCreateProject}
            onUpdateProject={handleUpdateProject}
            onDeleteProject={handleDeleteProject}
            onOpenProjectChat={handleOpenProjectChat}
          />
        )}

        {activeView === "tools" && (
          <ToolsView
            connectionStates={connectionStates}
            preferences={preferences}
            onUpdatePreferences={handleUpdatePreferences}
          />
        )}

        {activeView === "settings" && (
          <SettingsView
            activeTab={activeSettingsTab}
            onChangeTab={(tab) =>
              navigateTo({ view: "settings", settingsTab: tab })
            }
            modelsConfig={modelsConfig}
            apiCredentials={apiCredentials}
            credentialSaveError={credentialSaveError}
            connectionStates={connectionStates}
            preferences={preferences}
            conversationCount={
              conversations.filter((c) => c.messages.length > 0).length
            }
            onSaveModelsConfig={handleSaveModelsConfig}
            onClearAllCredentials={handleClearAllCredentials}
            onConnectionResult={handleConnectionResult}
            onUpdatePreferences={handleUpdatePreferences}
            onClearConversations={handleClearConversations}
          />
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        conversations={conversations}
        modelsConfig={modelsConfig}
        onNewChat={() => handleNewChat(activeProjectId)}
        onSelectView={(v) => handleSelectView(v)}
        onSelectConversation={handleSelectConversation}
        onSelectModelOption={handleSelectModelOption}
        onToggleSidebar={handleToggleSidebar}
      />
    </div>
  );
}
