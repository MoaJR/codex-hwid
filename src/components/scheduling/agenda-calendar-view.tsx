"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Plus,
  Sparkles,
  UserPlus,
  UserX,
  Video,
  XCircle,
} from "lucide-react";
import {
  localDateTimeToUtc,
  utcToLocalParts,
  type ComputedSlotOption,
} from "@/modules/scheduling/availability.mjs";
import {
  computeDayBackgroundBands,
  computeDayOccupancy,
  computeDraggedRange,
  computeNowIndicator,
  computeResizedExceptionRange,
  computeSteppedExceptionBounds,
  computeVisibleHourBounds,
  findNextAvailableSlot,
  getMonthGridCells,
  getVisibleDateRange,
  getWeekDateKeys,
  layoutTimedEventsForDay,
  parseDateKey,
  shiftAnchorDateKey,
  snapPointerToSlot,
  summarizeMonthDay,
  validateDropSlot,
  type CalendarViewMode,
  type DraggedRangeResult,
} from "@/modules/scheduling/calendar-layout.mjs";
import type {
  ServiceCatalogDto,
  StaffAppointmentDto,
  StaffExceptionDto,
  StaffPatientOptionDto,
  StaffPendingRequestDto,
  StaffRuleDto,
} from "@/modules/scheduling/scheduling-store";

export type ActiveDragPayload =
  | { kind: "APPOINTMENT"; appointment: StaffAppointmentDto }
  | { kind: "PATIENT"; patient: StaffPatientOptionDto }
  | { kind: "REQUEST"; request: StaffPendingRequestDto }
  | {
      kind: "EXCEPTION";
      exception: StaffExceptionDto;
      durationMinutes: number;
    };

export type UnifiedTimedItem =
  | {
      kind: "APPOINTMENT";
      id: string;
      startsAt: string;
      endsAt: string;
      blockedUntil: string;
      status: StaffAppointmentDto["status"];
      appointment: StaffAppointmentDto;
    }
  | {
      kind: "REQUEST";
      id: string;
      startsAt: string;
      endsAt: string;
      status: "PENDING";
      request: StaffPendingRequestDto;
    };

export interface EmptySlotSelection {
  dateKey: string;
  startsAtIso: string;
  timeLabel: string;
}

export interface AgendaCalendarViewProps {
  appointments: StaffAppointmentDto[];
  pendingRequests: StaffPendingRequestDto[];
  patients?: StaffPatientOptionDto[];
  services?: ServiceCatalogDto[];
  slotsByService?: Record<string, ComputedSlotOption[]>;
  rules: StaffRuleDto[];
  exceptions: StaffExceptionDto[];
  timezone: string;
  nowMs: number;
  loadingWindow?: boolean;
  canManageAvailability?: boolean;
  busy?: boolean;
  onVisibleRangeChange?: (startDateKey: string, endDateKey: string) => void;
  onInspectAppointment: (appt: StaffAppointmentDto) => void;
  onInspectRequest: (req: StaffPendingRequestDto) => void;
  onSelectEmptySlot: (slot: EmptySlotSelection) => void;
  onSelectDraggedRange?: (range: DraggedRangeResult & { dateFormatted: string }) => void;
  onDropReschedule: (
    appt: StaffAppointmentDto,
    nextStartsAtIso: string,
    targetLabel: string
  ) => void;
  onDropPatientToSlot?: (patient: StaffPatientOptionDto, slot: EmptySlotSelection) => void;
  onDropRequestToSlot?: (request: StaffPendingRequestDto, slot: EmptySlotSelection) => void;
  onUpdateException?: (exceptionId: string, startsAtIso: string, endsAtIso: string) => void;
  onRemoveException?: (exceptionId: string) => void;
  onInvalidDropFeedback?: (message: string) => void;
}

const SHORT_WEEKDAYS_MON_FIRST = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const HOUR_ROW_PX = 56;

function formatCalendarTitle(
  anchorDateKey: string,
  viewMode: CalendarViewMode,
  timezone: string
): string {
  const anchorUtc = localDateTimeToUtc(anchorDateKey, 720, timezone);
  if (viewMode === "day") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: timezone,
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(anchorUtc);
  }
  if (viewMode === "month") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: timezone,
      month: "long",
      year: "numeric",
    }).format(anchorUtc);
  }
  const week = getWeekDateKeys(anchorDateKey, 1);
  const startKey = week[0] ?? anchorDateKey;
  const endKey = week[6] ?? anchorDateKey;
  const startParsed = parseDateKey(startKey);
  const endParsed = parseDateKey(endKey);
  const startUtc = localDateTimeToUtc(startKey, 720, timezone);
  const endUtc = localDateTimeToUtc(endKey, 720, timezone);

  if (startParsed.month === endParsed.month && startParsed.year === endParsed.year) {
    const monthYear = new Intl.DateTimeFormat("pt-BR", {
      timeZone: timezone,
      month: "short",
      year: "numeric",
    }).format(endUtc);
    return `${String(startParsed.day).padStart(2, "0")} a ${String(endParsed.day).padStart(2, "0")} de ${monthYear}`;
  }

  const startFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    day: "2-digit",
    month: "short",
  }).format(startUtc);
  const endFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(endUtc);
  return `${startFmt} – ${endFmt}`;
}

function formatDayShortMeta(dateKey: string, timezone: string) {
  const utc = localDateTimeToUtc(dateKey, 720, timezone);
  const dow = new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    weekday: "short",
  })
    .format(utc)
    .replace(".", "");
  const fullLabel = new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(utc);
  const { day } = parseDateKey(dateKey);
  return { dow, dayNum: day, fullLabel };
}

function CalendarBackgroundBand({
  band,
  dateKey,
  rawException,
  canManageAvailability,
  busy,
  snapStep,
  timezone,
  gridStartMinute,
  gridEndMinute,
  resizingPreview,
  onStartDragException,
  onEndDragException,
  onStartResize,
  onMoveResize,
  onEndResize,
  onCancelResize,
  onRemoveException,
  onUpdateException,
}: {
  band: {
    id: string;
    kind: "OPENING" | "EXTRA_OPENING" | "BLOCK";
    startMinute: number;
    endMinute: number;
    startLabel: string;
    endLabel: string;
    topPct: number;
    heightPct: number;
  };
  dateKey: string;
  rawException: StaffExceptionDto | null;
  canManageAvailability: boolean;
  busy: boolean;
  snapStep: number;
  timezone: string;
  gridStartMinute: number;
  gridEndMinute: number;
  resizingPreview: DraggedRangeResult | null;
  onStartDragException: (payload: ActiveDragPayload) => void;
  onEndDragException: () => void;
  onStartResize: (pointerId: number, exceptionId: string, startMin: number, preview: DraggedRangeResult) => void;
  onMoveResize: (pointerId: number, preview: DraggedRangeResult) => void;
  onEndResize: (pointerId: number) => void;
  onCancelResize: () => void;
  onRemoveException?: (id: string) => void;
  onUpdateException?: (exceptionId: string, startsAt: string, endsAt: string) => void;
}) {
  const isEx = band.kind === "BLOCK" || band.kind === "EXTRA_OPENING";
  const resizingActiveRef = useRef(false);
  const topVal = resizingPreview ? resizingPreview.topPct : band.topPct;
  const heightVal = resizingPreview ? resizingPreview.heightPct : band.heightPct;
  const startLbl = resizingPreview ? resizingPreview.startLabel : band.startLabel;
  const endLbl = resizingPreview ? resizingPreview.endLabel : band.endLabel;
  const canEdit = Boolean(canManageAvailability && rawException && !busy);
  const currentDurationMin = rawException
    ? Math.max(
        snapStep,
        Math.round((Date.parse(rawException.endsAt) - Date.parse(rawException.startsAt)) / 60_000)
      )
    : Math.max(snapStep, band.endMinute - band.startMinute);

  const cls =
    band.kind === "BLOCK"
      ? `agenda-band agenda-band-block ${canEdit ? "agenda-band-draggable" : ""}`.trim()
      : band.kind === "EXTRA_OPENING"
        ? `agenda-band ${canManageAvailability ? "agenda-band-extra-interactive" : "agenda-band-extra"} ${canEdit ? "agenda-band-draggable" : ""}`.trim()
        : "agenda-band agenda-band-opening";

  return (
    <div
      data-band-interactive={isEx ? "true" : undefined}
      draggable={canEdit}
      onDragStart={(ev) => {
        if (!canEdit || !rawException) return;
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", `ex:${rawException.id}`);
        onStartDragException({
          kind: "EXCEPTION",
          exception: rawException,
          durationMinutes: Math.max(snapStep, band.endMinute - band.startMinute),
        });
      }}
      onDragEnd={onEndDragException}
      className={cls}
      style={{ top: `${topVal}%`, height: `${heightVal}%` }}
    >
      {isEx && (band.kind === "BLOCK" || canManageAvailability) && (
        <>
          <span
            className={
              band.kind === "BLOCK" ? "agenda-band-block-label" : "agenda-band-extra-label"
            }
          >
            {band.kind === "BLOCK" ? "Bloqueado" : "Turno extra"} ({startLbl}–{endLbl})
          </span>
          {canManageAvailability && onRemoveException && (
            <button
              type="button"
              className="agenda-band-block-remove"
              aria-label={
                band.kind === "BLOCK"
                  ? "Liberar bloqueio de horário"
                  : "Remover turno extra de horário"
              }
              disabled={busy}
              onClick={(ev) => {
                ev.stopPropagation();
                onRemoveException(band.id);
              }}
            >
              {band.kind === "BLOCK" ? "Liberar" : "Remover"}
            </button>
          )}
          {canEdit && (
            <div
              role="slider"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label={
                band.kind === "BLOCK"
                  ? `Ajustar duração do bloqueio (${startLbl} às ${endLbl})`
                  : `Ajustar duração do turno extra (${startLbl} às ${endLbl})`
              }
              aria-valuemin={snapStep}
              aria-valuemax={24 * 60}
              aria-valuenow={currentDurationMin}
              aria-valuetext={`${startLbl} às ${endLbl} (${currentDurationMin} minutos)`}
              className="agenda-band-resize-handle"
              title="Arraste a borda inferior ou use as setas para ajustar a duração"
              onKeyDown={(ev) => {
                if (!rawException || !onUpdateException || busy) return;
                let delta = 0;
                if (ev.key === "ArrowDown" || ev.key === "ArrowRight") {
                  delta = snapStep;
                } else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") {
                  delta = -snapStep;
                } else {
                  return;
                }
                ev.preventDefault();
                ev.stopPropagation();
                const stepped = computeSteppedExceptionBounds({
                  startsAtIso: rawException.startsAt,
                  endsAtIso: rawException.endsAt,
                  deltaEndMinutes: delta,
                  minDurationMinutes: snapStep,
                  maxDurationMinutes: 24 * 60,
                });
                if (stepped.changed) {
                  onUpdateException(rawException.id, stepped.startsAtIso, stepped.endsAtIso);
                }
              }}
              onPointerDown={(ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                const lane = ev.currentTarget.closest(".agenda-day-lane") as HTMLElement | null;
                if (!lane) return;
                const rect = lane.getBoundingClientRect();
                if (rect.height <= 0) return;
                resizingActiveRef.current = true;
                try {
                  ev.currentTarget.setPointerCapture(ev.pointerId);
                } catch {
                  // Ignore
                }
                const preview = computeResizedExceptionRange({
                  dateKey,
                  startMinuteFixed: band.startMinute,
                  currentRatio: (ev.clientY - rect.top) / rect.height,
                  gridStartMinute,
                  gridEndMinute,
                  stepMinutes: snapStep,
                  timezone,
                });
                onStartResize(ev.pointerId, band.id, band.startMinute, preview);
              }}
              onPointerMove={(ev) => {
                if (!resizingActiveRef.current) return;
                ev.stopPropagation();
                const lane = ev.currentTarget.closest(".agenda-day-lane") as HTMLElement | null;
                if (!lane) return;
                const rect = lane.getBoundingClientRect();
                if (rect.height <= 0) return;
                const preview = computeResizedExceptionRange({
                  dateKey,
                  startMinuteFixed: band.startMinute,
                  currentRatio: (ev.clientY - rect.top) / rect.height,
                  gridStartMinute,
                  gridEndMinute,
                  stepMinutes: snapStep,
                  timezone,
                });
                onMoveResize(ev.pointerId, preview);
              }}
              onPointerUp={(ev) => {
                if (!resizingActiveRef.current) return;
                resizingActiveRef.current = false;
                ev.stopPropagation();
                try {
                  ev.currentTarget.releasePointerCapture(ev.pointerId);
                } catch {
                  // Ignore
                }
                onEndResize(ev.pointerId);
              }}
              onPointerCancel={() => {
                resizingActiveRef.current = false;
                onCancelResize();
              }}
            >
              <span className="agenda-band-resize-grip" aria-hidden="true" />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CalendarTimedEventBlock({
  pos,
  busy,
  onDragStartPayload,
  onDragEnd,
  onInspectAppointment,
  onInspectRequest,
}: {
  pos: {
    item: UnifiedTimedItem;
    startLabel: string;
    endLabel: string;
    topPct: number;
    heightPct: number;
    bufferHeightPct: number;
    leftPct: number;
    widthPct: number;
  };
  busy: boolean;
  onDragStartPayload: (payload: ActiveDragPayload) => void;
  onDragEnd: () => void;
  onInspectAppointment: (appt: StaffAppointmentDto) => void;
  onInspectRequest: (req: StaffPendingRequestDto) => void;
}) {
  const entry = pos.item;
  const isReq = entry.kind === "REQUEST";
  const isConfirmed = entry.kind === "APPOINTMENT" && entry.status === "CONFIRMED";
  const canDragCard = (isConfirmed || isReq) && !busy;
  const modCls = isReq
    ? "agenda-event-request"
    : entry.status === "COMPLETED"
      ? "agenda-event-completed"
      : entry.status === "NO_SHOW"
        ? "agenda-event-noshow"
        : entry.status === "CANCELLED"
          ? "agenda-event-cancelled"
          : "";
  const modality =
    entry.kind === "APPOINTMENT" ? entry.appointment.modality : entry.request.modality;
  const pName =
    entry.kind === "APPOINTMENT" ? entry.appointment.patientName : entry.request.patientName;
  const sLabel =
    entry.kind === "APPOINTMENT" ? entry.appointment.serviceLabel : entry.request.serviceLabel;

  return (
    <>
      <div
        className="agenda-event-wrap"
        style={{
          top: `${pos.topPct}%`,
          height: `${pos.heightPct}%`,
          left: `${pos.leftPct}%`,
          width: `${pos.widthPct}%`,
        }}
      >
        <button
          type="button"
          data-event-card="true"
          draggable={canDragCard}
          onDragStart={(ev) => {
            if (!canDragCard) return;
            ev.dataTransfer.effectAllowed = "move";
            if (entry.kind === "APPOINTMENT") {
              ev.dataTransfer.setData("text/plain", `appt:${entry.appointment.id}`);
              onDragStartPayload({ kind: "APPOINTMENT", appointment: entry.appointment });
            } else {
              ev.dataTransfer.setData("text/plain", `req:${entry.request.id}`);
              onDragStartPayload({ kind: "REQUEST", request: entry.request });
            }
          }}
          onDragEnd={onDragEnd}
          className={`agenda-event-card ${modCls} ${canDragCard ? "agenda-event-draggable" : ""}`.trim()}
          onClick={(ev) => {
            ev.stopPropagation();
            if (entry.kind === "APPOINTMENT") {
              onInspectAppointment(entry.appointment);
            } else {
              onInspectRequest(entry.request);
            }
          }}
        >
          <span className="agenda-event-top">
            <span>
              {pos.startLabel}–{pos.endLabel}
            </span>
            <span className="agenda-nav-group">
              {modality === "ONLINE" ? (
                <Video className="site-icon-sm" aria-hidden="true" focusable="false" />
              ) : (
                <Building2 className="site-icon-sm" aria-hidden="true" focusable="false" />
              )}
              {isReq && (
                <CalendarClock className="site-icon-sm" aria-hidden="true" focusable="false" />
              )}
              {entry.status === "COMPLETED" && (
                <CheckCircle2 className="site-icon-sm" aria-hidden="true" focusable="false" />
              )}
              {entry.status === "NO_SHOW" && (
                <UserX className="site-icon-sm" aria-hidden="true" focusable="false" />
              )}
              {entry.status === "CANCELLED" && (
                <XCircle className="site-icon-sm" aria-hidden="true" focusable="false" />
              )}
            </span>
          </span>
          <span className="agenda-event-title">
            {isReq ? `Solicitação: ${pName}` : pName}
          </span>
          <span className="agenda-event-sub">{sLabel}</span>
        </button>
      </div>

      {pos.bufferHeightPct > 0 && (
        <div
          className="agenda-event-buffer"
          style={{
            top: `${pos.topPct + pos.heightPct}%`,
            height: `${pos.bufferHeightPct}%`,
            left: `${pos.leftPct}%`,
            width: `${pos.widthPct}%`,
          }}
          aria-hidden="true"
        >
          <div className="agenda-event-buffer-inner" />
        </div>
      )}
    </>
  );
}

export function AgendaCalendarView({
  appointments,
  pendingRequests,
  patients = [],
  services = [],
  slotsByService = {},
  rules,
  exceptions,
  timezone,
  nowMs,
  loadingWindow = false,
  canManageAvailability = false,
  busy = false,
  onVisibleRangeChange,
  onInspectAppointment,
  onInspectRequest,
  onSelectEmptySlot,
  onSelectDraggedRange,
  onDropReschedule,
  onDropPatientToSlot,
  onDropRequestToSlot,
  onUpdateException,
  onRemoveException,
  onInvalidDropFeedback,
}: AgendaCalendarViewProps) {
  const todayDateKey = useMemo(
    () => utcToLocalParts(new Date(nowMs), timezone).dateKey,
    [nowMs, timezone]
  );

  const [viewMode, setViewMode] = useState<CalendarViewMode>("week");
  const [anchorDateKey, setAnchorDateKey] = useState<string>(() => todayDateKey);
  const [workdaysOnly, setWorkdaysOnly] = useState(false);
  const [snapStep, setSnapStep] = useState<15 | 30 | 60>(30);
  const [showCancelled, setShowCancelled] = useState(true);
  const [showBlocks, setShowBlocks] = useState(true);
  const [patientDockOpen, setPatientDockOpen] = useState(false);
  const [dockSearch, setDockSearch] = useState("");
  const [highlightedSlot, setHighlightedSlot] = useState<{
    dateKey: string;
    topPct: number;
    heightPct: number;
    label: string;
  } | null>(null);

  const userChoseViewRef = useRef(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef(false);

  useEffect(() => {
    if (!userChoseViewRef.current && typeof window !== "undefined" && window.innerWidth < 760) {
      setViewMode("day");
    }
  }, []);

  useEffect(() => {
    if (!onVisibleRangeChange) return;
    const range = getVisibleDateRange(anchorDateKey, viewMode);
    onVisibleRangeChange(range.startDateKey, range.endDateKey);
  }, [anchorDateKey, viewMode, onVisibleRangeChange]);

  const [activeDrag, setActiveDrag] = useState<ActiveDragPayload | null>(null);
  const [dragPreview, setDragPreview] = useState<{
    dateKey: string;
    topPct: number;
    heightPct: number;
    timeLabel: string;
    endTimeLabel: string;
    startsAtIso: string;
    endsAtIso: string;
    valid: boolean;
    reasonLabel: string;
  } | null>(null);

  const [pointerSelection, setPointerSelection] = useState<{
    pointerId: number;
    pointerType: string;
    dateKey: string;
    startClientX: number;
    startClientY: number;
    startRatio: number;
    currentRatio: number;
    dragged: boolean;
    movedTooFarForTap: boolean;
  } | null>(null);

  const [resizingEx, setResizingEx] = useState<{
    pointerId: number;
    exceptionId: string;
    dateKey: string;
    startMinuteFixed: number;
    originalStartsAt: string;
    originalEndsAt: string;
    preview: DraggedRangeResult;
  } | null>(null);

  const visibleAppointments = useMemo(
    () => (showCancelled ? appointments : appointments.filter((a) => a.status !== "CANCELLED")),
    [appointments, showCancelled]
  );

  const visibleExceptions = useMemo(
    () => (showBlocks ? exceptions : exceptions.filter((ex) => ex.kind !== "BLOCK")),
    [exceptions, showBlocks]
  );

  const hourBounds = useMemo(
    () =>
      computeVisibleHourBounds({
        rules,
        exceptions: visibleExceptions,
        appointments: visibleAppointments,
        pendingRequests,
        timezone,
      }),
    [rules, visibleExceptions, visibleAppointments, pendingRequests, timezone]
  );

  const nowIndicator = useMemo(
    () =>
      computeNowIndicator({
        nowMs,
        timezone,
        gridStartMinute: hourBounds.gridStartMinute,
        gridEndMinute: hourBounds.gridEndMinute,
      }),
    [nowMs, timezone, hourBounds.gridStartMinute, hourBounds.gridEndMinute]
  );

  useEffect(() => {
    if (didInitialScrollRef.current || !viewportRef.current || viewMode === "month") return;
    const firstRuleMin = rules.length > 0 ? Math.min(...rules.map((r) => r.startMinute)) : 8 * 60;
    const targetMin = Math.max(hourBounds.gridStartMinute, firstRuleMin - 30);
    const offsetHours = (targetMin - hourBounds.gridStartMinute) / 60;
    viewportRef.current.scrollTop = Math.max(0, Math.round(offsetHours * HOUR_ROW_PX));
    didInitialScrollRef.current = true;
  }, [hourBounds.gridStartMinute, rules, viewMode]);

  const weekDateKeys = useMemo(() => getWeekDateKeys(anchorDateKey, 1), [anchorDateKey]);
  const visibleDayColumns = useMemo(() => {
    if (viewMode === "day") return [anchorDateKey];
    return workdaysOnly ? weekDateKeys.slice(0, 5) : weekDateKeys;
  }, [viewMode, anchorDateKey, weekDateKeys, workdaysOnly]);

  const monthCells = useMemo(
    () => (viewMode === "month" ? getMonthGridCells(anchorDateKey, 1) : []),
    [viewMode, anchorDateKey]
  );

  const unifiedTimedItems = useMemo<UnifiedTimedItem[]>(() => {
    const list: UnifiedTimedItem[] = [];
    for (const appt of visibleAppointments) {
      list.push({
        kind: "APPOINTMENT",
        id: `appt-${appt.id}`,
        startsAt: appt.startsAt,
        endsAt: appt.endsAt,
        blockedUntil: appt.blockedUntil,
        status: appt.status,
        appointment: appt,
      });
    }
    for (const req of pendingRequests) {
      list.push({
        kind: "REQUEST",
        id: `req-${req.id}`,
        startsAt: req.startsAt,
        endsAt: req.endsAt,
        status: "PENDING",
        request: req,
      });
    }
    return list;
  }, [visibleAppointments, pendingRequests]);

  const datesWithActivity = useMemo(() => {
    const active = new Set<string>();
    for (const a of visibleAppointments) {
      if (a.status !== "CANCELLED") {
        active.add(utcToLocalParts(new Date(a.startsAt), timezone).dateKey);
      }
    }
    for (const r of pendingRequests) {
      active.add(utcToLocalParts(new Date(r.startsAt), timezone).dateKey);
    }
    return active;
  }, [visibleAppointments, pendingRequests, timezone]);

  const dockPatients = useMemo(() => {
    const q = dockSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return patients.slice(0, 24);
    return patients
      .filter((p) =>
        `${p.name} ${p.email}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes(q)
      )
      .slice(0, 24);
  }, [patients, dockSearch]);

  const nextFreeSlot = useMemo(() => findNextAvailableSlot(slotsByService), [slotsByService]);

  function handleJumpToNextSlot() {
    if (!nextFreeSlot) return;
    const { slot } = nextFreeSlot;
    setAnchorDateKey(slot.dateKey);
    if (viewMode === "month") {
      handleChangeView(typeof window !== "undefined" && window.innerWidth < 760 ? "day" : "week");
    }
    const parts = utcToLocalParts(new Date(slot.startsAt), timezone);
    const endParts = utcToLocalParts(new Date(slot.endsAt), timezone);
    const span = Math.max(60, hourBounds.totalMinutes);
    const topPct = Math.max(
      0,
      ((parts.minutesFromMidnight - hourBounds.gridStartMinute) / span) * 100
    );
    const heightPct = Math.max(
      4,
      ((endParts.minutesFromMidnight - parts.minutesFromMidnight) / span) * 100
    );
    setHighlightedSlot({
      dateKey: slot.dateKey,
      topPct,
      heightPct,
      label: `Próxima vaga livre: ${slot.timeLabel}`,
    });
    if (viewportRef.current) {
      const targetHours = Math.max(0, (parts.minutesFromMidnight - hourBounds.gridStartMinute) / 60 - 0.5);
      viewportRef.current.scrollTo({ top: Math.round(targetHours * HOUR_ROW_PX), behavior: "smooth" });
    }
    window.setTimeout(() => {
      setHighlightedSlot(null);
    }, 4500);
  }

  function handleChangeView(next: CalendarViewMode) {
    userChoseViewRef.current = true;
    setViewMode(next);
  }

  function handleStep(direction: -1 | 1) {
    setAnchorDateKey((prev) => shiftAnchorDateKey(prev, viewMode, direction));
  }

  function handleQuickBookDay(dateKey: string) {
    const dow = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
    const matchingRule = rules.find((r) => r.active && r.dayOfWeek === dow);
    const defaultMin = matchingRule ? matchingRule.startMinute : 9 * 60;
    const utc = localDateTimeToUtc(dateKey, defaultMin, timezone);
    const hh = String(Math.floor(defaultMin / 60)).padStart(2, "0");
    const mm = String(defaultMin % 60).padStart(2, "0");
    onSelectEmptySlot({
      dateKey,
      startsAtIso: utc.toISOString(),
      timeLabel: `${hh}:${mm}`,
    });
  }

  function evaluateLaneDragOver(dk: string, ratio: number): boolean {
    if (!activeDrag) return false;
    const defaultSvc = services[0];
    const dur =
      activeDrag.kind === "APPOINTMENT"
        ? activeDrag.appointment.durationMinutes
        : activeDrag.kind === "REQUEST"
          ? activeDrag.request.durationMinutes
          : activeDrag.kind === "EXCEPTION"
            ? activeDrag.durationMinutes
            : defaultSvc?.durationMinutes ?? 50;

    const snapped = snapPointerToSlot({
      dateKey: dk,
      offsetRatio: ratio,
      gridStartMinute: hourBounds.gridStartMinute,
      gridEndMinute: hourBounds.gridEndMinute,
      stepMinutes: snapStep,
      durationMinutes: dur,
      timezone,
    });
    const endMin = Math.min(1440, snapped.minuteFromMidnight + dur);
    const endIso = localDateTimeToUtc(dk, endMin, timezone).toISOString();
    const endLabel = `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;

    let valid = true;
    let reasonLabel = "Horário livre";
    if (activeDrag.kind === "EXCEPTION") {
      reasonLabel =
        activeDrag.exception.kind === "BLOCK"
          ? `Mover bloqueio (${snapped.timeLabel}–${endLabel})`
          : `Mover turno extra (${snapped.timeLabel}–${endLabel})`;
    } else {
      const bufBefore =
        activeDrag.kind === "APPOINTMENT"
          ? Math.max(
              0,
              Math.round(
                (Date.parse(activeDrag.appointment.startsAt) -
                  Date.parse(activeDrag.appointment.blockedFrom)) /
                  60_000
              )
            )
          : defaultSvc?.bufferBeforeMinutes ?? 0;
      const bufAfter =
        activeDrag.kind === "APPOINTMENT"
          ? Math.max(
              0,
              Math.round(
                (Date.parse(activeDrag.appointment.blockedUntil) -
                  Date.parse(activeDrag.appointment.endsAt)) /
                  60_000
              )
            )
          : defaultSvc?.bufferAfterMinutes ?? 10;

      const check = validateDropSlot({
        startsAtIso: snapped.startsAtIso,
        nowMs,
        timezone,
        durationMinutes: dur,
        bufferBeforeMinutes: bufBefore,
        bufferAfterMinutes: bufAfter,
        rules,
        exceptions,
        appointments,
        excludeAppointmentId:
          activeDrag.kind === "APPOINTMENT" ? activeDrag.appointment.id : null,
      });
      valid = check.valid;
      reasonLabel = check.label;
    }

    const span = Math.max(60, hourBounds.totalMinutes);
    const topPct = ((snapped.minuteFromMidnight - hourBounds.gridStartMinute) / span) * 100;
    const heightPct = (dur / span) * 100;
    setDragPreview({
      dateKey: dk,
      topPct,
      heightPct,
      timeLabel: snapped.timeLabel,
      endTimeLabel: endLabel,
      startsAtIso: snapped.startsAtIso,
      endsAtIso: endIso,
      valid,
      reasonLabel,
    });
    return valid;
  }

  function executeLaneDrop(dk: string) {
    if (!activeDrag || !dragPreview) return;
    const payload = activeDrag;
    const preview = dragPreview;
    setActiveDrag(null);
    setDragPreview(null);

    if (!preview.valid) {
      onInvalidDropFeedback?.(
        `Não foi possível soltar às ${preview.timeLabel}: ${preview.reasonLabel.toLowerCase()}.`
      );
      return;
    }

    const meta = formatDayShortMeta(dk, timezone);
    const label = `${meta.fullLabel} às ${preview.timeLabel}`;

    if (payload.kind === "APPOINTMENT") {
      if (preview.startsAtIso !== payload.appointment.startsAt) {
        onDropReschedule(payload.appointment, preview.startsAtIso, label);
      }
    } else if (payload.kind === "PATIENT" && onDropPatientToSlot) {
      onDropPatientToSlot(payload.patient, {
        dateKey: dk,
        startsAtIso: preview.startsAtIso,
        timeLabel: preview.timeLabel,
      });
    } else if (payload.kind === "REQUEST" && onDropRequestToSlot) {
      onDropRequestToSlot(payload.request, {
        dateKey: dk,
        startsAtIso: preview.startsAtIso,
        timeLabel: preview.timeLabel,
      });
    } else if (payload.kind === "EXCEPTION" && onUpdateException) {
      const sameStart =
        Date.parse(preview.startsAtIso) === Date.parse(payload.exception.startsAt);
      const sameEnd =
        Date.parse(preview.endsAtIso) === Date.parse(payload.exception.endsAt);
      const unchanged = sameStart && sameEnd;
      if (!unchanged) {
        onUpdateException(payload.exception.id, preview.startsAtIso, preview.endsAtIso);
      }
    }
  }

  function finishLanePointerSelection(dk: string, endRatio: number) {
    if (!pointerSelection) return;
    const sel = pointerSelection;
    setPointerSelection(null);
    if (sel.pointerType === "touch" && sel.movedTooFarForTap) {
      return;
    }
    if (sel.dragged && onSelectDraggedRange) {
      const computed = computeDraggedRange({
        dateKey: dk,
        startRatio: sel.startRatio,
        currentRatio: endRatio,
        gridStartMinute: hourBounds.gridStartMinute,
        gridEndMinute: hourBounds.gridEndMinute,
        stepMinutes: snapStep,
        minDurationMinutes: snapStep,
        timezone,
      });
      const meta = formatDayShortMeta(dk, timezone);
      onSelectDraggedRange({ ...computed, dateFormatted: meta.fullLabel });
      return;
    }
    const snapped = snapPointerToSlot({
      dateKey: dk,
      offsetRatio: endRatio,
      gridStartMinute: hourBounds.gridStartMinute,
      gridEndMinute: hourBounds.gridEndMinute,
      stepMinutes: snapStep,
      durationMinutes: snapStep,
      timezone,
    });
    onSelectEmptySlot({
      dateKey: dk,
      startsAtIso: snapped.startsAtIso,
      timeLabel: snapped.timeLabel,
    });
  }

  const totalGridHeightPx = hourBounds.hours.length * HOUR_ROW_PX;
  const headerTitle = formatCalendarTitle(anchorDateKey, viewMode, timezone);
  const gridTemplateColumns = `58px repeat(${visibleDayColumns.length}, minmax(0, 1fr))`;

  return (
    <section className="agenda-calendar-card" aria-label="Grade gráfica da agenda clínica">
      <header className="agenda-calendar-header">
        <div className="agenda-calendar-toprow">
          <div className="agenda-calendar-title-group">
            <div className="agenda-nav-group" role="group" aria-label="Navegação temporal">
              <button
                type="button"
                className="button-icon"
                onClick={() => handleStep(-1)}
                aria-label="Período anterior"
              >
                <ChevronLeft className="site-icon-sm" aria-hidden="true" focusable="false" />
              </button>
              <button
                type="button"
                className="button button-secondary button-sm"
                onClick={() => setAnchorDateKey(todayDateKey)}
              >
                Hoje
              </button>
              <button
                type="button"
                className="button-icon"
                onClick={() => handleStep(1)}
                aria-label="Próximo período"
              >
                <ChevronRight className="site-icon-sm" aria-hidden="true" focusable="false" />
              </button>
            </div>

            <h2 className="agenda-calendar-title">{headerTitle}</h2>

            {loadingWindow && (
              <span className="agenda-view-readout" role="status">
                Atualizando período...
              </span>
            )}
          </div>

          <div
            className="agenda-view-switcher"
            role="group"
            aria-label="Modo de visualização do calendário"
          >
            <button
              type="button"
              className="agenda-view-btn"
              aria-pressed={viewMode === "week"}
              onClick={() => handleChangeView("week")}
            >
              Semana
            </button>
            <button
              type="button"
              className="agenda-view-btn"
              aria-pressed={viewMode === "day"}
              onClick={() => handleChangeView("day")}
            >
              Dia
            </button>
            <button
              type="button"
              className="agenda-view-btn"
              aria-pressed={viewMode === "month"}
              onClick={() => handleChangeView("month")}
            >
              Mês
            </button>
          </div>
        </div>

        <div className="agenda-legend-row">
          <div className="agenda-legend" aria-label="Legenda visual da agenda">
            <span className="agenda-legend-item">
              <span className="agenda-legend-swatch agenda-swatch-opening" aria-hidden="true" />
              Expediente aberto
            </span>
            <span className="agenda-legend-item">
              <span className="agenda-legend-swatch agenda-swatch-confirmed" aria-hidden="true" />
              Confirmada (+ preparo)
            </span>
            <span className="agenda-legend-item">
              <span className="agenda-legend-swatch agenda-swatch-pending" aria-hidden="true" />
              Solicitação do portal
            </span>
            <span className="agenda-legend-item">
              <span className="agenda-legend-swatch agenda-swatch-completed" aria-hidden="true" />
              Concluída
            </span>
            <span className="agenda-legend-item">
              <span className="agenda-legend-swatch agenda-swatch-block" aria-hidden="true" />
              Bloqueio
            </span>
          </div>

          <span className="agenda-view-readout">
            Arraste na grade vazia para criar/bloquear • Arraste consultas, bloqueios ou pacientes
          </span>
        </div>

        <div className="agenda-toolbar-subrow">
          <div className="action-cluster">
            {viewMode === "week" && (
              <button
                type="button"
                className="agenda-pill-toggle"
                aria-pressed={workdaysOnly}
                onClick={() => setWorkdaysOnly((v) => !v)}
              >
                {workdaysOnly ? "5 dias (Seg–Sex)" : "7 dias (Seg–Dom)"}
              </button>
            )}

            <div className="action-cluster" role="group" aria-label="Precisão de encaixe da grade">
              {([15, 30, 60] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className="agenda-pill-toggle"
                  aria-pressed={snapStep === st}
                  onClick={() => setSnapStep(st)}
                >
                  Passo {st}m
                </button>
              ))}
            </div>

            <button
              type="button"
              className="agenda-pill-toggle"
              aria-pressed={showCancelled}
              onClick={() => setShowCancelled((v) => !v)}
            >
              Canceladas
            </button>

            <button
              type="button"
              className="agenda-pill-toggle"
              aria-pressed={showBlocks}
              onClick={() => setShowBlocks((v) => !v)}
            >
              Bloqueios
            </button>
          </div>

          <div className="action-cluster">
            {patients.length > 0 && (
              <button
                type="button"
                className="agenda-pill-toggle"
                aria-pressed={patientDockOpen}
                onClick={() => setPatientDockOpen((v) => !v)}
              >
                <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Arrastar paciente</span>
              </button>
            )}

            {nextFreeSlot && (
              <button
                type="button"
                className="agenda-pill-toggle"
                onClick={handleJumpToNextSlot}
              >
                <Sparkles className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Próxima vaga</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {patientDockOpen && patients.length > 0 && (
        <div className="agenda-patient-dock" role="region" aria-label="Agendamento rápido por arraste de paciente">
          <div className="agenda-patient-dock-bar">
            <span className="agenda-view-readout">
              Arraste o cartão de um paciente até um horário livre na grade (ou clique para agendar):
            </span>
            <div style={{ minWidth: "min(220px, 100%)", maxWidth: "320px", flex: 1 }}>
              <input
                id="dock-paciente-busca"
                type="search"
                aria-label="Filtrar paciente para arrastar"
                placeholder="Filtrar paciente por nome..."
                value={dockSearch}
                onChange={(e) => setDockSearch(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div className="agenda-patient-chips">
            {dockPatients.map((pat) => (
              <button
                key={pat.id}
                type="button"
                draggable={!busy}
                onDragStart={(ev) => {
                  if (busy) return;
                  ev.dataTransfer.effectAllowed = "copyMove";
                  ev.dataTransfer.setData("text/plain", `patient:${pat.id}`);
                  setActiveDrag({ kind: "PATIENT", patient: pat });
                }}
                onDragEnd={() => {
                  setActiveDrag(null);
                  setDragPreview(null);
                }}
                onClick={() => {
                  if (onDropPatientToSlot) {
                    const fallback = nextFreeSlot?.slot;
                    const dk = fallback?.dateKey ?? anchorDateKey;
                    const iso =
                      fallback?.startsAt ?? localDateTimeToUtc(dk, 9 * 60, timezone).toISOString();
                    const lbl = fallback?.timeLabel ?? "09:00";
                    onDropPatientToSlot(pat, { dateKey: dk, startsAtIso: iso, timeLabel: lbl });
                  }
                }}
                className="agenda-patient-chip"
              >
                <GripVertical className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>{pat.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {viewMode === "day" && (
        <div className="agenda-mini-week" role="group" aria-label="Seleção rápida de dia da semana">
          {weekDateKeys.map((dk) => {
            const meta = formatDayShortMeta(dk, timezone);
            const isSelected = dk === anchorDateKey;
            const isToday = dk === todayDateKey;
            const hasItems = datesWithActivity.has(dk);
            return (
              <button
                key={dk}
                type="button"
                className={`agenda-mini-day ${isToday ? "agenda-mini-day-today" : ""}`.trim()}
                aria-pressed={isSelected}
                aria-label={meta.fullLabel}
                onClick={() => setAnchorDateKey(dk)}
              >
                <span className="agenda-mini-day-dow">{meta.dow}</span>
                <span className="agenda-mini-day-num">{String(meta.dayNum).padStart(2, "0")}</span>
                {hasItems && <span className="agenda-mini-day-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      {viewMode !== "month" ? (
        <div className="agenda-timegrid-scroll">
          <div
            className={`agenda-timegrid-frame ${viewMode === "week" ? "agenda-timegrid-frame-week" : ""}`.trim()}
          >
            <div className="agenda-day-headers" style={{ gridTemplateColumns }}>
              <div className="agenda-axis-corner" aria-hidden="true">
                Hora
              </div>
              {visibleDayColumns.map((dk) => {
                const meta = formatDayShortMeta(dk, timezone);
                const isToday = dk === todayDateKey;
                const occ = computeDayOccupancy({
                  dateKey: dk,
                  timezone,
                  rules,
                  exceptions: visibleExceptions,
                  appointments: visibleAppointments,
                });
                return (
                  <div
                    key={dk}
                    className={`agenda-day-col-header ${isToday ? "agenda-day-col-header-today" : ""}`.trim()}
                    style={{ flexDirection: "column", alignItems: "stretch" }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4px" }}>
                      <button
                        type="button"
                        className="agenda-day-focus-btn"
                        aria-label={`Ver dia ${meta.fullLabel}`}
                        onClick={() => {
                          setAnchorDateKey(dk);
                          handleChangeView("day");
                        }}
                      >
                        <span className="agenda-day-dow">{meta.dow}</span>
                        <span
                          className={`agenda-day-num ${isToday ? "agenda-day-num-today" : ""}`.trim()}
                        >
                          {String(meta.dayNum).padStart(2, "0")}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="agenda-day-quick-add"
                        aria-label={`Agendar consulta em ${meta.fullLabel}`}
                        title={`Agendar consulta em ${meta.fullLabel}`}
                        onClick={() => handleQuickBookDay(dk)}
                      >
                        <Plus className="site-icon-sm" aria-hidden="true" focusable="false" />
                      </button>
                    </div>

                    <div
                      className="agenda-day-occ"
                      title={`Ocupação do dia: ${occ.activeCount} atendimento(s) (${occ.occupancyPct}%)`}
                    >
                      <div className="agenda-day-occ-bar" aria-hidden="true">
                        <div
                          className="agenda-day-occ-fill"
                          style={{ width: `${occ.occupancyPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div ref={viewportRef} className="agenda-timegrid-viewport">
              <div
                className="agenda-timegrid-body"
                style={{ gridTemplateColumns, height: `${totalGridHeightPx}px` }}
              >
                <div className="agenda-hour-axis" aria-hidden="true">
                  {hourBounds.hours.map((h) => (
                    <div key={h.hour} className="agenda-hour-tick">
                      {h.label}
                    </div>
                  ))}
                </div>

                {visibleDayColumns.map((dk) => {
                  const isToday = dk === todayDateKey;
                  const bands = computeDayBackgroundBands({
                    dateKey: dk,
                    timezone,
                    rules,
                    exceptions: visibleExceptions,
                    gridStartMinute: hourBounds.gridStartMinute,
                    gridEndMinute: hourBounds.gridEndMinute,
                  });
                  const positioned = layoutTimedEventsForDay({
                    items: unifiedTimedItems,
                    dateKey: dk,
                    timezone,
                    gridStartMinute: hourBounds.gridStartMinute,
                    gridEndMinute: hourBounds.gridEndMinute,
                  });
                  const activeRangePreview =
                    pointerSelection && pointerSelection.dateKey === dk && pointerSelection.dragged
                      ? computeDraggedRange({
                          dateKey: dk,
                          startRatio: pointerSelection.startRatio,
                          currentRatio: pointerSelection.currentRatio,
                          gridStartMinute: hourBounds.gridStartMinute,
                          gridEndMinute: hourBounds.gridEndMinute,
                          stepMinutes: snapStep,
                          minDurationMinutes: snapStep,
                          timezone,
                        })
                      : null;

                  return (
                    <div
                      key={dk}
                      data-date-key={dk}
                      className={`agenda-day-lane ${isToday ? "agenda-day-lane-today" : ""}`.trim()}
                      onPointerDown={(e) => {
                        if (busy || e.button !== 0) return;
                        const target = e.target as HTMLElement;
                        if (target.closest("button, [data-event-card='true'], [data-band-interactive='true']")) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        if (e.pointerType !== "touch") {
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // Ignore
                          }
                        }
                        setPointerSelection({
                          pointerId: e.pointerId,
                          pointerType: e.pointerType || "mouse",
                          dateKey: dk,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          startRatio: ratio,
                          currentRatio: ratio,
                          dragged: false,
                          movedTooFarForTap: false,
                        });
                      }}
                      onPointerMove={(e) => {
                        if (!pointerSelection || pointerSelection.pointerId !== e.pointerId) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        const movedY = Math.abs(e.clientY - pointerSelection.startClientY) >= 10;
                        if (pointerSelection.pointerType === "touch") {
                          const movedTouch =
                            movedY || Math.abs(e.clientX - pointerSelection.startClientX) >= 10;
                          if (movedTouch && !pointerSelection.movedTooFarForTap) {
                            setPointerSelection((prev) =>
                              prev ? { ...prev, movedTooFarForTap: true } : null
                            );
                          }
                          return;
                        }
                        setPointerSelection((prev) =>
                          prev ? { ...prev, currentRatio: ratio, dragged: prev.dragged || movedY } : null
                        );
                      }}
                      onPointerUp={(e) => {
                        if (!pointerSelection || pointerSelection.pointerId !== e.pointerId) return;
                        if (e.pointerType !== "touch") {
                          try {
                            e.currentTarget.releasePointerCapture(e.pointerId);
                          } catch {
                            // Ignore
                          }
                        } else {
                          const movedTouch =
                            pointerSelection.movedTooFarForTap ||
                            Math.abs(e.clientY - pointerSelection.startClientY) >= 10 ||
                            Math.abs(e.clientX - pointerSelection.startClientX) >= 10;
                          if (movedTouch) {
                            setPointerSelection(null);
                            return;
                          }
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        finishLanePointerSelection(dk, Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)));
                      }}
                      onPointerCancel={() => setPointerSelection(null)}
                      onDragOver={(e) => {
                        if (!activeDrag || busy) return;
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ok = evaluateLaneDragOver(dk, (e.clientY - rect.top) / rect.height);
                        e.dataTransfer.dropEffect = ok ? "move" : "none";
                      }}
                      onDrop={(e) => {
                        if (!activeDrag || busy) return;
                        e.preventDefault();
                        executeLaneDrop(dk);
                      }}
                    >
                      {hourBounds.hours.map((h) => (
                        <div key={h.hour} className="agenda-hour-guide" aria-hidden="true" />
                      ))}

                      {bands.map((b) => {
                        const rawEx =
                          b.kind === "BLOCK" || b.kind === "EXTRA_OPENING"
                            ? visibleExceptions.find((ex) => ex.id === b.id) ?? null
                            : null;
                        return (
                          <CalendarBackgroundBand
                            key={b.id}
                            band={b}
                            dateKey={dk}
                            rawException={rawEx}
                            canManageAvailability={canManageAvailability}
                            busy={busy}
                            snapStep={snapStep}
                            timezone={timezone}
                            gridStartMinute={hourBounds.gridStartMinute}
                            gridEndMinute={hourBounds.gridEndMinute}
                            resizingPreview={
                              resizingEx && resizingEx.exceptionId === b.id
                                ? resizingEx.preview
                                : null
                            }
                            onStartDragException={setActiveDrag}
                            onEndDragException={() => {
                              setActiveDrag(null);
                              setDragPreview(null);
                            }}
                            onStartResize={(pid, exId, startMin, preview) =>
                              setResizingEx({
                                pointerId: pid,
                                exceptionId: exId,
                                dateKey: dk,
                                startMinuteFixed: startMin,
                                originalStartsAt: rawEx?.startsAt ?? "",
                                originalEndsAt: rawEx?.endsAt ?? "",
                                preview,
                              })
                            }
                            onMoveResize={(pid, preview) =>
                              setResizingEx((prev) =>
                                prev && prev.pointerId === pid ? { ...prev, preview } : prev
                              )
                            }
                            onEndResize={(pid) => {
                              if (!resizingEx || resizingEx.pointerId !== pid) return;
                              const done = resizingEx;
                              setResizingEx(null);
                              const unchanged = Boolean(
                                rawEx &&
                                  Date.parse(done.preview.startsAtIso) ===
                                    Date.parse(done.originalStartsAt || rawEx.startsAt) &&
                                  Date.parse(done.preview.endsAtIso) ===
                                    Date.parse(done.originalEndsAt || rawEx.endsAt)
                              );
                              if (!unchanged) {
                                onUpdateException?.(
                                  done.exceptionId,
                                  done.preview.startsAtIso,
                                  done.preview.endsAtIso
                                );
                              }
                            }}
                            onCancelResize={() => setResizingEx(null)}
                            onRemoveException={onRemoveException}
                            onUpdateException={onUpdateException}
                          />
                        );
                      })}

                      {isToday && nowIndicator.visible && nowIndicator.topPct !== null && (
                        <div
                          className="agenda-now-line"
                          style={{ top: `${nowIndicator.topPct}%` }}
                          aria-label={`Horário atual ${nowIndicator.timeLabel}`}
                        >
                          <span className="agenda-now-dot" aria-hidden="true" />
                        </div>
                      )}

                      {highlightedSlot && highlightedSlot.dateKey === dk && (
                        <div
                          className="agenda-slot-highlight"
                          style={{
                            top: `${highlightedSlot.topPct}%`,
                            height: `${highlightedSlot.heightPct}%`,
                          }}
                        >
                          {highlightedSlot.label}
                        </div>
                      )}

                      {activeRangePreview && (
                        <div
                          className="agenda-range-selection"
                          style={{
                            top: `${activeRangePreview.topPct}%`,
                            height: `${Math.max(4, activeRangePreview.heightPct)}%`,
                          }}
                        >
                          {activeRangePreview.startLabel} – {activeRangePreview.endLabel} (
                          {activeRangePreview.durationMinutes} min)
                        </div>
                      )}

                      {dragPreview && dragPreview.dateKey === dk && (
                        <div
                          className={`agenda-drag-preview ${dragPreview.valid ? "agenda-drag-preview-valid" : "agenda-drag-preview-invalid"}`}
                          style={{
                            top: `${dragPreview.topPct}%`,
                            height: `${Math.max(4, dragPreview.heightPct)}%`,
                          }}
                        >
                          {dragPreview.valid ? "✓" : "✕"} {dragPreview.timeLabel}–
                          {dragPreview.endTimeLabel} • {dragPreview.reasonLabel}
                        </div>
                      )}

                      {positioned.map((pos) => (
                        <CalendarTimedEventBlock
                          key={pos.item.id}
                          pos={pos}
                          busy={busy}
                          onDragStartPayload={setActiveDrag}
                          onDragEnd={() => {
                            setActiveDrag(null);
                            setDragPreview(null);
                          }}
                          onInspectAppointment={onInspectAppointment}
                          onInspectRequest={onInspectRequest}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="agenda-month-wrap">
          <div className="agenda-month-weekdays" aria-hidden="true">
            {SHORT_WEEKDAYS_MON_FIRST.map((w) => (
              <div key={w} className="agenda-month-weekday">
                {w}
              </div>
            ))}
          </div>

          <div className="agenda-month-grid" role="group" aria-label="Dias do mês">
            {monthCells.map((cell) => {
              const summary = summarizeMonthDay({
                dateKey: cell.dateKey,
                timezone,
                appointments,
                pendingRequests,
                rules,
                exceptions,
              });
              const isToday = cell.dateKey === todayDateKey;
              const isSelected = cell.dateKey === anchorDateKey;
              const dayMeta = formatDayShortMeta(cell.dateKey, timezone);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${dayMeta.fullLabel}: ${summary.totalActive} evento(s)`}
                  className={`agenda-month-cell ${!cell.inCurrentMonth ? "agenda-month-cell-outside" : ""} ${isSelected ? "agenda-month-cell-selected" : ""}`.trim()}
                  onClick={() => {
                    setAnchorDateKey(cell.dateKey);
                    if (typeof window !== "undefined" && window.innerWidth >= 760) {
                      handleChangeView("day");
                    }
                  }}
                >
                  <div className="agenda-month-cell-top">
                    <span
                      className={`agenda-month-daynum ${isToday ? "agenda-month-daynum-today" : ""}`.trim()}
                    >
                      {cell.dayNumber}
                    </span>

                    <span className="agenda-month-dots" aria-hidden="true">
                      {summary.counts.confirmed > 0 && <span className="agenda-month-dot" />}
                      {summary.counts.pending > 0 && (
                        <span className="agenda-month-dot agenda-month-dot-pending" />
                      )}
                      {summary.counts.completed > 0 && (
                        <span className="agenda-month-dot agenda-month-dot-completed" />
                      )}
                    </span>
                  </div>

                  <div className="agenda-month-items">
                    {summary.preview.slice(0, 3).map((p) => {
                      const pillCls =
                        p.kind === "REQUEST"
                          ? "agenda-month-pill agenda-month-pill-pending"
                          : p.status === "COMPLETED"
                            ? "agenda-month-pill agenda-month-pill-completed"
                            : "agenda-month-pill";
                      return (
                        <span key={p.id} className={pillCls}>
                          {p.timeLabel} {p.label}
                        </span>
                      );
                    })}
                    {summary.preview.length > 3 && (
                      <span className="agenda-month-more">
                        +{summary.preview.length - 3} mais
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {(() => {
            const selectedSummary = summarizeMonthDay({
              dateKey: anchorDateKey,
              timezone,
              appointments,
              pendingRequests,
              rules,
              exceptions,
            });
            return (
              <div className="agenda-month-mobile-detail">
                <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                    <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                      {formatDayShortMeta(anchorDateKey, timezone).fullLabel}
                    </strong>
                    <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                      {selectedSummary.totalActive === 0
                        ? "Sem atendimentos ou solicitações nesta data"
                        : `${selectedSummary.counts.confirmed} confirmada(s) • ${selectedSummary.counts.pending} solicitação(ões)`}
                    </span>
                  </div>
                  <div className="action-cluster">
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() => handleChangeView("day")}
                    >
                      Abrir grade do dia
                    </button>
                    <button
                      type="button"
                      className="button button-sm"
                      onClick={() => handleQuickBookDay(anchorDateKey)}
                    >
                      + Agendar
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </section>
  );
}






