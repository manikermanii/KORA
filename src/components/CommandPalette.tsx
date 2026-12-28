import { useEffect, useMemo, useState } from "react";
import {
  Folder,
  MessageSquare,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Wrench,
} from "lucide-react";
import {
  MODEL_OPTIONS,
  getOptionDisplayModel,
  type ModelOptionId,
  type ModelsConfig,
} from "../core/providers/config";
import type { ActiveView, Conversation } from "../core/workspace";
import { ModelOptionIcon } from "./PageHeader";

interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  modelsConfig: ModelsConfig;
  onNewChat: () => void;
  onSelectView: (view: ActiveView) => void;
  onSelectConversation: (id: string) => void;
  onSelectModelOption: (optionId: ModelOptionId) => void;
  onToggleSidebar: () => void;
}

export function CommandPalette({
  open,
  onClose,
  conversations,
  modelsConfig,
  onNewChat,
  onSelectView,
  onSelectConversation,
  onSelectModelOption,
  onToggleSidebar,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const items: PaletteEntry[] = [
      {
        id: "action-new-chat",
        group: "Actions",
        label: "New chat",
        icon: <Plus size={15} />,
        run: () => onNewChat(),
      },
      {
        id: "action-toggle-sidebar",
        group: "Actions",
        label: "Toggle sidebar",
        icon: <PanelLeft size={15} />,
        run: () => onToggleSidebar(),
      },
      {
        id: "nav-chat",
        group: "Navigation",
        label: "Go to Chat",
        icon: <MessageSquare size={15} />,
        run: () => onSelectView("chat"),
      },
      {
        id: "nav-projects",
        group: "Navigation",
        label: "Go to Projects",
        icon: <Folder size={15} />,
        run: () => onSelectView("projects"),
      },
      {
        id: "nav-tools",
        group: "Navigation",
        label: "Go to Tools",
        icon: <Wrench size={15} />,
        run: () => onSelectView("tools"),
      },
      {
        id: "nav-settings",
        group: "Navigation",
        label: "Go to Settings",
        icon: <Settings size={15} />,
        run: () => onSelectView("settings"),
      },
      ...MODEL_OPTIONS.map((option) => ({
        id: `model-${option.id}`,
        group: "Switch model source",
        label: option.label,
        meta:
          option.id === modelsConfig.activeOption
            ? `Active · ${getOptionDisplayModel(modelsConfig, option.id)}`
            : getOptionDisplayModel(modelsConfig, option.id),
        icon: <ModelOptionIcon id={option.id} size={14} />,
        run: () => onSelectModelOption(option.id),
      })),
      ...conversations
        .filter((c) => c.messages.length > 0)
        .slice(0, 8)
        .map((conv) => ({
          id: `conv-${conv.id}`,
          group: "Recent conversations",
          label: conv.title,
          icon: <MessageSquare size={14} />,
          run: () => onSelectConversation(conv.id),
        })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.meta?.toLowerCase().includes(q) ?? false),
    );
  }, [
    conversations,
    modelsConfig,
    query,
    onNewChat,
    onSelectView,
    onSelectConversation,
    onSelectModelOption,
    onToggleSidebar,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function execute(entry: PaletteEntry | undefined) {
    if (!entry) return;
    entry.run();
    onClose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((idx) => (entries.length ? (idx + 1) % entries.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((idx) =>
        entries.length ? (idx - 1 + entries.length) % entries.length : 0,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(entries[activeIndex]);
    }
  }

  const grouped: Array<{
    label: string;
    items: Array<{ entry: PaletteEntry; index: number }>;
  }> = [];
  entries.forEach((entry, index) => {
    const existing = grouped.find((g) => g.label === entry.group);
    if (existing) {
      existing.items.push({ entry, index });
    } else {
      grouped.push({ label: entry.group, items: [{ entry, index }] });
    }
  });

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className="palette-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleKeyDown}
      >
        <div className="palette-input-row">
          <Search size={16} />
          <input
            className="palette-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations, switch model source, or jump to a view…"
            autoFocus
          />
          <span className="palette-esc">Esc</span>
        </div>

        <div className="palette-list">
          {entries.length === 0 ? (
            <div className="palette-empty">No commands match “{query}”.</div>
          ) : (
            grouped.map((group) => (
              <div key={group.label}>
                <div className="palette-group-label">{group.label}</div>
                {group.items.map(({ entry, index }) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`palette-item ${index === activeIndex ? "selected" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => execute(entry)}
                  >
                    {entry.icon}
                    <span>{entry.label}</span>
                    {entry.meta && (
                      <span className="palette-meta">{entry.meta}</span>
                    )}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
