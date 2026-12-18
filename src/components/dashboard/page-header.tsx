import React from "react";

export function DashboardPageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  return (
    <header className="dashboard-hero">
      <div className="dashboard-hero-row">
        <div className="dashboard-hero-body">
          {eyebrow && (
            <span className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              {eyebrow}
            </span>
          )}
          <h1 className="dashboard-hero-title">{title}</h1>
          {description && <p className="dashboard-hero-description">{description}</p>}
        </div>
        {actions && <div className="dashboard-hero-actions">{actions}</div>}
      </div>
      {meta && <div className="dashboard-hero-meta">{meta}</div>}
    </header>
  );
}
