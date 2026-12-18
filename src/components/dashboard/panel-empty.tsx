import React from "react";

export function PanelEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="panel-empty" role="status">
      {icon && (
        <span className="panel-empty-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <p className="panel-empty-title">{title}</p>
      {description && <p className="muted">{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}
