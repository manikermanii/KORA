import { useState } from "react";
import {
  Check,
  Folder,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Settings,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  getOptionDisplayModel,
  getOptionDisplayName,
  type ModelsConfig,
} from "../core/providers/config";
import {
  groupConversationsByDate,
  type ActiveView,
  type Conversation,
  type Project,
} from "../core/workspace";
import { KoraMark } from "./KoraMark";
import { ModelOptionIcon } from "./PageHeader";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: (projectId?: string | null) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  modelsConfig: ModelsConfig;
  onOpenCommandPalette: () => void;
  onOpenModelSettings: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  activeView,
  onSelectView,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  projects,
  activeProjectId,
  onSelectProject,
  modelsConfig,
  onOpenCommandPalette,
  onOpenModelSettings,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const groups = groupConversationsByDate(
    conversations.filter((c) => c.messages.length > 0),
  );

  function startRename(conv: Conversation) {
    setEditingId(conv.id);
    setEditingTitle(conv.title);
  }

  function commitRename() {
    if (editingId && editingTitle.trim()) {
      onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle("");
  }

  return (
    <aside
      className={`sidebar ${collapsed ? "collapsed" : ""}`}
      aria-label="Primary navigation"
    >
      <div className="sidebar-header">
        {!collapsed && (
          <button
            type="button"
            className="brand-button"
            onClick={() => onSelectView("chat")}
            aria-label="KORA AI home"
          >
            <span className="brand-mark">
              <KoraMark size={15} />
            </span>
            <span className="brand-wordmark">
              KORA<span>AI</span>
            </span>
          </button>
        )}
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={onToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen size={17} />
          ) : (
            <PanelLeftClose size={17} />
          )}
        </button>
      </div>

      <button
        type="button"
        className="new-chat-btn"
        onClick={() => onNewChat(activeProjectId)}
        title="New chat"
      >
        <Plus size={15} />
        {!collapsed && (
          <>
            <span>New chat</span>
            <span
              className="shortcut"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCommandPalette();
              }}
              title="Open command palette"
            >
              Ctrl K
            </span>
          </>
        )}
      </button>

      <nav className="sidebar-nav" aria-label="Workspace views">
        <button
          type="button"
          className={`nav-item ${activeView === "chat" ? "active" : ""}`}
          onClick={() => onSelectView("chat")}
          title="Chat"
        >
          <MessageSquare size={16} />
          {!collapsed && <span>Chat</span>}
        </button>
        <button
          type="button"
          className={`nav-item ${activeView === "projects" ? "active" : ""}`}
          onClick={() => onSelectView("projects")}
          title="Projects"
        >
          <Folder size={16} />
          {!collapsed && (
            <>
              <span>Projects</span>
              {projects.length > 0 && (
                <span className="nav-count">{projects.length}</span>
              )}
            </>
          )}
        </button>
        <button
          type="button"
          className={`nav-item ${activeView === "tools" ? "active" : ""}`}
          onClick={() => onSelectView("tools")}
          title="Tools"
        >
          <Wrench size={16} />
          {!collapsed && <span>Tools</span>}
        </button>
      </nav>

      {!collapsed && (
        <>
          <div className="sidebar-divider" />

          <div className="sidebar-scroll">
            <div className="sidebar-section">
              <div className="sidebar-section-header">
                <span>Projects</span>
                <button
                  type="button"
                  className="sidebar-mini-action"
                  onClick={() => onSelectView("projects")}
                  title="Manage projects"
                  aria-label="Manage projects"
                >
                  <Plus size={13} />
                </button>
              </div>
              {projects.length === 0 ? (
                <div className="sidebar-empty-hint">
                  No projects yet. Group related chats with shared context.
                </div>
              ) : (
                projects.slice(0, 5).map((project) => (
                  <div
                    key={project.id}
                    className={`history-row ${activeProjectId === project.id && activeView === "chat" ? "active" : ""}`}
                  >
                    <button
                      type="button"
                      className="history-select"
                      onClick={() => onSelectProject(project.id)}
                    >
                      <Folder size={13} />
                      <span className="history-title">{project.name}</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="sidebar-section">
              <div className="sidebar-section-header">
                <span>History</span>
              </div>
              {groups.length === 0 ? (
                <div className="sidebar-empty-hint">
                  Your conversations will appear here.
                </div>
              ) : (
                groups.map((group) => (
                  <div key={group.label} className="sidebar-section">
                    <div
                      className="sidebar-section-header"
                      style={{ paddingTop: 6, fontSize: 11 }}
                    >
                      <span>{group.label}</span>
                    </div>
                    {group.items.map((conv) => (
                      <div
                        key={conv.id}
                        className={`history-row ${conv.id === activeConversationId && activeView === "chat" ? "active" : ""}`}
                      >
                        {editingId === conv.id ? (
                          <>
                            <input
                              className="history-rename-input"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitRename();
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              onBlur={commitRename}
                              autoFocus
                              aria-label="Rename conversation"
                            />
                            <div
                              className="history-actions"
                              style={{ opacity: 1 }}
                            >
                              <button
                                type="button"
                                className="history-action-btn"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  commitRename();
                                }}
                                aria-label="Save title"
                              >
                                <Check size={12} />
                              </button>
                              <button
                                type="button"
                                className="history-action-btn"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setEditingId(null);
                                }}
                                aria-label="Cancel rename"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="history-select"
                              onClick={() => onSelectConversation(conv.id)}
                              title={conv.title}
                            >
                              <span className="history-title">
                                {conv.title}
                              </span>
                            </button>
                            <div className="history-actions">
                              <button
                                type="button"
                                className="history-action-btn"
                                onClick={() => startRename(conv)}
                                title="Rename"
                                aria-label={`Rename ${conv.title}`}
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                className="history-action-btn delete"
                                onClick={() => onDeleteConversation(conv.id)}
                                title="Delete"
                                aria-label={`Delete ${conv.title}`}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      <div className="sidebar-footer">
        <button
          type="button"
          className={`nav-item ${activeView === "settings" ? "active" : ""}`}
          onClick={() => onSelectView("settings")}
          title="Settings"
        >
          <Settings size={16} />
          {!collapsed && <span>Settings</span>}
        </button>

        {!collapsed && (
          <button
            type="button"
            className="provider-footer-btn"
            onClick={onOpenModelSettings}
            title="Configure active model source"
          >
            <div className="workspace-avatar">
              <ModelOptionIcon id={modelsConfig.activeOption} size={14} />
            </div>
            <div className="provider-footer-meta">
              <strong>{getOptionDisplayName(modelsConfig.activeOption)}</strong>
              <span className="mono">
                {getOptionDisplayModel(modelsConfig, modelsConfig.activeOption)}
              </span>
            </div>
          </button>
        )}
      </div>
    </aside>
  );
}
