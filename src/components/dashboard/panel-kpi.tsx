import React from "react";
import Link from "next/link";

export interface PanelKpiProps {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  meta?: React.ReactNode;
  href?: string;
  accent?: boolean;
}

function PanelKpiInner({ label, value, icon, meta, accent }: Omit<PanelKpiProps, "href">) {
  return (
    <>
      <div className="panel-kpi-top">
        <span className="panel-kpi-label">{label}</span>
        {icon && (
          <span className="panel-kpi-icon" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <strong className="panel-kpi-value">{value}</strong>
      {meta && <div className="panel-kpi-meta">{meta}</div>}
    </>
  );
}

export function PanelKpi({ label, value, icon, meta, href, accent = false }: PanelKpiProps) {
  const className = `panel-kpi${href ? " panel-kpi-interactive" : ""}${accent ? " panel-kpi-accent" : ""}`;
  if (href) {
    return (
      <Link href={href} className={className}>
        <PanelKpiInner label={label} value={value} icon={icon} meta={meta} accent={accent} />
      </Link>
    );
  }
  return (
    <div className={className}>
      <PanelKpiInner label={label} value={value} icon={icon} meta={meta} accent={accent} />
    </div>
  );
}
