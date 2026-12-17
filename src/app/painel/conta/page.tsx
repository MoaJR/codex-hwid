import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { requireAccountPage } from "@/server/auth/guards";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { AccountSecurityForms } from "@/components/account/account-security-forms";
import { profileForRoles } from "@/modules/account/panel-access.mjs";

export const metadata: Metadata = {
  title: "Minha conta e segurança",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DV";
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? "DV").toUpperCase();
  return `${parts[0]?.[0] ?? "D"}${parts[parts.length - 1]?.[0] ?? "V"}`.toUpperCase();
}

export default async function MinhaContaPage() {
  const actor = await requireAccountPage();
  const profile = profileForRoles(actor.roles);

  return (
    <>
      <DashboardPageHeader
        eyebrow={profile?.panelTitle ?? "Conta"}
        title="Minha conta e segurança"
        description="Gerencie sua credencial de acesso, confira seu escopo autenticado e encerre sessões em outros dispositivos."
      />

      <section className="panel" aria-labelledby="titulo-dados-conta" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", minWidth: 0 }}>
            <span
              className="icon-chip icon-chip-lg"
              style={{
                borderRadius: "var(--radius-pill)",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: "var(--text-md)",
              }}
              aria-hidden="true"
            >
              {getInitials(actor.name)}
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
              <h2 id="titulo-dados-conta" style={{ fontSize: "var(--text-lg)" }}>
                {actor.name}
              </h2>
              <span className="muted" style={{ overflowWrap: "anywhere" }}>
                {actor.email}
              </span>
            </div>
          </div>

          <div className="action-cluster">
            <span className="status-badge status-success">
              <ShieldCheck className="site-icon-sm" aria-hidden="true" focusable="false" />
              Sessão protegida
            </span>
            <span className="status-badge status-info">
              <span className="status-badge-dot" aria-hidden="true" />
              {profile?.badgeLabel ?? "Autenticado"}
            </span>
          </div>
        </div>

        <dl className="detail-kv-grid" style={{ margin: 0 }}>
          <div className="detail-kv-item">
            <dt className="muted">Titular autenticado</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
              {actor.name}
            </dd>
          </div>
          <div className="detail-kv-item">
            <dt className="muted">E-mail de login</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
              {actor.email}
            </dd>
          </div>
        </dl>
      </section>

      <AccountSecurityForms />
    </>
  );
}
