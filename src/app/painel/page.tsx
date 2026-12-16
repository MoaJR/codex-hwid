import type { Metadata } from "next";
import Link from "next/link";
import { requirePanelPage } from "@/server/auth/guards";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PanelIcon } from "@/components/dashboard/icons";
import { modulesForRoles, profileForRoles } from "@/modules/account/panel-access.mjs";

export const metadata: Metadata = {
  title: "Visão geral",
};

export default async function PainelOverviewPage() {
  const actor = await requirePanelPage();
  const profile = profileForRoles(actor.roles);
  const activeModules = modulesForRoles(actor.roles).filter((m) => m.id !== "overview");
  const isPatient = profile?.experience === "patient";

  return (
    <>
      <DashboardPageHeader
        eyebrow={profile?.panelTitle ?? "Área autenticada"}
        title={isPatient ? `Olá, ${actor.name}` : "Visão geral operacional"}
        description={
          isPatient
            ? "Bem-vindo ao seu Portal do paciente. Aqui você acessa com segurança somente os seus próprios recursos e controles de conta."
            : profile?.id === "secretary"
              ? "Acesso operacional da secretaria do consultório Dr. Douglas Vaz, restrito às funcionalidades explicitamente autorizadas."
              : "Painel profissional unificado do consultório Dr. Douglas Vaz. Todos os recursos habilitados para sua conta estão reunidos nesta área."
        }
      />

      <section aria-label="Resumo do acesso">
        <div className="tinted-panel" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <span className="status-badge status-success" style={{ alignSelf: "flex-start" }}>
              <span className="status-badge-dot" aria-hidden="true" />
              Sessão verificada
            </span>
            <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-md)", marginTop: "var(--space-1)" }}>
              {actor.name}
            </strong>
            <span className="muted">
              {actor.email} • {profile?.badgeLabel}
            </span>
          </div>

          <Link href="/" className="button button-secondary">
            Ver site institucional
          </Link>
        </div>
      </section>

      <section aria-label="Módulos disponíveis">
        <h2 style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-4)" }}>
          {isPatient ? "Opções disponíveis na sua conta" : "Módulos habilitados"}
        </h2>

        <div className="cards-grid cards-grid-2">
          {activeModules.map((mod) => (
            <article key={mod.id} className="feature-card">
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                <span
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "var(--radius-md)",
                    backgroundColor: "var(--color-surface-tinted)",
                    color: "var(--brand-primary)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <PanelIcon name={mod.icon} />
                </span>
                <div>
                  <span className="eyebrow">{mod.group}</span>
                  <h3 style={{ marginTop: "2px" }}>{mod.title}</h3>
                </div>
              </div>

              <p style={{ color: "var(--color-ink-secondary)" }}>{mod.description}</p>

              <div className="feature-card-footer">
                <Link href={mod.href} className="button">
                  Acessar {mod.shortTitle.toLowerCase()}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
