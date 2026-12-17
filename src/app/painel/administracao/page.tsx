import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import { requirePermissionPage } from "@/server/auth/guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { getAdminEditorialSummary } from "@/modules/content/editorial-store";
import { listSecretaryAccounts } from "@/modules/account/provisioning";
import { getAdminInstitutionalSettings } from "@/modules/settings/settings-store";
import { resolveProfessionalPresentation } from "@/modules/settings/institutional.mjs";
import { profileForRoles } from "@/modules/account/panel-access.mjs";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ArticleStatusBadge } from "@/components/editorial/status-badge";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { SecretaryAccessPanel } from "@/components/admin/secretary-access-panel";

export const metadata: Metadata = {
  title: "Administração institucional",
};

function formatDatePtBr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default async function PainelAdministracaoPage() {
  const actor = await requirePermissionPage(PERMISSIONS.SETTINGS_MANAGE);
  const profile = profileForRoles(actor.roles);
  const [summary, secretaries, institutionalSettings] = await Promise.all([
    getAdminEditorialSummary(),
    listSecretaryAccounts(),
    getAdminInstitutionalSettings(actor),
  ]);
  const canEditContent = canAccess(actor, PERMISSIONS.CONTENT_WRITE);
  const canPublishContent = canAccess(actor, PERMISSIONS.CONTENT_PUBLISH);
  const currentTitlePresentation = resolveProfessionalPresentation(
    institutionalSettings?.professionalTitleMode
  );

  return (
    <>
      <DashboardPageHeader
        eyebrow="Gestão institucional"
        title="Administração e governança editorial"
        description="Visão administrativa exclusiva da operação institucional e do acervo educativo, sem exposição de dados clínicos ou pacientes."
        actions={
          <div className="action-cluster">
            <Link href="/painel/administracao/configuracoes" className="button">
              <Building2 className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>Configurações institucionais</span>
            </Link>
            {canEditContent && (
              <Link href="/painel/conteudos" className="button button-secondary">
                Abrir acervo editorial
              </Link>
            )}
          </div>
        }
      />

      <AdminSubnav
        active="overview"
        completedCount={institutionalSettings?.completion.completedCount}
        totalCount={institutionalSettings?.completion.totalCount}
      />

      <section
        className="tinted-panel"
        aria-labelledby="titulo-atalho-config-institucional"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--space-4)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
          <div className="action-cluster">
            <h2 id="titulo-atalho-config-institucional" style={{ fontSize: "var(--text-lg)" }}>
              Identidade institucional e pendências públicas
            </h2>
            <span className="status-badge status-info">
              <span className="status-badge-dot" aria-hidden="true" />
              Titulação ativa: {currentTitlePresentation.titleLabel}
            </span>
          </div>
          <p className="muted">
            Configure CRM/RQE, minibiografia, canais de contato, canal oficial LGPD e o toggle
            entre <strong>Psiquiatra</strong> e <strong>Pós Graduado em Psiquiatria</strong>.
          </p>
        </div>

        <Link href="/painel/administracao/configuracoes" className="button button-secondary">
          <span>Editar dados institucionais</span>
          <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
        </Link>
      </section>

      <section aria-label="Indicadores do acervo editorial">
        <div className="stat-grid stat-grid-4">
          <Link href="/painel/conteudos?status=PUBLISHED" className="stat-card stat-card-interactive">
            <span className="stat-card-label">Publicados no blog</span>
            <strong className="stat-card-value">{summary.counts.published}</strong>
            <div className="stat-card-footer">
              <span className="status-badge status-success">
                <span className="status-badge-dot" aria-hidden="true" />
                Visíveis ao público
              </span>
            </div>
          </Link>

          <Link href="/painel/conteudos?status=IN_REVIEW" className="stat-card stat-card-interactive">
            <span className="stat-card-label">Aguardando revisão</span>
            <strong className="stat-card-value">{summary.counts.inReview}</strong>
            <div className="stat-card-footer">
              <span className="status-badge status-warning">
                <span className="status-badge-dot" aria-hidden="true" />
                Em revisão
              </span>
            </div>
          </Link>

          <Link href="/painel/conteudos?status=DRAFT" className="stat-card stat-card-interactive">
            <span className="stat-card-label">Em elaboração</span>
            <strong className="stat-card-value">{summary.counts.draft}</strong>
            <div className="stat-card-footer">
              <span className="status-badge">
                <span className="status-badge-dot" aria-hidden="true" />
                Rascunhos
              </span>
            </div>
          </Link>

          <Link href="/painel/conteudos?status=ARCHIVED" className="stat-card stat-card-interactive">
            <span className="stat-card-label">Arquivados / total</span>
            <strong className="stat-card-value">
              {summary.counts.archived}{" "}
              <span style={{ fontSize: "var(--text-base)", fontWeight: 500, color: "var(--color-muted)" }}>
                / {summary.counts.total}
              </span>
            </strong>
            <div className="stat-card-footer">
              <span className="status-badge status-info">
                <span className="status-badge-dot" aria-hidden="true" />
                Histórico preservado
              </span>
            </div>
          </Link>
        </div>
      </section>

      <div className="cards-grid cards-grid-2">
        <section className="panel" aria-labelledby="titulo-governanca-fluxo" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <h2 id="titulo-governanca-fluxo" style={{ fontSize: "var(--text-lg)" }}>
            Regras do fluxo editorial
          </h2>
          <ul style={{ margin: 0, paddingLeft: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-2)", color: "var(--color-ink-secondary)" }}>
            <li>
              <strong>Rascunho:</strong> único estado que aceita alteração direta de título, slug,
              resumo e blocos estruturados.
            </li>
            <li>
              <strong>Em revisão:</strong> congela o texto para validação clínica antes da
              publicação pública.
            </li>
            <li>
              <strong>Publicado:</strong> visível em <code>/blog</code> e na API pública somente
              com aprovação do médico responsável e controle otimista de versão.
            </li>
            <li>
              <strong>Arquivado:</strong> retira o artigo da vitrine pública sem apagar o registro
              nem a trilha de auditoria.
            </li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="titulo-escopo-conta" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <h2 id="titulo-escopo-conta" style={{ fontSize: "var(--text-lg)" }}>
            Alcances ativos da sua conta
          </h2>
          <p style={{ color: "var(--color-ink-secondary)" }}>
            Conta conectada como <strong>{profile?.badgeLabel ?? "Gestão"}</strong> na operação
            exclusiva do consultório Dr. Douglas Vaz.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <span className="status-badge status-info">
              <span className="status-badge-dot" aria-hidden="true" />
              Gestão institucional ativa
            </span>
            {canEditContent && (
              <span className="status-badge status-info">
                <span className="status-badge-dot" aria-hidden="true" />
                Escrita editorial habilitada
              </span>
            )}
            {canPublishContent && (
              <span className="status-badge status-success">
                <span className="status-badge-dot" aria-hidden="true" />
                Publicação clínica habilitada
              </span>
            )}
          </div>
          <p className="muted" style={{ marginTop: "auto" }}>
            Por princípio de minimização e isolamento (LGPD), este painel administrativo não
            consulta dados clínicos, agenda médica ou registros de saúde.
          </p>
        </section>
      </div>

      <SecretaryAccessPanel initialSecretaries={secretaries} />

      <section className="panel" aria-labelledby="titulo-conteudos-recentes" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
          <h2 id="titulo-conteudos-recentes" style={{ fontSize: "var(--text-lg)" }}>
            Conteúdos atualizados recentemente
          </h2>
          {canEditContent && (
            <Link href="/painel/conteudos/novo" className="button button-secondary">
              + Novo rascunho
            </Link>
          )}
        </div>

        {summary.recentArticles.length === 0 ? (
          <p className="muted">Nenhum artigo cadastrado até o momento.</p>
        ) : (
          <div className="editorial-list">
            {summary.recentArticles.map((item) => (
              <div
                key={item.id}
                className="soft-panel"
                style={{
                  padding: "var(--space-4)",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "var(--space-3)",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0, overflowWrap: "anywhere" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                    <ArticleStatusBadge status={item.status} />
                    <span className="muted">
                      {item.category} • v{item.version} • {formatDatePtBr(item.updatedAt)}
                    </span>
                  </div>
                  <strong style={{ color: "var(--brand-deep)" }}>{item.title}</strong>
                </div>

                {canEditContent && (
                  <Link href={`/painel/conteudos/${item.id}`} className="button button-secondary">
                    Abrir no editor
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
