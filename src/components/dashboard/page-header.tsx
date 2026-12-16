import React from "react";

export function DashboardPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header
      className={`dashboard-page-header ${actions ? "dashboard-page-header-row" : ""}`}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && (
          <p style={{ color: "var(--color-ink-secondary)", maxWidth: "680px" }}>{description}</p>
        )}
      </div>
      {actions && <div>{actions}</div>}
    </header>
  );
}
