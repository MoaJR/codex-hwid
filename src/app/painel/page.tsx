import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  FilePlus2,
  FileText,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { requirePanelPage } from "@/server/auth/guards";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PanelIcon } from "@/components/dashboard/icons";
import { ArticleStatusBadge } from "@/components/editorial/status-badge";
import { getAuthenticatedOverviewData } from "@/modules/account/overview-summary";
import { modulesForRoles, profileForRoles } from "@/modules/account/panel-access.mjs";

export const metadata: Metadata = {
  title: "Visão geral",
};

function formatDateTimePt(iso: string, timezone = "America/Sao_Paulo"): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default async function PainelOverviewPage() {
  const actor = await requirePanelPage();
  const profile = profileForRoles(actor.roles);
  const activeModules = modulesForRoles(actor.roles).filter((m) => m.id !== "overview");
  const isPatient = profile?.experience === "patient";
  const overview = await getAuthenticatedOverviewData(actor);

  return (
    <>
      <DashboardPageHeader
        eyebrow={profile?.panelTitle ?? "Área autenticada"}
        title={isPatient ? `Olá, ${actor.name}` : "Central de gestão integrada"}
        description={
          isPatient
            ? "Acompanhe seus atendimentos, envie solicitações de horário e gerencie a segurança da sua conta com simplicidade."
            : profile?.id === "secretary"
              ? "Visão operacional conectada da recepção e agenda do consultório Dr. Douglas Vaz."
              : "Painel unificado do consultório Dr. Douglas Vaz: agenda, fila de solicitações, pacientes, acervo educativo e administração conectados."
        }
        actions={
          isPatient ? (
            <Link href="/painel/acompanhamento?acao=solicitar" className="button">
              <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>Solicitar horário</span>
            </Link>
          ) : overview.scheduling ? (
            <div className="action-cluster">
              <Link href="/painel/agenda?acao=nova-consulta" className="button">
                <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Agendar consulta</span>
              </Link>
              <Link href="/painel/agenda?acao=novo-paciente" className="button button-secondary">
                <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Cadastrar paciente</span>
              </Link>
            </div>
          ) : undefined
        }
      />

      {isPatient ? (
        <div className="workspace-split">
          <div className="workspace-main">
            <section className="panel" aria-labelledby="titulo-resumo-paciente" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                <h2 id="titulo-resumo-paciente" style={{ fontSize: "var(--text-lg)" }}>
                  Seu próximo atendimento
                </h2>
                <Link href="/painel/acompanhamento" className="inline-action-link">
                  Abrir meus atendimentos
                  <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                </Link>
              </div>

              {overview.patientPortal?.nextAppointment ? (
                <div className="tinted-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                  <div className="action-cluster">
                    <span className="status-badge status-success">
                      <span className="status-badge-dot" aria-hidden="true" />
                      Confirmado
                    </span>
                    <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      {overview.patientPortal.nextAppointment.modality === "ONLINE" ? (
                        <Video className="site-icon-sm" aria-hidden="true" focusable="false" />
                      ) : (
                        <Building2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                      )}
                      {overview.patientPortal.nextAppointment.modality === "ONLINE"
                        ? "Telemedicina (online)"
                        : "Presencial"}
                    </span>
                  </div>
                  <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-lg)" }}>
                    {overview.patientPortal.nextAppointment.serviceLabel}
                  </strong>
                  <p style={{ color: "var(--color-ink-secondary)" }}>
                    {formatDateTimePt(
                      overview.patientPortal.nextAppointment.startsAt,
                      overview.patientPortal.nextAppointment.timezone
                    )}{" "}
                    (horário de Brasília)
                  </p>
                  <div>
                    <Link href="/painel/acompanhamento" className="button button-secondary button-sm">
                      Ver detalhes ou cancelar
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Nenhum atendimento futuro confirmado no momento
                  </strong>
                  <p className="muted">
                    Você pode escolher uma opção disponível no catálogo e enviar sua solicitação para análise da equipe.
                  </p>
                  <div>
                    <Link href="/painel/acompanhamento?acao=solicitar" className="button button-sm">
                      Escolher data e horário
                    </Link>
                  </div>
                </div>
              )}

              {overview.patientPortal?.activePendingRequest && (
                <div className="context-notice context-notice-warning" role="status">
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Solicitação aguardando confirmação da equipe
                  </strong>
                  <p className="muted">
                    {overview.patientPortal.activePendingRequest.serviceLabel} •{" "}
                    {formatDateTimePt(
                      overview.patientPortal.activePendingRequest.startsAt,
                      overview.patientPortal.activePendingRequest.timezone
                    )}
                  </p>
                </div>
              )}
            </section>
          </div>

          <div className="workspace-aside">
            <section className="panel" aria-labelledby="titulo-atalhos-paciente" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <h2 id="titulo-atalhos-paciente" style={{ fontSize: "var(--text-lg)" }}>
                Acesso rápido
              </h2>
              {activeModules.map((mod) => (
                <Link key={mod.id} href={mod.href} className="quick-action-tile">
                  <span className="icon-chip">
                    <PanelIcon name={mod.icon} />
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, flex: 1 }}>
                    <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                      {mod.title}
                    </strong>
                    <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                      {mod.description}
                    </span>
                  </div>
                  <ArrowRight className="site-icon-sm" style={{ color: "var(--brand-primary)" }} aria-hidden="true" focusable="false" />
                </Link>
              ))}
            </section>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Indicadores operacionais">
            <div className="stat-grid stat-grid-4">
              {overview.scheduling && (
                <>
                  <Link href="/painel/agenda?tab=solicitacoes" className="stat-card stat-card-interactive">
                    <div className="stat-card-top">
                      <span className="stat-card-label">Fila de solicitações</span>
                      <span className="icon-chip">
                        <CalendarClock className="site-icon" aria-hidden="true" focusable="false" />
                      </span>
                    </div>
                    <strong className="stat-card-value">
                      {overview.scheduling.counts.pendingRequests}
                    </strong>
                    <div className="stat-card-footer">
                      <span>Aguardando decisão</span>
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </div>
                  </Link>

                  <Link href="/painel/agenda?tab=consultas&status=CONFIRMED" className="stat-card stat-card-interactive">
                    <div className="stat-card-top">
                      <span className="stat-card-label">Consultas confirmadas</span>
                      <span className="icon-chip">
                        <CalendarCheck2 className="site-icon" aria-hidden="true" focusable="false" />
                      </span>
                    </div>
                    <strong className="stat-card-value">
                      {overview.scheduling.counts.upcomingConfirmed}
                    </strong>
                    <div className="stat-card-footer">
                      <span>{overview.scheduling.counts.todayConfirmed} hoje</span>
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </div>
                  </Link>

                  <Link href="/painel/agenda?tab=pacientes" className="stat-card stat-card-interactive">
                    <div className="stat-card-top">
                      <span className="stat-card-label">Pacientes cadastrados</span>
                      <span className="icon-chip">
                        <Users className="site-icon" aria-hidden="true" focusable="false" />
                      </span>
                    </div>
                    <strong className="stat-card-value">
                      {overview.scheduling.counts.totalPatients}
                    </strong>
                    <div className="stat-card-footer">
                      <span>Abrir diretório</span>
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </div>
                  </Link>
                </>
              )}

              {overview.editorial && (
                <Link href="/painel/conteudos" className="stat-card stat-card-interactive">
                  <div className="stat-card-top">
                    <span className="stat-card-label">Acervo editorial</span>
                    <span className="icon-chip">
                      <FileText className="site-icon" aria-hidden="true" focusable="false" />
                    </span>
                  </div>
                  <strong className="stat-card-value">
                    {overview.editorial.counts.published}
                  </strong>
                  <div className="stat-card-footer">
                    <span>{overview.editorial.counts.inReview} em revisão</span>
                    <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </div>
                </Link>
              )}

              {!overview.scheduling && overview.secretariesCount !== null && (
                <Link href="/painel/administracao" className="stat-card stat-card-interactive">
                  <div className="stat-card-top">
                    <span className="stat-card-label">Equipe de secretaria</span>
                    <span className="icon-chip">
                      <SlidersHorizontal className="site-icon" aria-hidden="true" focusable="false" />
                    </span>
                  </div>
                  <strong className="stat-card-value">{overview.secretariesCount}</strong>
                  <div className="stat-card-footer">
                    <span>Acessos operacionais</span>
                    <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </div>
                </Link>
              )}
            </div>
          </section>

          <div className="workspace-split">
            <div className="workspace-main">
              {overview.scheduling && overview.scheduling.pendingRequests.length > 0 && (
                <section className="panel" aria-labelledby="titulo-visao-pendencias" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                    <div>
                      <h2 id="titulo-visao-pendencias" style={{ fontSize: "var(--text-lg)" }}>
                        Solicitações aguardando decisão
                      </h2>
                      <p className="muted">Pedidos enviados pelo Portal do paciente.</p>
                    </div>
                    <Link href="/painel/agenda?tab=solicitacoes" className="button button-sm">
                      Analisar fila ({overview.scheduling.counts.pendingRequests})
                    </Link>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                    {overview.scheduling.pendingRequests.map((req) => (
                      <div key={req.id} className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                          <strong style={{ color: "var(--brand-deep)" }}>{req.patientName}</strong>
                          <span className="muted">
                            {req.serviceLabel} • {formatDateTimePt(req.startsAt, req.timezone)}
                          </span>
                        </div>
                        <Link href="/painel/agenda?tab=solicitacoes" className="button button-secondary button-sm">
                          Decidir
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {overview.scheduling && (
                <section className="panel" aria-labelledby="titulo-visao-proximas" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                    <div>
                      <h2 id="titulo-visao-proximas" style={{ fontSize: "var(--text-lg)" }}>
                        Próximos atendimentos confirmados
                      </h2>
                      <p className="muted">
                        Agenda de {overview.scheduling.doctorDisplayName} ({overview.scheduling.timezone})
                      </p>
                    </div>
                    <Link href="/painel/agenda?tab=consultas" className="inline-action-link">
                      Abrir tabela da agenda
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </Link>
                  </div>

                  {overview.scheduling.upcomingAppointments.length === 0 ? (
                    <div className="soft-panel" style={{ padding: "var(--space-5)", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                      <span className="muted">Nenhuma consulta futura confirmada na janela atual.</span>
                      <Link href="/painel/agenda?acao=nova-consulta" className="button button-secondary button-sm">
                        + Agendar consulta
                      </Link>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                      {overview.scheduling.upcomingAppointments.map((appt) => (
                        <Link
                          key={appt.id}
                          href={`/painel/agenda?tab=consultas&inspect=${appt.id}`}
                          className="quick-action-tile"
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px", flex: 1, minWidth: 0 }}>
                            <strong style={{ color: "var(--brand-deep)" }}>{appt.patientName}</strong>
                            <span className="muted">
                              {appt.serviceLabel} • {formatDateTimePt(appt.startsAt, appt.timezone)}
                            </span>
                          </div>
                          <span className="status-badge status-info">
                            {appt.modality === "ONLINE" ? "Telemedicina" : "Presencial"}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {overview.editorial && (
                <section className="panel" aria-labelledby="titulo-visao-editorial" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                    <h2 id="titulo-visao-editorial" style={{ fontSize: "var(--text-lg)" }}>
                      Conteúdos recentes do blog
                    </h2>
                    <Link href="/painel/conteudos" className="inline-action-link">
                      Abrir tabela editorial
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </Link>
                  </div>

                  {overview.editorial.recentArticles.length === 0 ? (
                    <p className="muted">Nenhum artigo cadastrado até o momento.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                      {overview.editorial.recentArticles.slice(0, 4).map((art) => (
                        <Link
                          key={art.id}
                          href={`/painel/conteudos/${art.id}`}
                          className="quick-action-tile"
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px", flex: 1, minWidth: 0 }}>
                            <strong style={{ color: "var(--brand-deep)" }}>{art.title}</strong>
                            <span className="muted">
                              {art.category} • v{art.version}
                            </span>
                          </div>
                          <ArticleStatusBadge status={art.status} />
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>

            <div className="workspace-aside">
              <section className="panel" aria-labelledby="titulo-acoes-rapidas" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <h2 id="titulo-acoes-rapidas" style={{ fontSize: "var(--text-lg)" }}>
                  Ações conectadas
                </h2>
                {overview.scheduling && (
                  <>
                    <Link href="/painel/agenda?acao=nova-consulta" className="quick-action-tile">
                      <span className="icon-chip">
                        <CalendarPlus className="site-icon" aria-hidden="true" focusable="false" />
                      </span>
                      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                        <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                          Agendar nova consulta
                        </strong>
                        <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                          Paciente, serviço e horário livre
                        </span>
                      </div>
                    </Link>
                    <Link href="/painel/agenda?acao=novo-paciente" className="quick-action-tile">
                      <span className="icon-chip">
                        <UserPlus className="site-icon" aria-hidden="true" focusable="false" />
                      </span>
                      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                        <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                          Cadastrar novo paciente
                        </strong>
                        <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                          Acesso mínimo ao Portal do paciente
                        </span>
                      </div>
                    </Link>
                  </>
                )}
                {overview.editorial && (
                  <Link href="/painel/conteudos/novo" className="quick-action-tile">
                    <span className="icon-chip">
                      <FilePlus2 className="site-icon" aria-hidden="true" focusable="false" />
                    </span>
                    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                      <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                        Criar rascunho educativo
                      </strong>
                      <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                        Artigo estruturado para o blog
                      </span>
                    </div>
                  </Link>
                )}
                {activeModules.some((m) => m.id === "admin") && (
                  <Link href="/painel/administracao/configuracoes" className="quick-action-tile">
                    <span className="icon-chip">
                      <SlidersHorizontal className="site-icon" aria-hidden="true" focusable="false" />
                    </span>
                    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                      <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                        Configurações institucionais
                      </strong>
                      <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                        Titulação, CRM/RQE, contato e LGPD
                      </span>
                    </div>
                  </Link>
                )}
                {activeModules.map((mod) => (
                  <Link key={mod.id} href={mod.href} className="quick-action-tile">
                    <span className="icon-chip">
                      <PanelIcon name={mod.icon} />
                    </span>
                    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                      <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                        {mod.title}
                      </strong>
                      <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                        {mod.group}
                      </span>
                    </div>
                  </Link>
                ))}
              </section>

              <section className="tinted-panel" aria-label="Sessão autenticada" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                <span className="status-badge status-success" style={{ alignSelf: "flex-start" }}>
                  <ShieldCheck className="site-icon-sm" aria-hidden="true" focusable="false" />
                  Sessão verificada
                </span>
                <strong style={{ color: "var(--brand-deep)" }}>{actor.name}</strong>
                <span className="muted" style={{ overflowWrap: "anywhere" }}>
                  {actor.email} • {profile?.badgeLabel}
                </span>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
