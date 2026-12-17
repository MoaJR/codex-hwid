import React from "react";
import Link from "next/link";
import { Building2, SlidersHorizontal } from "lucide-react";

export function AdminSubnav({
  active,
  completedCount,
  totalCount,
}: {
  active: "overview" | "settings";
  completedCount?: number;
  totalCount?: number;
}) {
  const hasCompletion =
    typeof completedCount === "number" && typeof totalCount === "number";
  const allComplete = hasCompletion && completedCount >= totalCount;

  return (
    <nav
      className="admin-subnav"
      aria-label="Seções da administração institucional"
    >
      <Link
        href="/painel/administracao"
        className="admin-subnav-link"
        aria-current={active === "overview" ? "page" : undefined}
      >
        <SlidersHorizontal
          className="site-icon-sm"
          aria-hidden="true"
          focusable="false"
        />
        <span>Governança e equipe</span>
      </Link>

      <Link
        href="/painel/administracao/configuracoes"
        className="admin-subnav-link"
        aria-current={active === "settings" ? "page" : undefined}
      >
        <Building2
          className="site-icon-sm"
          aria-hidden="true"
          focusable="false"
        />
        <span>Configurações institucionais</span>
        {hasCompletion && (
          <span
            className={
              allComplete
                ? "panel-tab-badge"
                : "panel-tab-badge panel-tab-badge-alert"
            }
          >
            {completedCount}/{totalCount}
          </span>
        )}
      </Link>
    </nav>
  );
}
