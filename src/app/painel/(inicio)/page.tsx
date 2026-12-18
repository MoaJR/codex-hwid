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
import { PanelSection } from "@/components/dashboard/panel-section";
import { PanelKpi } from "@/components/dashboard/panel-kpi";
import { PanelList, PanelListItem } from "@/components/dashboard/panel-list";
import { PanelAvatar } from "@/components/dashboard/panel-avatar";
import {
  AppointmentsChart,
  type AppointmentChartDay,
} from "@/components/dashboard/appointments-chart";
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

function buildUpcomingChart(
  appointments: Array<{ startsAt: string; modality: "IN_PERSON" | "ONLINE" }>,
  timezone: string
): AppointmentChartDay[] {
  const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const labelFormatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    weekday: "short",
    day: "2-digit",
  });

  const buckets = new Map<string, AppointmentChartDay>();
  const now = Date.now();
  for (let index = 0; index < 7; index += 1) {
    const date = new Date(now + index * 24 * 60 * 60_000);
    const key = dayKeyFormatter.format(date);
    buckets.set(key, {
      day: key,
      label: labelFormatter.format(date),
      presencial: 0,
      online: 0,
    });
  }

  for (const appointment of appointments) {
    const key = dayKeyFormatter.format(new Date(appointment.startsAt));
    const bucket = buckets.get(key);
    if (!bucket) continue;
    if (appointment.modality === "ONLINE") bucket.online += 1;
    else bucket.presencial += 1;
  }

  return Array.from(buckets.values());
}

export default async function PainelOverviewPage() {
  const actor = await requirePanelPage();
  const profile = profileForRoles(actor.roles);
  const activeModules = modulesForRoles(actor.roles).filter((mod) => mod.id !== "overview");
  const isPatient = profile?.experience === "patient";
  const overview = await getAuthenticatedOverviewData(actor);
  const canOpenPatients = activeModules.some((mod) => mod.id === "patients");
  const chartDays = overview.scheduling
    ? buildUpcomingChart(overview.scheduling.upcomingAppointments, overview.scheduling.timezone)
    : [];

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
              {canOpenPatients && (
                <Link href="/painel/pacientes?acao=novo-paciente" className="button button-secondary">
                  <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
                  <span>Cadastrar paciente</span>
                </Link>
              )}
            </div>
          ) : undefined
        }
      />

      {isPatient ? (
        <div className="workspace-split">
          <div className="workspace-main">
            <PanelSection
              title="Seu próximo atendimento"
              subtitle="Horário de Brasília"
              icon={<CalendarCheck2 className="site-icon" aria-hidden="true" focusable="false" />}
              actions={
                <Link href="/painel/acompanhamento" className="inline-action-link">
                  Abrir meus atendimentos
                  <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                </Link>
              }
            >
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
            </PanelSection>
          </div>

          <div className="workspace-aside">
            <PanelSection title="Acesso rápido" icon={<PanelIcon name="home" />}>
              <PanelList ariaLabel="Atalhos do portal do paciente">
                {activeModules.map((mod) => (
                  <PanelListItem
                    key={mod.id}
                    href={mod.href}
                    leading={
                      <span className="icon-chip" aria-hidden="true">
                        <PanelIcon name={mod.icon} />
                      </span>
                    }
                    title={mod.title}
                    meta={mod.description}
                    trailing={
                      <ArrowRight
                        className="site-icon-sm"
                        style={{ color: "var(--brand-primary)" }}
                        aria-hidden="true"
                        focusable="false"
                      />
                    }
                  />
                ))}
              </PanelList>
            </PanelSection>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Indicadores operacionais">
            <div className="panel-kpi-grid panel-kpi-grid-four">
              {overview.scheduling && (
                <>
                  <PanelKpi
                    href="/painel/agenda?tab=solicitacoes"
                    label="Fila de solicitações"
                    value={overview.scheduling.counts.pendingRequests}
                    icon={<CalendarClock className="site-icon" aria-hidden="true" focusable="false" />}
                    meta={
                      <>
                        <span>Aguardando decisão</span>
                        <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                      </>
                    }
                  />
                  <PanelKpi
                    href="/painel/agenda?tab=consultas&status=CONFIRMED"
                    label="Consultas confirmadas"
                    value={overview.scheduling.counts.upcomingConfirmed}
                    icon={<CalendarCheck2 className="site-icon" aria-hidden="true" focusable="false" />}
                    meta={
                      <>
                        <span>{overview.scheduling.counts.todayConfirmed} hoje</span>
                        <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                      </>
                    }
                  />
                  <PanelKpi
                    href={canOpenPatients ? "/painel/pacientes" : "/painel/agenda?tab=pacientes"}
                    label="Pacientes cadastrados"
                    value={overview.scheduling.counts.totalPatients}
                    icon={<Users className="site-icon" aria-hidden="true" focusable="false" />}
                    meta={
                      <>
                        <span>{canOpenPatients ? "Abrir diretório" : "Abrir na agenda"}</span>
                        <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                      </>
                    }
                  />
                </>
              )}

              {overview.editorial && (
                <PanelKpi
                  href="/painel/conteudos"
                  label="Acervo editorial"
                  value={overview.editorial.counts.published}
                  icon={<FileText className="site-icon" aria-hidden="true" focusable="false" />}
                  meta={
                    <>
                      <span>{overview.editorial.counts.inReview} em revisão</span>
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </>
                  }
                />
              )}

              {!overview.scheduling && overview.secretariesCount !== null && (
                <PanelKpi
                  href="/painel/administracao"
                  label="Equipe de secretaria"
                  value={overview.secretariesCount}
                  icon={
                    <SlidersHorizontal className="site-icon" aria-hidden="true" focusable="false" />
                  }
                  meta={<span>Acessos operacionais</span>}
                />
              )}
            </div>
          </section>


          <div className="workspace-split">
            <div className="workspace-main">
              {overview.scheduling && overview.scheduling.pendingRequests.length > 0 && (
                <PanelSection
                  title="Solicitações aguardando decisão"
                  subtitle="Pedidos enviados pelo Portal do paciente."
                  icon={<CalendarClock className="site-icon" aria-hidden="true" focusable="false" />}
                  actions={
                    <Link href="/painel/agenda?tab=solicitacoes" className="button button-sm">
                      Analisar fila ({overview.scheduling.counts.pendingRequests})
                    </Link>
                  }
                >
                  <PanelList ariaLabel="Solicitações pendentes">
                    {overview.scheduling.pendingRequests.map((req) => (
                      <PanelListItem
                        key={req.id}
                        leading={<PanelAvatar name={req.patientName} />}
                        title={req.patientName}
                        meta={`${req.serviceLabel} • ${formatDateTimePt(req.startsAt, req.timezone)}`}
                        trailing={
                          <Link
                            href="/painel/agenda?tab=solicitacoes"
                            className="button button-secondary button-sm"
                          >
                            Decidir
                          </Link>
                        }
                      />
                    ))}
                  </PanelList>
                </PanelSection>
              )}

              {overview.scheduling && (
                <PanelSection
                  title="Próximos atendimentos confirmados"
                  subtitle={`Agenda de ${overview.scheduling.doctorDisplayName} (${overview.scheduling.timezone})`}
                  icon={<CalendarCheck2 className="site-icon" aria-hidden="true" focusable="false" />}
                  actions={
                    <Link href="/painel/agenda?tab=consultas" className="inline-action-link">
                      Abrir tabela da agenda
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </Link>
                  }
                >
                  {overview.scheduling.upcomingAppointments.length === 0 ? (
                    <div className="soft-panel" style={{ padding: "var(--space-5)", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                      <span className="muted">Nenhuma consulta futura confirmada na janela atual.</span>
                      <Link href="/painel/agenda?acao=nova-consulta" className="button button-secondary button-sm">
                        + Agendar consulta
                      </Link>
                    </div>
                  ) : (
                    <PanelList ariaLabel="Próximos atendimentos confirmados">
                      {overview.scheduling.upcomingAppointments.map((appt) => (
                        <PanelListItem
                          key={appt.id}
                          href={`/painel/agenda?tab=consultas&inspect=${appt.id}`}
                          leading={<PanelAvatar name={appt.patientName} />}
                          title={appt.patientName}
                          meta={`${appt.serviceLabel} • ${formatDateTimePt(appt.startsAt, appt.timezone)}`}
                          trailing={
                            <span className="status-badge status-info">
                              {appt.modality === "ONLINE" ? "Telemedicina" : "Presencial"}
                            </span>
                          }
                        />
                      ))}
                    </PanelList>
                  )}
                </PanelSection>
              )}

              {overview.scheduling && chartDays.length > 0 && (
                <PanelSection
                  title="Agenda dos próximos 7 dias"
                  subtitle="Consultas confirmadas por modalidade, no fuso de Brasília."
                  icon={<CalendarCheck2 className="site-icon" aria-hidden="true" focusable="false" />}
                >
                  <AppointmentsChart data={chartDays} />
                  <p className="panel-chart-caption">
                    Gráfico ilustrativo das consultas confirmadas na janela operacional.
                  </p>
                </PanelSection>
              )}


              {overview.editorial && (
                <PanelSection
                  title="Conteúdos recentes do blog"
                  subtitle="Últimas atualizações do acervo educativo."
                  icon={<FileText className="site-icon" aria-hidden="true" focusable="false" />}
                  actions={
                    <Link href="/painel/conteudos" className="inline-action-link">
                      Abrir tabela editorial
                      <ArrowRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </Link>
                  }
                >
                  {overview.editorial.recentArticles.length === 0 ? (
                    <p className="muted">Nenhum artigo cadastrado até o momento.</p>
                  ) : (
                    <PanelList ariaLabel="Conteúdos recentes do blog">
                      {overview.editorial.recentArticles.slice(0, 4).map((art) => (
                        <PanelListItem
                          key={art.id}
                          href={`/painel/conteudos/${art.id}`}
                          title={art.title}
                          meta={`${art.category} • v${art.version}`}
                          trailing={<ArticleStatusBadge status={art.status} />}
                        />
                      ))}
                    </PanelList>
                  )}
                </PanelSection>
              )}
            </div>

            <div className="workspace-aside">
              <PanelSection title="Ações conectadas" icon={<PanelIcon name="sliders" />}>
                <div className="panel-quick-grid">
                  {overview.scheduling && (
                    <>
                      <Link href="/painel/agenda?acao=nova-consulta" className="panel-quick-tile">
                        <span className="icon-chip" aria-hidden="true">
                          <CalendarPlus className="site-icon" focusable="false" />
                        </span>
                        <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                          <span className="panel-quick-tile-title">Agendar nova consulta</span>
                          <span className="panel-quick-tile-sub">Paciente, serviço e horário livre</span>
                        </span>
                      </Link>
                      {canOpenPatients && (
                        <>
                          <Link href="/painel/pacientes?acao=novo-paciente" className="panel-quick-tile">
                            <span className="icon-chip" aria-hidden="true">
                              <UserPlus className="site-icon" focusable="false" />
                            </span>
                            <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                              <span className="panel-quick-tile-title">Cadastrar novo paciente</span>
                              <span className="panel-quick-tile-sub">Acesso mínimo ao Portal do paciente</span>
                            </span>
                          </Link>
                          <Link href="/painel/pacientes" className="panel-quick-tile">
                            <span className="icon-chip" aria-hidden="true">
                              <Users className="site-icon" focusable="false" />
                            </span>
                            <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                              <span className="panel-quick-tile-title">Gestão de pacientes</span>
                              <span className="panel-quick-tile-sub">Busca, ficha, histórico e agendamento</span>
                            </span>
                          </Link>
                        </>
                      )}
                    </>
                  )}
                  {overview.editorial && (
                    <Link href="/painel/conteudos/novo" className="panel-quick-tile">
                      <span className="icon-chip" aria-hidden="true">
                        <FilePlus2 className="site-icon" focusable="false" />
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                        <span className="panel-quick-tile-title">Criar rascunho educativo</span>
                        <span className="panel-quick-tile-sub">Artigo estruturado para o blog</span>
                      </span>
                    </Link>
                  )}
                  {activeModules.some((mod) => mod.id === "admin") && (
                    <Link href="/painel/administracao/configuracoes" className="panel-quick-tile">
                      <span className="icon-chip" aria-hidden="true">
                        <SlidersHorizontal className="site-icon" focusable="false" />
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                        <span className="panel-quick-tile-title">Configurações institucionais</span>
                        <span className="panel-quick-tile-sub">Titulação, CRM/RQE, contato e LGPD</span>
                      </span>
                    </Link>
                  )}


                  {activeModules.map((mod) => (
                    <Link key={mod.id} href={mod.href} className="panel-quick-tile">
                      <span className="icon-chip" aria-hidden="true">
                        <PanelIcon name={mod.icon} />
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                        <span className="panel-quick-tile-title">{mod.title}</span>
                        <span className="panel-quick-tile-sub">{mod.group}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </PanelSection>

              <section
                className="tinted-panel"
                aria-label="Sessão autenticada"
                style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
              >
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

