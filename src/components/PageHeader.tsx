import {
  ArrowLeft,
  Cpu,
  KeyRound,
  PanelLeftOpen,
  Search,
} from "lucide-react";
import type { ModelOptionId } from "../core/providers/config";
import { KoraMark } from "./KoraMark";

export interface BreadcrumbSegment {
  label: string;
  onClick?: () => void;
}

interface PageHeaderProps {
  title: string;
  breadcrumbs: BreadcrumbSegment[];
  showBack: boolean;
  onBack: () => void;
  backLabel?: string;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onOpenCommandPalette: () => void;
  rightSlot?: React.ReactNode;
}

export function ModelOptionIcon({
  id,
  size = 15,
}: {
  id: ModelOptionId;
  size?: number;
}) {
  if (id === "api-key") return <KeyRound size={size} />;
  if (id === "ollama") return <Cpu size={size} />;
  return <KoraMark size={size} />;
}

export function PageHeader({
  title,
  breadcrumbs,
  showBack,
  onBack,
  backLabel = "Go back",
  sidebarCollapsed,
  onExpandSidebar,
  onOpenCommandPalette,
  rightSlot,
}: PageHeaderProps) {
  return (
    <header className="page-topbar">
      <div className="page-topbar-left">
        {sidebarCollapsed && (
          <button
            type="button"
            className="icon-btn"
            onClick={onExpandSidebar}
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen size={17} />
          </button>
        )}

        {showBack && (
          <button
            type="button"
            className="back-btn"
            onClick={onBack}
            title={backLabel}
            aria-label={backLabel}
          >
            <ArrowLeft size={16} />
          </button>
        )}

        <div className="page-topbar-titles">
          {breadcrumbs.length > 1 && (
            <nav className="breadcrumb-row" aria-label="Breadcrumb">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${idx}`} className="breadcrumb-item">
                    {idx > 0 && (
                      <span className="breadcrumb-sep" aria-hidden="true">
                        /
                      </span>
                    )}
                    {crumb.onClick && !isLast ? (
                      <button
                        type="button"
                        className="breadcrumb-link"
                        onClick={crumb.onClick}
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span className={isLast ? "breadcrumb-current" : ""}>
                        {crumb.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          )}
          <h1 className="page-topbar-title">{title}</h1>
        </div>
      </div>

      <div className="page-topbar-right">
        {rightSlot}

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenCommandPalette}
          title="Search and commands (Ctrl+K)"
          aria-label="Open command palette"
        >
          <Search size={16} />
        </button>
      </div>
    </header>
  );
}
