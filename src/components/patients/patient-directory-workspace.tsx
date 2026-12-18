"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CalendarPlus,
  ClipboardList,
  UserPlus,
  Users,
} from "lucide-react";
import { DataTable, DataTableRowActions } from "@/components/dashboard/data-table";
import { PanelKpi } from "@/components/dashboard/panel-kpi";
import { PanelAvatar } from "@/components/dashboard/panel-avatar";
import {
  NewAppointmentDialog,
  NewPatientDialog,
} from "@/components/scheduling/staff-agenda-dialogs";
import { PatientDetailDrawer } from "@/components/patients/patient-detail-drawer";
import {
  applyPatientDirectoryQuery,
  normalizeDirectoryFilter,
  type PatientDirectoryFilter,
  type PatientDirectorySort,
  type PatientDirectorySummary,
} from "@/modules/patients/directory-filters.mjs";
import type { PatientDirectoryItemDto } from "@/modules/patients/patient-directory-store";
import type {
  ServiceCatalogDto,
  StaffPatientOptionDto,
} from "@/modules/scheduling/scheduling-store";
import type { ComputedSlotOption } from "@/modules/scheduling/availability.mjs";

function formatDateTimeSp(iso: string, timezone = "America/Sao_Paulo"): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

interface ScheduleData {
  services: ServiceCatalogDto[];
  slotsByService: Record<string, ComputedSlotOption[]>;
  patients: StaffPatientOptionDto[];
  timezone: string;
}

export function PatientDirectoryWorkspace({
  initialItems,
  initialSummary,
  timezone,
  initialQuery,
  initialFilter,
  initialSort,
  canReadClinical,
  initialPatientId = null,
  initialAction = null,
}: {
  initialItems: PatientDirectoryItemDto[];
  initialSummary: PatientDirectorySummary;
  timezone: string;
  initialQuery: string;
  initialFilter: PatientDirectoryFilter;
  initialSort: PatientDirectorySort;
  canReadClinical: boolean;
  initialPatientId?: string | null;
  initialAction?: "novo-paciente" | null;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [summary, setSummary] = useState(initialSummary);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setSummary(initialSummary);
  }, [initialSummary]);

  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<PatientDirectoryFilter>(initialFilter);
  const [sort] = useState<PatientDirectorySort>(initialSort);

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialPatientId);
  const [pendingSelectId, setPendingSelectId] = useState<string | null>(null);

  const [newPatientOpen, setNewPatientOpen] = useState(initialAction === "novo-paciente");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedulePatientId, setSchedulePatientId] = useState("");
  const [scheduleData, setScheduleData] = useState<ScheduleData | null>(null);
  const [schedulePrepBusy, setSchedulePrepBusy] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingSelectId) return;
    if (items.some((patient) => patient.id === pendingSelectId)) {
      setSelectedPatientId(pendingSelectId);
      setPendingSelectId(null);
    }
  }, [items, pendingSelectId]);

  const selectedPatient = useMemo(
    () =>
      selectedPatientId
        ? items.find((patient) => patient.id === selectedPatientId) ?? null
        : null,
    [items, selectedPatientId]
  );

  const filteredItems = useMemo(
    () => applyPatientDirectoryQuery(items, { query, filter, sort }),
    [items, query, filter, sort]
  );

  const closeDrawer = () => {
    setSelectedPatientId(null);
    if (initialPatientId) {
      router.replace("/painel/pacientes", { scroll: false });
    }
  };

  async function openSchedule(patientId?: string) {
    if (schedulePrepBusy) return;
    setScheduleError(null);
    setSchedulePatientId(patientId ?? "");
    if (scheduleData) {
      setScheduleOpen(true);
      return;
    }
    setSchedulePrepBusy(true);
    const toastId = toast.loading("Carregando horários disponíveis...");
    try {
      const response = await fetch("/api/medico/agenda", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; workspace?: ScheduleData }
        | null;
      toast.dismiss(toastId);
      if (!response.ok || !data?.ok || !data.workspace) {
        if (response.status === 429) {
          toast.error("Muitas leituras em sequência. Aguarde um instante.");
        } else {
          toast.error("Não foi possível carregar os horários agora.");
        }
        return;
      }
      setScheduleData({
        services: data.workspace.services,
        slotsByService: data.workspace.slotsByService,
        patients: data.workspace.patients,
        timezone: data.workspace.timezone,
      });
      setScheduleOpen(true);
    } catch {
      toast.dismiss(toastId);
      toast.error("Falha de conexão ao carregar os horários.");
    } finally {
      setSchedulePrepBusy(false);
    }
  }

  async function submitSchedule(payload: {
    patientId: string;
    serviceCode: string;
    startsAt: string;
  }) {
    if (scheduleBusy) return;
    setScheduleBusy(true);
    setScheduleError(null);
    try {
      const response = await fetch("/api/medico/appointments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setScheduleError(data?.message ?? "Não foi possível agendar a consulta.");
        return;
      }
      setScheduleOpen(false);
      setScheduleData(null);
      toast.success("Consulta agendada para o paciente.");
      router.refresh();
    } catch {
      setScheduleError("Falha de conexão ao agendar consulta.");
    } finally {
      setScheduleBusy(false);
    }
  }

  function handlePatientCreated(patient: { id: string; name: string }) {
    setNewPatientOpen(false);
    setPendingSelectId(patient.id);
    setScheduleData(null);
    toast.success(`Paciente ${patient.name} cadastrado com acesso ao Portal.`);
    router.refresh();
  }


  const columns: Array<ColumnDef<PatientDirectoryItemDto, unknown>> = [
    {
      accessorKey: "name",
      header: "Paciente",
      enableHiding: false,
      cell: ({ row }) => (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", minWidth: 0 }}>
          <PanelAvatar name={row.original.name} />
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.name}</span>
            <span className="data-table-cell-sub">{row.original.email}</span>
          </div>
        </div>
      ),
    },
    {
      id: "next",
      header: "Próxima consulta",
      accessorFn: (row) => row.nextAppointment?.startsAt ?? "",
      cell: ({ row }) =>
        row.original.nextAppointment ? (
          <div className="data-table-cell-main">
            <strong style={{ color: "var(--brand-deep)" }}>
              {formatDateTimeSp(row.original.nextAppointment.startsAt, timezone)}
            </strong>
            <span className="data-table-cell-sub">
              {row.original.nextAppointment.serviceLabel} •{" "}
              {row.original.nextAppointment.modality === "ONLINE" ? "Telemedicina" : "Presencial"}
            </span>
          </div>
        ) : (
          <span className="muted">Sem consulta futura</span>
        ),
    },
    {
      id: "history",
      header: "Histórico",
      enableSorting: false,
      cell: ({ row }) => {
        const { completed, noShow, cancelled } = row.original.counts;
        if (completed + noShow + cancelled === 0) {
          return <span className="muted">Sem histórico</span>;
        }
        return (
          <div className="action-cluster">
            {completed > 0 && (
              <span className="status-badge status-success">{completed} concluída(s)</span>
            )}
            {noShow > 0 && (
              <span className="status-badge status-warning">{noShow} ausência(s)</span>
            )}
            {cancelled > 0 && (
              <span className="status-badge status-danger">{cancelled} cancelada(s)</span>
            )}
          </div>
        );
      },
    },
    {
      id: "situation",
      header: "Situação",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="action-cluster">
          {row.original.pendingRequestCount > 0 && (
            <span className="status-badge status-warning">Solicitação pendente</span>
          )}
          {row.original.nextAppointment && (
            <span className="status-badge status-info">Consulta futura</span>
          )}
          {!row.original.nextAppointment && row.original.pendingRequestCount === 0 && (
            <span className="status-badge">Sem agenda</span>
          )}
        </div>
      ),
    },
    {
      id: "actions",
      header: "Ações",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const patient = row.original;
        const actions = [
          { label: "Abrir ficha", onSelect: () => setSelectedPatientId(patient.id) },
          { label: "Agendar consulta", onSelect: () => void openSchedule(patient.id) },
          ...(canReadClinical
            ? [
                {
                  label: "Ver prontuários",
                  onSelect: () =>
                    router.push(`/painel/prontuarios?paciente=${encodeURIComponent(patient.id)}`),
                },
                {
                  label: "Emitir documento",
                  onSelect: () =>
                    router.push(
                      `/painel/documentos-emitidos?paciente=${encodeURIComponent(patient.id)}`
                    ),
                },
              ]
            : []),
        ];
        return <DataTableRowActions label={`Ações de ${patient.name}`} actions={actions} />;
      },
    },
  ];


  return (
    <>
      <section aria-label="Indicadores do diretório de pacientes">
        <div className="panel-kpi-grid panel-kpi-grid-four">
          <PanelKpi
            label="Pacientes cadastrados"
            value={summary.total}
            icon={<Users className="site-icon" aria-hidden="true" focusable="false" />}
            meta={<span>Diretório do consultório</span>}
          />
          <PanelKpi
            label="Com consulta futura"
            value={summary.withUpcoming}
            icon={<CalendarPlus className="site-icon" aria-hidden="true" focusable="false" />}
            meta={<span>{summary.withoutUpcoming} sem consulta futura</span>}
          />
          <PanelKpi
            label="Solicitações pendentes"
            value={summary.withPendingRequest}
            icon={<ClipboardList className="site-icon" aria-hidden="true" focusable="false" />}
            meta={<span>Aguardando decisão na agenda</span>}
          />
          <PanelKpi
            label="Novos em 30 dias"
            value={summary.newLast30Days}
            icon={<UserPlus className="site-icon" aria-hidden="true" focusable="false" />}
            meta={<span>Cadastros recentes</span>}
            accent
          />
        </div>
      </section>

      <DataTable
        caption="Diretório de pacientes do consultório"
        title={`Pacientes (${filteredItems.length} de ${items.length})`}
        subtitle="Pesquise por nome ou e-mail, filtre por situação e abra a ficha para agendar ou acessar prontuários."
        headerActions={
          <button type="button" className="button" onClick={() => setNewPatientOpen(true)}>
            <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Cadastrar paciente</span>
          </button>
        }
        data={filteredItems}
        columns={columns}
        getRowId={(row) => row.id}
        initialSorting={
          sort === "next"
            ? [{ id: "next", desc: false }]
            : sort === "name"
              ? [{ id: "name", desc: false }]
              : []
        }
        searchValue={query}
        onSearchChange={setQuery}
        searchLabel="Buscar paciente por nome ou e-mail"
        searchPlaceholder="Buscar paciente por nome ou e-mail..."
        chipFilters={[
          {
            label: "Situação",
            value: filter,
            onChange: (next) => setFilter(normalizeDirectoryFilter(next)),
            options: [
              { value: "all", label: "Todos", count: summary.total },
              { value: "upcoming", label: "Com consulta futura", count: summary.withUpcoming },
              { value: "no-upcoming", label: "Sem consulta futura", count: summary.withoutUpcoming },
              { value: "pending", label: "Solicitação pendente", count: summary.withPendingRequest },
            ],
          },
        ]}
        onRowClick={(patient) => setSelectedPatientId(patient.id)}
        emptyIcon={<Users className="site-icon-lg" aria-hidden="true" focusable="false" />}
        emptyTitle={
          query.trim().length > 0
            ? "Nenhum paciente encontrado para esta busca"
            : filter !== "all"
              ? "Nenhum paciente nesta situação"
              : "Nenhum paciente cadastrado ainda"
        }
        emptyDescription={
          query.trim().length > 0
            ? "Revise a grafia ou busque pelo e-mail cadastrado no Portal do paciente."
            : "Cadastre o primeiro paciente para liberar agendamentos e o acesso ao Portal do paciente."
        }
        emptyAction={
          <button type="button" className="button" onClick={() => setNewPatientOpen(true)}>
            <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Cadastrar paciente</span>
          </button>
        }
        renderMobileCard={(patient) => (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <PanelAvatar name={patient.name} />
              <div className="data-table-cell-main">
                <span className="data-table-cell-title">{patient.name}</span>
                <span className="data-table-cell-sub">{patient.email}</span>
              </div>
            </div>
            <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
              {patient.nextAppointment
                ? `Próxima: ${formatDateTimeSp(patient.nextAppointment.startsAt, timezone)} • ${patient.nextAppointment.serviceLabel}`
                : "Sem consulta futura agendada"}
            </span>
            <div className="action-cluster">
              {patient.pendingRequestCount > 0 && (
                <span className="status-badge status-warning">Solicitação pendente</span>
              )}
              {patient.nextAppointment && (
                <span className="status-badge status-info">Consulta futura</span>
              )}
            </div>
            <div className="action-cluster">
              <button
                type="button"
                className="button button-secondary button-sm"
                onClick={() => setSelectedPatientId(patient.id)}
              >
                Abrir ficha
              </button>
              <button
                type="button"
                className="button button-sm"
                onClick={() => void openSchedule(patient.id)}
                disabled={schedulePrepBusy}
              >
                + Agendar
              </button>
            </div>
          </div>
        )}
      />


      <PatientDetailDrawer
        open={Boolean(selectedPatient)}
        patient={selectedPatient}
        canReadClinical={canReadClinical}
        onClose={closeDrawer}
        onSchedule={(patientId) => {
          setSelectedPatientId(null);
          void openSchedule(patientId);
        }}
      />

      <NewPatientDialog
        open={newPatientOpen}
        onClose={() => {
          setNewPatientOpen(false);
          if (initialAction === "novo-paciente") {
            router.replace("/painel/pacientes", { scroll: false });
          }
        }}
        busy={false}
        onSuccess={handlePatientCreated}
      />

      {scheduleData && (
        <NewAppointmentDialog
          open={scheduleOpen}
          onClose={() => setScheduleOpen(false)}
          patients={scheduleData.patients}
          services={scheduleData.services}
          slotsByService={scheduleData.slotsByService}
          timezone={scheduleData.timezone}
          initialPatientId={schedulePatientId || undefined}
          busy={scheduleBusy}
          errorMsg={scheduleError}
          onSubmit={submitSchedule}
          onSwitchToNewPatient={() => {
            setScheduleOpen(false);
            setNewPatientOpen(true);
          }}
        />
      )}
    </>
  );
}

