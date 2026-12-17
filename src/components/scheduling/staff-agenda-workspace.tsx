"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  Clock,
  Sliders,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  canRecordAppointmentOutcome,
  getStaffAppointmentStatusMeta,
} from "@/modules/scheduling/outcomes.mjs";
import { localDateTimeToUtc } from "@/modules/scheduling/availability.mjs";
import type {
  StaffAppointmentDto,
  StaffPatientOptionDto,
  StaffPendingRequestDto,
  StaffSchedulingWorkspaceDto,
} from "@/modules/scheduling/scheduling-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { DataTable } from "@/components/dashboard/data-table";
import { PanelTabs, type PanelTabOption } from "@/components/dashboard/panel-tabs";
import {
  AgendaCalendarView,
  type EmptySlotSelection,
} from "@/components/scheduling/agenda-calendar-view";
import {
  ConfirmStaffActionDialog,
  NewAppointmentDialog,
  NewPatientDialog,
  RequestQuickInspectDialog,
  RescheduleAppointmentDialog,
  SlotRangeActionDialog,
  type PendingStaffConfirm,
  type SelectedGridRange,
} from "@/components/scheduling/staff-agenda-dialogs";
import { AppointmentInspectDrawer } from "@/components/scheduling/staff-appointment-drawer";
import { StaffAvailabilityTab } from "@/components/scheduling/staff-availability-tab";

export type AgendaTabId = "consultas" | "solicitacoes" | "pacientes" | "disponibilidade";
type StatusFilter = "ALL" | "CONFIRMED" | "COMPLETED" | "NO_SHOW" | "CANCELLED";

export interface StaffAgendaInitialQuery {
  tab?: string;
  acao?: string;
  status?: string;
  patientId?: string;
  inspect?: string;
}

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

function modalityLabel(modality: "IN_PERSON" | "ONLINE"): string {
  return modality === "ONLINE" ? "Telemedicina (online)" : "Presencial";
}

function resolveValidTab(raw: string | undefined, canManageAvailability: boolean): AgendaTabId {
  const clean = (raw ?? "").trim().toLowerCase();
  if (clean === "solicitacoes") return "solicitacoes";
  if (clean === "pacientes") return "pacientes";
  if (clean === "disponibilidade" && canManageAvailability) return "disponibilidade";
  return "consultas";
}

function resolveValidStatus(raw: string | undefined): StatusFilter {
  const clean = (raw ?? "").trim().toUpperCase();
  if (
    clean === "CONFIRMED" ||
    clean === "COMPLETED" ||
    clean === "NO_SHOW" ||
    clean === "CANCELLED"
  ) {
    return clean;
  }
  return "ALL";
}

export function StaffAgendaWorkspace({
  initialWorkspace,
  canManageAvailability = true,
  canOpenClinicalRecord = false,
  initialQuery,
}: {
  initialWorkspace: StaffSchedulingWorkspaceDto;
  canManageAvailability?: boolean;
  canOpenClinicalRecord?: boolean;
  initialQuery?: StaffAgendaInitialQuery;
}) {
  const router = useRouter();
  const [remoteWorkspace, setRemoteWorkspace] = useState<StaffSchedulingWorkspaceDto | null>(null);
  const [loadingWindow, setLoadingWindow] = useState(false);
  const activeRemoteRangeRef = useRef<{ startDateKey: string; endDateKey: string } | null>(null);
  const remoteFetchSeqRef = useRef(0);
  const remoteWorkspaceRef = useRef<StaffSchedulingWorkspaceDto | null>(null);
  remoteWorkspaceRef.current = remoteWorkspace;

  useEffect(() => {
    const range = activeRemoteRangeRef.current;
    if (!range) {
      remoteFetchSeqRef.current += 1;
      setRemoteWorkspace((prev) => (prev === null ? prev : null));
      return;
    }
    const reqSeq = ++remoteFetchSeqRef.current;
    let cancelled = false;
    fetch(
      `/api/medico/agenda?from=${encodeURIComponent(range.startDateKey)}&to=${encodeURIComponent(range.endDateKey)}`,
      { cache: "no-store" }
    )
      .then((res) =>
        res.ok
          ? (res.json().catch(() => null) as Promise<{
              ok?: boolean;
              workspace?: StaffSchedulingWorkspaceDto;
            } | null>)
          : null
      )
      .then((data) => {
        if (
          !cancelled &&
          remoteFetchSeqRef.current === reqSeq &&
          data?.ok &&
          data.workspace
        ) {
          setRemoteWorkspace(data.workspace);
        }
      })
      .catch(() => {
        // Keep current loaded window on transient network failure
      });
    return () => {
      cancelled = true;
    };
  }, [initialWorkspace]);

  const ws = remoteWorkspace ?? initialWorkspace;

  const [nowMs, setNowMs] = useState<number>(() => Date.parse(ws.serverNow));
  useEffect(() => {
    setNowMs(Date.parse(ws.serverNow));
  }, [ws.serverNow]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const [activeTab, setActiveTab] = useState<AgendaTabId>(() =>
    resolveValidTab(initialQuery?.tab, canManageAvailability)
  );
  const [filterStatus, setFilterStatus] = useState<StatusFilter>(() =>
    resolveValidStatus(initialQuery?.status)
  );
  const [filterModality, setFilterModality] = useState<"ALL" | "IN_PERSON" | "ONLINE">("ALL");
  const [filterPatientId, setFilterPatientId] = useState<string>(initialQuery?.patientId ?? "");
  const [appointmentSearch, setAppointmentSearch] = useState("");
  const [requestSearch, setRequestSearch] = useState("");
  const [patientSearch, setPatientSearch] = useState("");

  // Modals & SlideDrawer state
  const [newApptOpen, setNewApptOpen] = useState(initialQuery?.acao === "nova-consulta");
  const [newApptPatientId, setNewApptPatientId] = useState<string | undefined>(
    initialQuery?.patientId
  );
  const [newApptServiceCode, setNewApptServiceCode] = useState<string | undefined>(undefined);
  const [newApptSlotIso, setNewApptSlotIso] = useState<string | undefined>(undefined);
  const [clickedSlotLabel, setClickedSlotLabel] = useState<string | null>(null);
  const [clickedSlotStartsAt, setClickedSlotStartsAt] = useState<string | null>(null);
  const [newApptError, setNewApptError] = useState<string | null>(null);
  const [newPatientOpen, setNewPatientOpen] = useState(initialQuery?.acao === "novo-paciente");

  const [inspectApptId, setInspectApptId] = useState<string | null>(
    initialQuery?.inspect ?? null
  );
  const [inspectPatientId, setInspectPatientId] = useState<string | null>(null);
  const [quickInspectReq, setQuickInspectReq] = useState<StaffPendingRequestDto | null>(null);
  const [selectedGridRange, setSelectedGridRange] = useState<SelectedGridRange | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<StaffAppointmentDto | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingStaffConfirm | null>(null);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialQuery?.tab) {
      setActiveTab(resolveValidTab(initialQuery.tab, canManageAvailability));
    }
    if (initialQuery?.status) {
      setFilterStatus(resolveValidStatus(initialQuery.status));
    }
    if (initialQuery?.acao === "nova-consulta") {
      setNewApptServiceCode("");
      setNewApptSlotIso("");
      setClickedSlotLabel("");
      setClickedSlotStartsAt("");
      setNewApptOpen(true);
    } else if (initialQuery?.acao === "novo-paciente") {
      setNewPatientOpen(true);
    }
    if (initialQuery?.inspect) {
      setInspectApptId(initialQuery.inspect);
    }
  }, [
    initialQuery?.tab,
    initialQuery?.status,
    initialQuery?.acao,
    initialQuery?.inspect,
    canManageAvailability,
  ]);

  useEffect(() => {
    if (feedbackError) {
      feedbackRef.current?.scrollIntoView({ behavior: "auto", block: "nearest" });
    }
  }, [feedbackError]);

  const switchTab = useCallback(
    (next: AgendaTabId) => {
      setActiveTab(next);
      router.replace(next === "consultas" ? "/painel/agenda" : `/painel/agenda?tab=${next}`, {
        scroll: false,
      });
    },
    [router]
  );

  function clearFeedback() {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setNewApptError(null);
  }

  async function handleCreateAppointment(payload: {
    patientId: string;
    serviceCode: string;
    startsAt: string;
  }) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey("create-appt");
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
        setNewApptError(data?.message ?? "Não foi possível confirmar o agendamento.");
        return;
      }
      setNewApptOpen(false);
      setFeedbackSuccess("Consulta agendada e confirmada com sucesso.");
      router.refresh();
    } catch {
      setNewApptError("Falha de conexão ao registrar a consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReschedule(appointmentId: string, version: number, nextStartsAt: string) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey(`resched-${appointmentId}`);
    try {
      const response = await fetch(`/api/medico/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startsAt: nextStartsAt, version }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível reagendar a consulta.");
        if (response.status === 409) router.refresh();
        return;
      }
      setRescheduleTarget(null);
      setFeedbackSuccess("Consulta reagendada com sucesso.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao reagendar a consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRequestDecision(
    requestId: string,
    version: number,
    decision: "approve" | "reject"
  ) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey(`req-${decision}-${requestId}`);
    try {
      const response = await fetch(
        `/api/medico/appointment-requests/${requestId}/${decision}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version }),
        }
      );
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível registrar a decisão da solicitação.");
        if (response.status === 409) router.refresh();
        return;
      }
      setPendingConfirm(null);
      setFeedbackSuccess(
        decision === "approve"
          ? "Solicitação aprovada e consulta confirmada na agenda."
          : "Solicitação recusada com registro preservado."
      );
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao processar a solicitação.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleExecutePendingConfirm() {
    if (!pendingConfirm || busyKey) return;
    if (pendingConfirm.kind === "REJECT_REQ") {
      await handleRequestDecision(
        pendingConfirm.request.id,
        pendingConfirm.request.version,
        "reject"
      );
      return;
    }

    if (pendingConfirm.kind === "DRAG_RESCHEDULE") {
      const target = pendingConfirm;
      setPendingConfirm(null);
      await handleReschedule(
        target.appointment.id,
        target.appointment.version,
        target.nextStartsAt
      );
      return;
    }

    clearFeedback();
    if (pendingConfirm.kind === "CANCEL") {
      setBusyKey(`cancel-${pendingConfirm.appointment.id}`);
      try {
        const response = await fetch(
          `/api/medico/appointments/${pendingConfirm.appointment.id}/cancel`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          }
        );
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; message?: string }
          | null;
        if (!response.ok || !data?.ok) {
          setFeedbackError(data?.message ?? "Não foi possível cancelar a consulta.");
          if (response.status === 409) router.refresh();
          return;
        }
        setPendingConfirm(null);
        setFeedbackSuccess("Consulta cancelada e horário liberado na agenda.");
        router.refresh();
      } catch {
        setFeedbackError("Falha de conexão ao cancelar a consulta.");
      } finally {
        setBusyKey(null);
      }
      return;
    }

    const targetStatus = pendingConfirm.kind;
    setBusyKey(`outcome-${pendingConfirm.appointment.id}`);
    try {
      const response = await fetch(
        `/api/medico/appointments/${pendingConfirm.appointment.id}/outcome`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: targetStatus,
            version: pendingConfirm.appointment.version,
          }),
        }
      );
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível registrar o desfecho da consulta.");
        if (response.status === 409) router.refresh();
        return;
      }
      setPendingConfirm(null);
      setFeedbackSuccess(
        targetStatus === "COMPLETED"
          ? "Consulta marcada como concluída."
          : "Ausência do paciente registrada."
      );
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao registrar o desfecho da consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddRule(payload: {
    dayOfWeek: number;
    startMinute: number;
    endMinute: number;
  }) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey("add-rule");
    try {
      const response = await fetch("/api/medico/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "RULE", ...payload }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível adicionar a regra semanal.");
        return;
      }
      setFeedbackSuccess("Regra semanal de disponibilidade adicionada.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao salvar regra semanal.");
    } finally {
      setBusyKey(null);
    }
  }

  const handleAddException = useCallback(
    async (payload: {
      kind: "BLOCK" | "EXTRA_OPENING";
      startsAt: string;
      endsAt: string;
    }) => {
      if (busyKey) return;
      clearFeedback();
      setBusyKey("add-exception");
      try {
        const response = await fetch("/api/medico/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "EXCEPTION", ...payload }),
        });
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; message?: string }
          | null;
        if (!response.ok || !data?.ok) {
          setFeedbackError(data?.message ?? "Não foi possível salvar a exceção de agenda.");
          return;
        }
        setFeedbackSuccess(
          payload.kind === "BLOCK"
            ? "Bloqueio de agenda registrado com sucesso."
            : "Abertura extra registrada com sucesso."
        );
        router.refresh();
      } catch {
        setFeedbackError("Falha de conexão ao salvar exceção.");
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, router]
  );

  const handleRemoveAvailability = useCallback(
    async (entryId: string) => {
      if (busyKey) return;
      clearFeedback();
      setBusyKey(`del-avail-${entryId}`);
      try {
        const response = await fetch(`/api/medico/availability/${entryId}`, {
          method: "DELETE",
        });
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; message?: string }
          | null;
        if (!response.ok || !data?.ok) {
          setFeedbackError(data?.message ?? "Não foi possível remover o item de disponibilidade.");
          return;
        }
        setFeedbackSuccess("Disponibilidade atualizada com sucesso.");
        router.refresh();
      } catch {
        setFeedbackError("Falha de conexão ao remover item de disponibilidade.");
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, router]
  );

  const handleVisibleRangeChange = useCallback(
    async (startDateKey: string, endDateKey: string) => {
      const rangeStartMs = localDateTimeToUtc(
        startDateKey,
        0,
        initialWorkspace.timezone
      ).getTime();
      const rangeEndMs = localDateTimeToUtc(
        endDateKey,
        1439,
        initialWorkspace.timezone
      ).getTime();
      const initFromMs = Date.parse(initialWorkspace.windowFromIso);
      const initUntilMs = Date.parse(initialWorkspace.windowUntilIso);

      if (
        !Number.isNaN(initFromMs) &&
        !Number.isNaN(initUntilMs) &&
        rangeStartMs >= initFromMs &&
        rangeEndMs <= initUntilMs
      ) {
        remoteFetchSeqRef.current += 1;
        activeRemoteRangeRef.current = null;
        setRemoteWorkspace((prev) => (prev === null ? prev : null));
        return;
      }

      const currentRemote = remoteWorkspaceRef.current;
      if (currentRemote) {
        const loadedFromMs = Date.parse(currentRemote.windowFromIso);
        const loadedUntilMs = Date.parse(currentRemote.windowUntilIso);
        if (
          !Number.isNaN(loadedFromMs) &&
          !Number.isNaN(loadedUntilMs) &&
          rangeStartMs >= loadedFromMs &&
          rangeEndMs <= loadedUntilMs
        ) {
          return;
        }
      }

      const reqSeq = ++remoteFetchSeqRef.current;
      activeRemoteRangeRef.current = { startDateKey, endDateKey };
      setLoadingWindow(true);
      try {
        const res = await fetch(
          `/api/medico/agenda?from=${encodeURIComponent(startDateKey)}&to=${encodeURIComponent(endDateKey)}`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; workspace?: StaffSchedulingWorkspaceDto }
          | null;
        if (
          remoteFetchSeqRef.current === reqSeq &&
          res.ok &&
          data?.ok &&
          data.workspace
        ) {
          setRemoteWorkspace(data.workspace);
        }
      } catch {
        // Keep current loaded window on transient network failure
      } finally {
        if (remoteFetchSeqRef.current === reqSeq) {
          setLoadingWindow(false);
        }
      }
    },
    [
      initialWorkspace.timezone,
      initialWorkspace.windowFromIso,
      initialWorkspace.windowUntilIso,
    ]
  );

  const openBookingAtSlot = useCallback(
    (
      slot: EmptySlotSelection,
      opts?: { forcedPatientId?: string; preferredServiceCode?: string }
    ) => {
      clearFeedback();
      let matchedServiceCode: string | undefined = opts?.preferredServiceCode;
      let matchedSlotIso: string | undefined;

      const servicesToScan = opts?.preferredServiceCode
        ? [
            ...ws.services.filter((s) => s.code === opts.preferredServiceCode),
            ...ws.services.filter((s) => s.code !== opts.preferredServiceCode),
          ]
        : ws.services;

      for (const svc of servicesToScan) {
        const svcSlots = ws.slotsByService[svc.code] ?? [];
        const exact = svcSlots.find((s) => s.startsAt === slot.startsAtIso);
        if (exact) {
          matchedServiceCode = svc.code;
          matchedSlotIso = exact.startsAt;
          break;
        }
      }

      if (!matchedSlotIso) {
        const clickMs = Date.parse(slot.startsAtIso);
        let bestDiff = Number.POSITIVE_INFINITY;
        for (const svc of servicesToScan) {
          const sameDaySlots = (ws.slotsByService[svc.code] ?? []).filter(
            (s) => s.dateKey === slot.dateKey
          );
          for (const candidate of sameDaySlots) {
            const diff = Math.abs(Date.parse(candidate.startsAt) - clickMs);
            if (diff < bestDiff) {
              bestDiff = diff;
              matchedServiceCode = svc.code;
              matchedSlotIso = candidate.startsAt;
            }
          }
        }
      }

      setNewApptPatientId(opts?.forcedPatientId || filterPatientId || undefined);
      setNewApptServiceCode(matchedServiceCode);
      setNewApptSlotIso(matchedSlotIso);
      setClickedSlotLabel(`${slot.dateKey.split("-").reverse().join("/")} às ${slot.timeLabel}`);
      setClickedSlotStartsAt(slot.startsAtIso);
      setNewApptOpen(true);
    },
    [ws.services, ws.slotsByService, filterPatientId]
  );

  const handleSelectEmptySlot = useCallback(
    (slot: EmptySlotSelection) => {
      openBookingAtSlot(slot);
    },
    [openBookingAtSlot]
  );

  const handleUpdateException = useCallback(
    async (exceptionId: string, startsAt: string, endsAt: string) => {
      if (busyKey) return;
      clearFeedback();
      setBusyKey(`upd-avail-${exceptionId}`);
      try {
        const response = await fetch(`/api/medico/availability/${exceptionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ startsAt, endsAt }),
        });
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; message?: string }
          | null;
        if (!response.ok || !data?.ok) {
          setFeedbackError(data?.message ?? "Não foi possível atualizar o período na agenda.");
          return;
        }
        setFeedbackSuccess("Período de exceção atualizado diretamente na grade.");
        router.refresh();
      } catch {
        setFeedbackError("Falha de conexão ao atualizar exceção.");
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, router]
  );

  const handleQuickShiftAppointment = useCallback(
    (appt: StaffAppointmentDto, deltaMinutes: number) => {
      const nextStartsAt = new Date(
        Date.parse(appt.startsAt) + deltaMinutes * 60_000
      ).toISOString();
      const targetLabel = formatDateTimeSp(nextStartsAt, appt.timezone);
      setInspectApptId(null);
      setPendingConfirm({
        kind: "DRAG_RESCHEDULE",
        appointment: appt,
        nextStartsAt,
        targetLabel,
      });
    },
    []
  );

  async function handleQuickBlockSlot(startsAtIso: string) {
    const startMs = Date.parse(startsAtIso);
    if (Number.isNaN(startMs)) return;
    const endsAtIso = new Date(startMs + 60 * 60_000).toISOString();
    setNewApptOpen(false);
    await handleAddException({
      kind: "BLOCK",
      startsAt: startsAtIso,
      endsAt: endsAtIso,
    });
  }

  const counts = useMemo(() => {
    const c = { CONFIRMED: 0, COMPLETED: 0, NO_SHOW: 0, CANCELLED: 0 };
    for (const a of ws.appointments) {
      c[a.status] += 1;
    }
    return c;
  }, [ws.appointments]);

  const filteredAppointments = useMemo(() => {
    const q = appointmentSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return ws.appointments.filter((appt) => {
      if (filterStatus !== "ALL" && appt.status !== filterStatus) return false;
      if (filterModality !== "ALL" && appt.modality !== filterModality) return false;
      if (filterPatientId && appt.patientId !== filterPatientId) return false;
      if (q) {
        const hay = `${appt.patientName} ${appt.serviceLabel} ${formatDateTimeSp(appt.startsAt, appt.timezone)}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ws.appointments, filterStatus, filterModality, filterPatientId, appointmentSearch]);

  const filteredRequests = useMemo(() => {
    const q = requestSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return ws.pendingRequests;
    return ws.pendingRequests.filter((r) =>
      `${r.patientName} ${r.serviceLabel}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(q)
    );
  }, [ws.pendingRequests, requestSearch]);

  const filteredPatients = useMemo(() => {
    const q = patientSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return ws.patients;
    return ws.patients.filter((p) =>
      `${p.name} ${p.email}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(q)
    );
  }, [ws.patients, patientSearch]);

  const inspectedAppointment = useMemo(
    () => (inspectApptId ? ws.appointments.find((a) => a.id === inspectApptId) ?? null : null),
    [inspectApptId, ws.appointments]
  );

  const inspectedPatient = useMemo(() => {
    const pid = inspectedAppointment?.patientId ?? inspectPatientId;
    return pid ? ws.patients.find((p) => p.id === pid) ?? null : null;
  }, [inspectedAppointment, inspectPatientId, ws.patients]);

  const patientAppointmentsForDrawer = useMemo(() => {
    const pid = inspectedAppointment?.patientId ?? inspectPatientId;
    if (!pid) return [];
    return ws.appointments.filter((a) => a.patientId === pid);
  }, [inspectedAppointment, inspectPatientId, ws.appointments]);

  const activePatientFilterObj = useMemo(
    () => (filterPatientId ? ws.patients.find((p) => p.id === filterPatientId) ?? null : null),
    [filterPatientId, ws.patients]
  );

  const tabs = useMemo<Array<PanelTabOption<AgendaTabId>>>(() => {
    const base: Array<PanelTabOption<AgendaTabId>> = [
      { id: "consultas", label: "Consultas", badge: counts.CONFIRMED },
      {
        id: "solicitacoes",
        label: "Solicitações",
        badge: ws.pendingRequests.length,
        alertBadge: true,
      },
      { id: "pacientes", label: "Pacientes", badge: ws.patients.length },
    ];
    if (canManageAvailability) {
      base.push({ id: "disponibilidade", label: "Disponibilidade", badge: ws.rules.length });
    }
    return base;
  }, [counts.CONFIRMED, ws.pendingRequests.length, ws.patients.length, ws.rules.length, canManageAvailability]);

  const appointmentColumns = useMemo<Array<ColumnDef<StaffAppointmentDto>>>(
    () => [
      {
        accessorKey: "patientName",
        header: "Paciente & Serviço",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.patientName}</span>
            <span className="data-table-cell-sub">
              {row.original.serviceLabel} • {modalityLabel(row.original.modality)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "startsAt",
        header: "Data e horário",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <strong style={{ color: "var(--brand-deep)" }}>
              {formatDateTimeSp(row.original.startsAt, row.original.timezone)}
            </strong>
            <span className="data-table-cell-sub">
              {row.original.durationMinutes} min • v{row.original.version}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Situação",
        cell: ({ row }) => {
          const meta = getStaffAppointmentStatusMeta(row.original.status);
          return (
            <span className={`status-badge ${meta.badgeClass}`.trim()}>
              <span className="status-badge-dot" aria-hidden="true" />
              {meta.label}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Ações",
        enableSorting: false,
        cell: ({ row }) => {
          const appt = row.original;
          const isConfirmed = appt.status === "CONFIRMED";
          const canOutcome = canRecordAppointmentOutcome(appt.status, appt.startsAt, nowMs);
          if (!isConfirmed) {
            return (
              <button
                type="button"
                className="button button-ghost button-sm"
                aria-label={`Detalhes da consulta de ${appt.patientName}`}
                onClick={() => {
                  setInspectPatientId(null);
                  setInspectApptId(appt.id);
                }}
              >
                Detalhes
              </button>
            );
          }
          return (
            <div className="action-cluster">
              <button
                type="button"
                className="button button-ghost button-sm"
                aria-label={`Detalhes da consulta de ${appt.patientName}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setInspectPatientId(null);
                  setInspectApptId(appt.id);
                }}
              >
                Detalhes
              </button>
              {canOutcome && (
                <>
                  <button
                    type="button"
                    className="button button-sm"
                    disabled={Boolean(busyKey)}
                    onClick={() => setPendingConfirm({ kind: "COMPLETED", appointment: appt })}
                  >
                    Concluída
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={Boolean(busyKey)}
                    onClick={() => setPendingConfirm({ kind: "NO_SHOW", appointment: appt })}
                  >
                    Não compareceu
                  </button>
                </>
              )}
              <button
                type="button"
                className="button button-secondary button-sm"
                disabled={Boolean(busyKey)}
                onClick={() => setRescheduleTarget(appt)}
              >
                Reagendar
              </button>
              <button
                type="button"
                className="button button-danger button-sm"
                disabled={Boolean(busyKey)}
                onClick={() => setPendingConfirm({ kind: "CANCEL", appointment: appt })}
              >
                Cancelar
              </button>
            </div>
          );
        },
      },
    ],
    [busyKey, nowMs]
  );

  const requestColumns = useMemo<Array<ColumnDef<StaffPendingRequestDto>>>(
    () => [
      {
        accessorKey: "patientName",
        header: "Paciente & Serviço",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.patientName}</span>
            <span className="data-table-cell-sub">
              {row.original.serviceLabel} • {modalityLabel(row.original.modality)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "startsAt",
        header: "Horário desejado",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <strong style={{ color: "var(--brand-deep)" }}>
              {formatDateTimeSp(row.original.startsAt, row.original.timezone)}
            </strong>
            <span className="data-table-cell-sub">{row.original.durationMinutes} min</span>
          </div>
        ),
      },
      {
        id: "status",
        header: "Situação",
        enableSorting: false,
        cell: () => (
          <span className="status-badge status-warning">
            <span className="status-badge-dot" aria-hidden="true" />
            Aguardando confirmação
          </span>
        ),
      },
      {
        id: "actions",
        header: "Decisão",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="action-cluster">
              <button
                type="button"
                className="button button-ghost button-sm"
                aria-label={`Ficha de ${req.patientName}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setInspectApptId(null);
                  setInspectPatientId(req.patientId);
                }}
              >
                Ficha
              </button>
              <button
                type="button"
                className="button button-sm"
                disabled={Boolean(busyKey)}
                aria-busy={busyKey === `req-approve-${req.id}`}
                onClick={() => void handleRequestDecision(req.id, req.version, "approve")}
              >
                Aprovar horário
              </button>
              <button
                type="button"
                className="button button-danger button-sm"
                disabled={Boolean(busyKey)}
                onClick={() => setPendingConfirm({ kind: "REJECT_REQ", request: req })}
              >
                Recusar
              </button>
            </div>
          );
        },
      },
    ],
    [busyKey]
  );

  const patientColumns = useMemo<Array<ColumnDef<StaffPatientOptionDto>>>(
    () => [
      {
        accessorKey: "name",
        header: "Paciente & E-mail",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.name}</span>
            <span className="data-table-cell-sub">{row.original.email}</span>
          </div>
        ),
      },
      {
        accessorKey: "nextAppointmentAt",
        header: "Próxima consulta",
        cell: ({ row }) =>
          row.original.nextAppointmentAt ? (
            <div className="data-table-cell-main">
              <strong style={{ color: "var(--brand-deep)" }}>
                {formatDateTimeSp(row.original.nextAppointmentAt, ws.timezone)}
              </strong>
              <span className="data-table-cell-sub">{row.original.nextServiceLabel}</span>
            </div>
          ) : (
            <span className="muted">Sem horário futuro</span>
          ),
      },
      {
        accessorKey: "totalInWindow",
        header: "Na janela",
        cell: ({ row }) => (
          <div className="action-cluster">
            <span className="status-badge status-info">
              {row.original.confirmedCount} confirmada(s)
            </span>
            {row.original.completedCount > 0 && (
              <span className="status-badge status-success">
                {row.original.completedCount} concluída(s)
              </span>
            )}
            {row.original.hasPendingRequest && (
              <span className="status-badge status-warning">1 solicitação</span>
            )}
          </div>
        ),
      },
      {
        id: "actions",
        header: "Ações",
        enableSorting: false,
        cell: ({ row }) => {
          const pat = row.original;
          return (
            <div className="action-cluster">
              <button
                type="button"
                className="button button-ghost button-sm"
                aria-label={`Ficha de ${pat.name}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setInspectApptId(null);
                  setInspectPatientId(pat.id);
                }}
              >
                Ficha
              </button>
              <button
                type="button"
                className="button button-sm"
                onClick={() => {
                  clearFeedback();
                  setNewApptPatientId(pat.id);
                  setNewApptServiceCode("");
                  setNewApptSlotIso("");
                  setClickedSlotLabel("");
                  setClickedSlotStartsAt("");
                  setNewApptOpen(true);
                }}
              >
                + Agendar
              </button>
              <button
                type="button"
                className="button button-secondary button-sm"
                onClick={() => {
                  setFilterPatientId(pat.id);
                  setFilterStatus("ALL");
                  switchTab("consultas");
                }}
              >
                Ver consultas ({pat.totalInWindow})
              </button>
            </div>
          );
        },
      },
    ],
    [ws.timezone, switchTab]
  );

  return (
    <>
      <DashboardPageHeader
        eyebrow="Atendimento"
        title="Agenda clínica e solicitações"
        description={`Gestão integrada de ${ws.doctorDisplayName}: consultas, fila do portal, diretório de pacientes e disponibilidade (${ws.timezone}).`}
        actions={
          <div className="action-cluster">
            <button
              type="button"
              className="button"
              onClick={() => {
                clearFeedback();
                setNewApptPatientId(filterPatientId || undefined);
                setNewApptServiceCode(undefined);
                setNewApptSlotIso(undefined);
                setClickedSlotLabel(null);
                setClickedSlotStartsAt(null);
                setNewApptOpen(true);
              }}
            >
              <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>+ Nova consulta</span>
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                clearFeedback();
                setNewPatientOpen(true);
              }}
            >
              <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>+ Cadastrar paciente</span>
            </button>
          </div>
        }
      />

      {feedbackError && (
        <div ref={feedbackRef} className="context-notice context-notice-danger" role="alert">
          <p className="form-error">{feedbackError}</p>
        </div>
      )}

      {feedbackSuccess && (
        <div className="context-notice context-notice-success" role="status">
          <p style={{ fontWeight: 600 }}>{feedbackSuccess}</p>
        </div>
      )}

      <section aria-label="Indicadores da agenda">
        <div className="stat-grid stat-grid-4">
          <button
            type="button"
            className={`stat-card stat-card-interactive ${activeTab === "solicitacoes" ? "stat-card-active" : ""}`.trim()}
            onClick={() => switchTab("solicitacoes")}
          >
            <div className="stat-card-top">
              <span className="stat-card-label">Solicitações do portal</span>
              <span className="icon-chip">
                <CalendarClock className="site-icon" aria-hidden="true" focusable="false" />
              </span>
            </div>
            <strong className="stat-card-value">{ws.pendingRequests.length}</strong>
            <div className="stat-card-footer">
              <span>Aguardando decisão</span>
            </div>
          </button>

          <button
            type="button"
            className={`stat-card stat-card-interactive ${activeTab === "consultas" && filterStatus === "CONFIRMED" ? "stat-card-active" : ""}`.trim()}
            onClick={() => {
              setFilterStatus("CONFIRMED");
              switchTab("consultas");
            }}
          >
            <div className="stat-card-top">
              <span className="stat-card-label">Confirmadas na janela</span>
              <span className="icon-chip">
                <CalendarCheck2 className="site-icon" aria-hidden="true" focusable="false" />
              </span>
            </div>
            <strong className="stat-card-value">{counts.CONFIRMED}</strong>
            <div className="stat-card-footer">
              <span>{counts.COMPLETED} concluída(s)</span>
            </div>
          </button>

          <button
            type="button"
            className={`stat-card stat-card-interactive ${activeTab === "pacientes" ? "stat-card-active" : ""}`.trim()}
            onClick={() => switchTab("pacientes")}
          >
            <div className="stat-card-top">
              <span className="stat-card-label">Pacientes cadastrados</span>
              <span className="icon-chip">
                <Users className="site-icon" aria-hidden="true" focusable="false" />
              </span>
            </div>
            <strong className="stat-card-value">{ws.patients.length}</strong>
            <div className="stat-card-footer">
              <span>Diretório completo</span>
            </div>
          </button>

          {canManageAvailability ? (
            <button
              type="button"
              className={`stat-card stat-card-interactive ${activeTab === "disponibilidade" ? "stat-card-active" : ""}`.trim()}
              onClick={() => switchTab("disponibilidade")}
            >
              <div className="stat-card-top">
                <span className="stat-card-label">Regras semanais</span>
                <span className="icon-chip">
                  <Sliders className="site-icon" aria-hidden="true" focusable="false" />
                </span>
              </div>
              <strong className="stat-card-value">{ws.rules.length}</strong>
              <div className="stat-card-footer">
                <span>{ws.exceptions.length} exceção(ões) ativa(s)</span>
              </div>
            </button>
          ) : (
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-card-label">Histórico na janela</span>
                <span className="icon-chip">
                  <Clock className="site-icon" aria-hidden="true" focusable="false" />
                </span>
              </div>
              <strong className="stat-card-value">{ws.appointments.length}</strong>
              <div className="stat-card-footer">
                <span>{counts.NO_SHOW} ausência(s)</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <PanelTabs
        ariaLabel="Seções operacionais da agenda"
        tabs={tabs}
        activeTab={activeTab}
        onChange={switchTab}
        layoutGroupId="staff-agenda-tabs"
      >
        {activeTab === "consultas" && (
          <>
            <AgendaCalendarView
              appointments={filteredAppointments}
              pendingRequests={
                filterStatus === "ALL"
                  ? ws.pendingRequests.filter((r) => {
                      if (filterModality !== "ALL" && r.modality !== filterModality) return false;
                      if (filterPatientId && r.patientId !== filterPatientId) return false;
                      return true;
                    })
                  : []
              }
              patients={ws.patients}
              services={ws.services}
              slotsByService={ws.slotsByService}
              rules={ws.rules}
              exceptions={ws.exceptions}
              timezone={ws.timezone}
              nowMs={nowMs}
              loadingWindow={loadingWindow}
              canManageAvailability={canManageAvailability}
              busy={Boolean(busyKey)}
              onVisibleRangeChange={handleVisibleRangeChange}
              onInspectAppointment={(appt) => {
                setInspectPatientId(null);
                setInspectApptId(appt.id);
              }}
              onInspectRequest={(req) => setQuickInspectReq(req)}
              onSelectEmptySlot={handleSelectEmptySlot}
              onSelectDraggedRange={(range) => {
                clearFeedback();
                setSelectedGridRange(range);
              }}
              onDropReschedule={(appt, nextStartsAtIso, targetLabel) =>
                setPendingConfirm({
                  kind: "DRAG_RESCHEDULE",
                  appointment: appt,
                  nextStartsAt: nextStartsAtIso,
                  targetLabel,
                })
              }
              onDropPatientToSlot={(pat, slot) =>
                openBookingAtSlot(slot, { forcedPatientId: pat.id })
              }
              onDropRequestToSlot={(req, slot) =>
                openBookingAtSlot(slot, {
                  forcedPatientId: req.patientId,
                  preferredServiceCode: req.serviceCode,
                })
              }
              onUpdateException={(exId, sIso, eIso) => void handleUpdateException(exId, sIso, eIso)}
              onRemoveException={(exId) => void handleRemoveAvailability(exId)}
              onInvalidDropFeedback={(msg) => setFeedbackError(msg)}
            />

            <DataTable
            caption="Consultas na janela operacional"
            title={`Consultas na janela (${filteredAppointments.length})`}
            subtitle="Clique em uma linha para abrir o painel lateral de detalhes do paciente."
            data={filteredAppointments}
            columns={appointmentColumns}
            getRowId={(row) => row.id}
            initialSorting={[{ id: "startsAt", desc: false }]}
            defaultPageSize={50}
            searchValue={appointmentSearch}
            onSearchChange={setAppointmentSearch}
            searchLabel="Buscar consulta por paciente ou serviço"
            searchPlaceholder="Filtrar por paciente, serviço ou data..."
            onRowClick={(appt) => {
              setInspectPatientId(null);
              setInspectApptId(appt.id);
            }}
            filterControls={
              <>
                <div className="field" style={{ minWidth: "175px" }}>
                  <label htmlFor="filtro-consulta-status" className="field-label">
                    Situação
                  </label>
                  <select
                    id="filtro-consulta-status"
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as StatusFilter)}
                    className="field-select"
                  >
                    <option value="ALL">Todas ({ws.appointments.length})</option>
                    <option value="CONFIRMED">Confirmadas ({counts.CONFIRMED})</option>
                    <option value="COMPLETED">Concluídas ({counts.COMPLETED})</option>
                    <option value="NO_SHOW">Não compareceu ({counts.NO_SHOW})</option>
                    <option value="CANCELLED">Canceladas ({counts.CANCELLED})</option>
                  </select>
                </div>
                <div className="field" style={{ minWidth: "155px" }}>
                  <label htmlFor="filtro-consulta-modalidade" className="field-label">
                    Modalidade
                  </label>
                  <select
                    id="filtro-consulta-modalidade"
                    value={filterModality}
                    onChange={(e) =>
                      setFilterModality(e.target.value as "ALL" | "IN_PERSON" | "ONLINE")
                    }
                    className="field-select"
                  >
                    <option value="ALL">Todas</option>
                    <option value="IN_PERSON">Presencial</option>
                    <option value="ONLINE">Telemedicina</option>
                  </select>
                </div>
              </>
            }
            activeFilterSummary={
              activePatientFilterObj ? (
                <span className="filter-chip-active">
                  Paciente: {activePatientFilterObj.name}
                  <button
                    type="button"
                    className="button-ghost"
                    style={{ border: 0, padding: "2px", cursor: "pointer", display: "inline-flex" }}
                    onClick={() => setFilterPatientId("")}
                    aria-label="Limpar filtro de paciente"
                  >
                    <X className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </button>
                </span>
              ) : undefined
            }
            renderMobileCard={(appt) => {
              const statusMeta = getStaffAppointmentStatusMeta(appt.status);
              const isConfirmed = appt.status === "CONFIRMED";
              const canOutcome = canRecordAppointmentOutcome(appt.status, appt.startsAt, nowMs);
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                  <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                    <span className={`status-badge ${statusMeta.badgeClass}`.trim()}>
                      <span className="status-badge-dot" aria-hidden="true" />
                      {statusMeta.label}
                    </span>
                    <span className="eyebrow">{modalityLabel(appt.modality)}</span>
                  </div>
                  <strong style={{ color: "var(--brand-deep)" }}>{appt.patientName}</strong>
                  <span className="muted">
                    {appt.serviceLabel} • {formatDateTimeSp(appt.startsAt, appt.timezone)}
                  </span>
                  <div className="action-cluster">
                    <button
                      type="button"
                      className="button button-ghost button-sm"
                      aria-label={`Detalhes da consulta de ${appt.patientName}`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setInspectPatientId(null);
                        setInspectApptId(appt.id);
                      }}
                    >
                      Detalhes
                    </button>
                    {isConfirmed && (
                      <>
                        {canOutcome && (
                          <>
                            <button type="button" className="button button-sm" disabled={Boolean(busyKey)} onClick={() => setPendingConfirm({ kind: "COMPLETED", appointment: appt })}>Concluída</button>
                            <button type="button" className="button button-secondary button-sm" disabled={Boolean(busyKey)} onClick={() => setPendingConfirm({ kind: "NO_SHOW", appointment: appt })}>Não compareceu</button>
                          </>
                        )}
                        <button type="button" className="button button-secondary button-sm" disabled={Boolean(busyKey)} onClick={() => setRescheduleTarget(appt)}>Reagendar</button>
                        <button type="button" className="button button-danger button-sm" disabled={Boolean(busyKey)} onClick={() => setPendingConfirm({ kind: "CANCEL", appointment: appt })}>Cancelar</button>
                      </>
                    )}
                  </div>
                </div>
              );
            }}
            emptyTitle="Nenhuma consulta encontrada"
            emptyDescription="Ajuste os filtros acima ou agende uma nova consulta."
            emptyAction={
              (filterStatus !== "ALL" ||
                filterModality !== "ALL" ||
                Boolean(filterPatientId) ||
                Boolean(appointmentSearch)) ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => {
                    setFilterStatus("ALL");
                    setFilterModality("ALL");
                    setFilterPatientId("");
                    setAppointmentSearch("");
                  }}
                >
                  Limpar filtros
                </button>
              ) : undefined
            }
          />
          </>
        )}

        {activeTab === "solicitacoes" && (
          <DataTable
            caption="Fila de solicitações enviadas pelo Portal do paciente"
            title={`Aguardando confirmação (${filteredRequests.length})`}
            subtitle="O horário só é reservado na agenda após aprovação pela equipe."
            data={filteredRequests}
            columns={requestColumns}
            getRowId={(row) => row.id}
            initialSorting={[{ id: "startsAt", desc: false }]}
            searchValue={requestSearch}
            onSearchChange={setRequestSearch}
            searchLabel="Buscar solicitação por paciente ou serviço"
            searchPlaceholder="Filtrar solicitações por paciente ou serviço..."
            onRowClick={(req) => {
              setInspectApptId(null);
              setInspectPatientId(req.patientId);
            }}
            renderMobileCard={(req) => (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                  <span className="status-badge status-warning">
                    <span className="status-badge-dot" aria-hidden="true" />
                    Aguardando confirmação
                  </span>
                  <span className="eyebrow">{modalityLabel(req.modality)}</span>
                </div>
                <strong style={{ color: "var(--brand-deep)" }}>{req.patientName}</strong>
                <span className="muted">
                  {req.serviceLabel} • {formatDateTimeSp(req.startsAt, req.timezone)}
                </span>
                <div className="action-cluster">
                  <button
                    type="button"
                    className="button button-ghost button-sm"
                    aria-label={`Ficha de ${req.patientName}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setInspectApptId(null);
                      setInspectPatientId(req.patientId);
                    }}
                  >
                    Ficha
                  </button>
                  <button
                    type="button"
                    className="button button-sm"
                    disabled={Boolean(busyKey)}
                    aria-busy={busyKey === `req-approve-${req.id}`}
                    onClick={() => void handleRequestDecision(req.id, req.version, "approve")}
                  >
                    Aprovar horário
                  </button>
                  <button
                    type="button"
                    className="button button-danger button-sm"
                    disabled={Boolean(busyKey)}
                    onClick={() => setPendingConfirm({ kind: "REJECT_REQ", request: req })}
                  >
                    Recusar
                  </button>
                </div>
              </div>
            )}
            emptyTitle="Nenhuma solicitação pendente no momento"
            emptyDescription="Novos pedidos enviados pelos pacientes no Portal aparecerão aqui."
          />
        )}

        {activeTab === "pacientes" && (
          <DataTable
            caption="Diretório de pacientes com acesso ao Portal"
            title={`Pacientes cadastrados (${filteredPatients.length})`}
            subtitle="Clique em um paciente para ver o histórico na janela ou agende diretamente."
            data={filteredPatients}
            columns={patientColumns}
            getRowId={(row) => row.id}
            initialSorting={[{ id: "name", desc: false }]}
            searchValue={patientSearch}
            onSearchChange={setPatientSearch}
            searchLabel="Buscar paciente por nome ou e-mail"
            searchPlaceholder="Buscar paciente por nome ou e-mail..."
            onRowClick={(pat) => {
              setInspectApptId(null);
              setInspectPatientId(pat.id);
            }}
            renderMobileCard={(pat) => (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                <strong style={{ color: "var(--brand-deep)" }}>{pat.name}</strong>
                <span className="muted" style={{ overflowWrap: "anywhere" }}>
                  {pat.email}
                </span>
                <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                  {pat.nextAppointmentAt
                    ? `Próxima: ${formatDateTimeSp(pat.nextAppointmentAt, ws.timezone)}`
                    : "Sem consulta futura agendada"}
                </span>
                <div className="action-cluster">
                  <button
                    type="button"
                    className="button button-ghost button-sm"
                    aria-label={`Ficha de ${pat.name}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setInspectApptId(null);
                      setInspectPatientId(pat.id);
                    }}
                  >
                    Ficha
                  </button>
                  <button
                    type="button"
                    className="button button-sm"
                    onClick={() => {
                      clearFeedback();
                      setNewApptPatientId(pat.id);
                      setNewApptServiceCode("");
                      setNewApptSlotIso("");
                      setClickedSlotLabel("");
                      setClickedSlotStartsAt("");
                      setNewApptOpen(true);
                    }}
                  >
                    + Agendar
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    onClick={() => {
                      setFilterPatientId(pat.id);
                      setFilterStatus("ALL");
                      switchTab("consultas");
                    }}
                  >
                    Ver consultas ({pat.totalInWindow})
                  </button>
                </div>
              </div>
            )}
            emptyTitle="Nenhum paciente cadastrado"
            emptyDescription="Cadastre o primeiro acesso mínimo de paciente para agendar consultas e liberar o Portal."
            emptyAction={
              <button
                type="button"
                className="button"
                onClick={() => {
                  clearFeedback();
                  setNewPatientOpen(true);
                }}
              >
                + Cadastrar paciente
              </button>
            }
          />
        )}

        {activeTab === "disponibilidade" && canManageAvailability && (
          <StaffAvailabilityTab
            rules={ws.rules}
            exceptions={ws.exceptions}
            timezone={ws.timezone}
            busyKey={busyKey}
            onAddRule={handleAddRule}
            onAddException={handleAddException}
            onUpdateException={handleUpdateException}
            onRemoveEntry={handleRemoveAvailability}
            onValidationError={(msg) => setFeedbackError(msg)}
          />
        )}
      </PanelTabs>

      <AppointmentInspectDrawer
        appointment={inspectedAppointment}
        patient={inspectedPatient}
        patientAppointments={patientAppointmentsForDrawer}
        nowMs={nowMs}
        busyKey={busyKey}
        canOpenClinicalRecord={canOpenClinicalRecord}
        onClose={() => {
          setInspectApptId(null);
          setInspectPatientId(null);
        }}
        onOpenNewAppointmentForPatient={(pid) => {
          clearFeedback();
          setNewApptPatientId(pid);
          setNewApptServiceCode("");
          setNewApptSlotIso("");
          setClickedSlotLabel("");
          setClickedSlotStartsAt("");
          setNewApptOpen(true);
        }}
        onRequestOutcome={(appt, status) => {
          setInspectApptId(null);
          setPendingConfirm({ kind: status, appointment: appt });
        }}
        onRequestReschedule={(appt) => {
          setInspectApptId(null);
          setRescheduleTarget(appt);
        }}
        onRequestQuickShift={handleQuickShiftAppointment}
        onRequestCancel={(appt) => {
          setInspectApptId(null);
          setPendingConfirm({ kind: "CANCEL", appointment: appt });
        }}
        onSelectAppointment={(appt) => {
          setInspectPatientId(null);
          setInspectApptId(appt.id);
        }}
      />

      <NewAppointmentDialog
        open={newApptOpen}
        onClose={() => {
          setNewApptOpen(false);
          setClickedSlotLabel(null);
          setClickedSlotStartsAt(null);
        }}
        patients={ws.patients}
        services={ws.services}
        slotsByService={ws.slotsByService}
        timezone={ws.timezone}
        initialPatientId={newApptPatientId}
        initialServiceCode={newApptServiceCode}
        initialSlotIso={newApptSlotIso}
        clickedSlotLabel={clickedSlotLabel}
        clickedSlotStartsAt={clickedSlotStartsAt}
        canQuickBlock={canManageAvailability}
        onQuickBlockSlot={(iso) => void handleQuickBlockSlot(iso)}
        busy={busyKey === "create-appt"}
        errorMsg={newApptError}
        onSubmit={handleCreateAppointment}
        onSwitchToNewPatient={() => {
          setNewApptOpen(false);
          setNewPatientOpen(true);
        }}
      />

      <RequestQuickInspectDialog
        request={quickInspectReq}
        busy={Boolean(busyKey)}
        onClose={() => setQuickInspectReq(null)}
        onApprove={(req) => void handleRequestDecision(req.id, req.version, "approve")}
        onReject={(req) => setPendingConfirm({ kind: "REJECT_REQ", request: req })}
        onOpenPatientProfile={(pid) => {
          setInspectApptId(null);
          setInspectPatientId(pid);
        }}
      />

      <SlotRangeActionDialog
        range={selectedGridRange}
        canManageAvailability={canManageAvailability}
        busy={Boolean(busyKey)}
        onClose={() => setSelectedGridRange(null)}
        onBookAppointment={(r) =>
          openBookingAtSlot({
            dateKey: r.dateKey,
            startsAtIso: r.startsAtIso,
            timeLabel: r.startLabel,
          })
        }
        onCreateBlock={(r) =>
          void handleAddException({
            kind: "BLOCK",
            startsAt: r.startsAtIso,
            endsAt: r.endsAtIso,
          })
        }
        onCreateExtraOpening={(r) =>
          void handleAddException({
            kind: "EXTRA_OPENING",
            startsAt: r.startsAtIso,
            endsAt: r.endsAtIso,
          })
        }
      />

      <NewPatientDialog
        open={newPatientOpen}
        onClose={() => setNewPatientOpen(false)}
        busy={Boolean(busyKey)}
        onSuccess={(created) => {
          setNewPatientOpen(false);
          setNewApptPatientId(created.id);
          setFeedbackSuccess(
            `Paciente ${created.name} cadastrado com acesso ao Portal do paciente.`
          );
          router.refresh();
        }}
      />

      <RescheduleAppointmentDialog
        appointment={rescheduleTarget}
        slots={rescheduleTarget ? ws.slotsByService[rescheduleTarget.serviceCode] ?? [] : []}
        timezone={ws.timezone}
        busy={Boolean(rescheduleTarget && busyKey === `resched-${rescheduleTarget.id}`)}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={handleReschedule}
      />

      <ConfirmStaffActionDialog
        pending={pendingConfirm}
        busy={Boolean(busyKey)}
        onClose={() => setPendingConfirm(null)}
        onConfirm={handleExecutePendingConfirm}
      />
    </>
  );
}
