import type { Metadata } from "next";
import { requireAccountPage } from "@/server/auth/guards";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { AccountSecurityForms } from "@/components/account/account-security-forms";
import { profileForRoles } from "@/modules/account/panel-access.mjs";

export const metadata: Metadata = {
  title: "Minha conta e segurança",
};

export default async function MinhaContaPage() {
  const actor = await requireAccountPage();
  const profile = profileForRoles(actor.roles);

  return (
    <>
      <DashboardPageHeader
        eyebrow={profile?.panelTitle ?? "Conta"}
        title="Minha conta e segurança"
        description="Confira seus dados de identificação e gerencie sua senha e os acessos ativos da sua conta."
      />

      <section className="panel" aria-labelledby="titulo-dados-conta">
        <h2 id="titulo-dados-conta" style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-4)" }}>
          Identificação da conta
        </h2>
        <dl
          style={{
            margin: 0,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
            gap: "var(--space-4)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <dt className="muted">Nome</dt>
            <dd style={{ margin: "var(--space-1) 0 0", fontWeight: 600, color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
              {actor.name}
            </dd>
          </div>
          <div style={{ minWidth: 0 }}>
            <dt className="muted">E-mail de acesso</dt>
            <dd style={{ margin: "var(--space-1) 0 0", fontWeight: 600, color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
              {actor.email}
            </dd>
          </div>
          <div style={{ minWidth: 0 }}>
            <dt className="muted">Escopo de acesso</dt>
            <dd style={{ margin: "var(--space-1) 0 0" }}>
              <span className="status-badge status-info">
                <span className="status-badge-dot" aria-hidden="true" />
                {profile?.badgeLabel ?? "Autenticado"}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <AccountSecurityForms />
    </>
  );
}
