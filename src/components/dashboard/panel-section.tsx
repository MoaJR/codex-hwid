import React from "react";

export function PanelSection({
  title,
  subtitle,
  icon,
  actions,
  children,
  flush = false,
  id,
  ariaLabel,
}: {
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
  id?: string;
  ariaLabel?: string;
}) {
  const titleId = id ? `${id}-titulo` : undefined;
  const labellingProps = titleId
    ? ({ "aria-labelledby": titleId } as const)
    : ({ "aria-label": ariaLabel ?? title } as const);
  return (
    <section className="panel-section" {...labellingProps}>
      <div className="panel-section-header">
        <div className="panel-section-heading">
          {icon && (
            <span className="panel-section-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          <div className="panel-section-titles">
            <h2 id={titleId} className="panel-section-title">
              {title}
            </h2>
            {subtitle && <p className="panel-section-subtitle">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="panel-section-actions">{actions}</div>}
      </div>
      <div className={flush ? "panel-section-body panel-section-body-flush" : "panel-section-body"}>
        {children}
      </div>
    </section>
  );
}
