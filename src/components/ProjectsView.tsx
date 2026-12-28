import { useEffect, useState } from "react";
import {
  ArrowRight,
  Folder,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { Conversation, Project } from "../core/workspace";

interface ProjectsViewProps {
  projects: Project[];
  conversations: Conversation[];
  /** Controlled by App navigation stack: null = list, "create" = new form, string = editing project ID */
  editorMode: "create" | string | null;
  onOpenEditor: (mode: "create" | string) => void;
  onCloseEditor: () => void;
  onCreateProject: (data: {
    name: string;
    description: string;
    systemPrompt: string;
  }) => void;
  onUpdateProject: (
    id: string,
    data: { name: string; description: string; systemPrompt: string },
  ) => void;
  onDeleteProject: (id: string) => void;
  onOpenProjectChat: (projectId: string) => void;
}

export function ProjectsView({
  projects,
  conversations,
  editorMode,
  onOpenEditor,
  onCloseEditor,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onOpenProjectChat,
}: ProjectsViewProps) {
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const editingProject =
    editorMode && editorMode !== "create"
      ? projects.find((p) => p.id === editorMode) ?? null
      : null;

  useEffect(() => {
    if (editorMode === "create") {
      setName("");
      setDescription("");
      setSystemPrompt("");
      setFormError(null);
    } else if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setSystemPrompt(editingProject.systemPrompt);
      setFormError(null);
    }
  }, [editorMode, editingProject?.id]);

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q)
    );
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError("Project name is required.");
      return;
    }
    const payload = {
      name: trimmedName,
      description: description.trim(),
      systemPrompt: systemPrompt.trim(),
    };
    if (editingProject) {
      onUpdateProject(editingProject.id, payload);
    } else {
      onCreateProject(payload);
    }
    onCloseEditor();
  }

  return (
    <section className="page-scroll" aria-label="Projects">
      <div className="page-container">
        {editorMode ? (
          <form className="editor-panel" onSubmit={handleSubmit}>
            <div className="editor-panel-header">
              <h2>
                {editingProject ? `Edit ${editingProject.name}` : "New project"}
              </h2>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="project-name">
                Project name
              </label>
              <input
                id="project-name"
                className="text-input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. Desktop Release, Research Notes, Product Writing"
                autoFocus
              />
              {formError && (
                <span className="field-hint" style={{ color: "#f87171" }}>
                  {formError}
                </span>
              )}
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="project-desc">
                Description
              </label>
              <input
                id="project-desc"
                className="text-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary of what belongs in this project"
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="project-prompt">
                Project instructions
              </label>
              <textarea
                id="project-prompt"
                className="textarea-input"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Optional system instruction sent with messages in this project."
                rows={4}
              />
            </div>

            <div className="editor-panel-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={onCloseEditor}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                {editingProject ? "Save project" : "Create project"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="page-intro">
              <p>
                Organize related conversations with shared instructions and
                context.
              </p>
            </div>

            {projects.length > 0 && (
              <div className="view-toolbar">
                <div className="search-field">
                  <Search size={14} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search projects…"
                    aria-label="Search projects"
                  />
                </div>
              </div>
            )}

            {projects.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">
                  <Folder size={20} />
                </div>
                <h3>No projects created yet</h3>
                <p>
                  Create a project to keep conversations focused around a
                  specific topic, codebase, or recurring workflow.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onOpenEditor("create")}
                >
                  <Plus size={15} />
                  <span>Create first project</span>
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">
                  <Search size={18} />
                </div>
                <h3>No matching projects</h3>
                <p>No projects match “{query}”.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setQuery("")}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="project-grid">
                {filtered.map((project) => {
                  const chatCount = conversations.filter(
                    (c) => c.projectId === project.id && c.messages.length > 0,
                  ).length;
                  return (
                    <article key={project.id} className="project-item">
                      <div className="project-item-head">
                        <h3>{project.name}</h3>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            className="history-action-btn"
                            onClick={() => onOpenEditor(project.id)}
                            title="Edit project"
                            aria-label={`Edit ${project.name}`}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="history-action-btn delete"
                            onClick={() => onDeleteProject(project.id)}
                            title="Delete project"
                            aria-label={`Delete ${project.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <p>
                        {project.description ||
                          "No description added for this project."}
                      </p>
                      <div className="project-meta">
                        <span>
                          {chatCount}{" "}
                          {chatCount === 1 ? "conversation" : "conversations"}
                        </span>
                        {project.systemPrompt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Custom instructions</span>
                          </>
                        )}
                      </div>
                      <div className="project-item-footer">
                        <span className="field-hint tabular">
                          Updated{" "}
                          {new Date(project.updatedAt).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "numeric",
                            },
                          )}
                        </span>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => onOpenProjectChat(project.id)}
                        >
                          <span>Open chat</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
