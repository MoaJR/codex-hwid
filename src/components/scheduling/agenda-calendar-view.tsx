"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  UserX,
  Video,
  XCircle,
} from "lucide-react";
import { localDateTimeToUtc, utcToLocalParts } from "@/modules/scheduling/availability.mjs";
import {
  computeDayBackgroundBands,
  computeNowIndicator,
  computeVisibleHourBounds,
  getMonthGridCells,
  getVisibleDateRange,
  getWeekDateKeys,
  layoutTimedEventsForDay,
  parseDateKey,
  shiftAnchorDateKey,
  snapPointerToSlot,
  summarizeMonthDay,
  type CalendarViewMode,
} from "@/modules/scheduling/calendar-layout.mjs";
import type {
  StaffAppointmentDto,
  StaffExceptionDto,
  StaffPendingRequestDto,
  StaffRuleDto,
} from "@/modules/scheduling/scheduling-store";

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
  onDropReschedule: (
    appt: StaffAppointmentDto,
    nextStartsAtIso: string,
    targetLabel: string
  ) => void;
  onRemoveException?: (exceptionId: string) => void;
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

function CalendarTimedEventBlock({
  pos,
  busy,
  onDragStart,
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
  onDragStart: (appt: StaffAppointmentDto) => void;
  onDragEnd: () => void;
  onInspectAppointment: (appt: StaffAppointmentDto) => void;
  onInspectRequest: (req: StaffPendingRequestDto) => void;
}) {
  const entry = pos.item;
  const isReq = entry.kind === "REQUEST";
  const isConfirmed = entry.kind === "APPOINTMENT" && entry.status === "CONFIRMED";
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
          draggable={isConfirmed && !busy}
          onDragStart={(ev) => {
            if (!isConfirmed || entry.kind !== "APPOINTMENT") return;
            ev.dataTransfer.effectAllowed = "move";
            ev.dataTransfer.setData("text/plain", entry.appointment.id);
            onDragStart(entry.appointment);
          }}
          onDragEnd={onDragEnd}
          className={`agenda-event-card ${modCls} ${isConfirmed ? "agenda-event-draggable" : ""}`.trim()}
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
  onDropReschedule,
  onRemoveException,
}: AgendaCalendarViewProps) {
  const todayDateKey = useMemo(
    () => utcToLocalParts(new Date(nowMs), timezone).dateKey,
    [nowMs, timezone]
  );

  const [viewMode, setViewMode] = useState<CalendarViewMode>("week");
  const [anchorDateKey, setAnchorDateKey] = useState<string>(() => todayDateKey);
  const userChoseViewRef = useRef(false);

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

  const [draggingAppt, setDraggingAppt] = useState<StaffAppointmentDto | null>(null);
  const [dragPreview, setDragPreview] = useState<{
    dateKey: string;
    topPct: number;
    heightPct: number;
    timeLabel: string;
    startsAtIso: string;
  } | null>(null);

  const hourBounds = useMemo(
    () =>
      computeVisibleHourBounds({
        rules,
        exceptions,
        appointments,
        pendingRequests,
        timezone,
      }),
    [rules, exceptions, appointments, pendingRequests, timezone]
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

  const weekDateKeys = useMemo(() => getWeekDateKeys(anchorDateKey, 1), [anchorDateKey]);
  const visibleDayColumns = useMemo(
    () => (viewMode === "day" ? [anchorDateKey] : weekDateKeys),
    [viewMode, anchorDateKey, weekDateKeys]
  );

  const monthCells = useMemo(
    () => (viewMode === "month" ? getMonthGridCells(anchorDateKey, 1) : []),
    [viewMode, anchorDateKey]
  );

  const unifiedTimedItems = useMemo<UnifiedTimedItem[]>(() => {
    const list: UnifiedTimedItem[] = [];
    for (const appt of appointments) {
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
  }, [appointments, pendingRequests]);

  const datesWithActivity = useMemo(() => {
    const active = new Set<string>();
    for (const a of appointments) {
      if (a.status !== "CANCELLED") {
        active.add(utcToLocalParts(new Date(a.startsAt), timezone).dateKey);
      }
    }
    for (const r of pendingRequests) {
      active.add(utcToLocalParts(new Date(r.startsAt), timezone).dateKey);
    }
    return active;
  }, [appointments, pendingRequests, timezone]);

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
            Clique em um horário livre para agendar • Arraste uma consulta confirmada para reagendar
          </span>
        </div>
      </header>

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
                return (
                  <div
                    key={dk}
                    className={`agenda-day-col-header ${isToday ? "agenda-day-col-header-today" : ""}`.trim()}
                  >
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
                );
              })}
            </div>

            <div className="agenda-timegrid-viewport">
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
                    exceptions,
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

                  return (
                    <div
                      key={dk}
                      data-date-key={dk}
                      className={`agenda-day-lane ${isToday ? "agenda-day-lane-today" : ""}`.trim()}
                      onClick={(e) => {
                        if (busy) return;
                        const target = e.target as HTMLElement;
                        if (target.closest("button, [data-event-card='true']")) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = (e.clientY - rect.top) / rect.height;
                        const snapped = snapPointerToSlot({
                          dateKey: dk,
                          offsetRatio: ratio,
                          gridStartMinute: hourBounds.gridStartMinute,
                          gridEndMinute: hourBounds.gridEndMinute,
                          stepMinutes: 30,
                          durationMinutes: 30,
                          timezone,
                        });
                        onSelectEmptySlot({
                          dateKey: dk,
                          startsAtIso: snapped.startsAtIso,
                          timeLabel: snapped.timeLabel,
                        });
                      }}
                      onDragOver={(e) => {
                        if (!draggingAppt || busy) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = (e.clientY - rect.top) / rect.height;
                        const snapped = snapPointerToSlot({
                          dateKey: dk,
                          offsetRatio: ratio,
                          gridStartMinute: hourBounds.gridStartMinute,
                          gridEndMinute: hourBounds.gridEndMinute,
                          stepMinutes: 30,
                          durationMinutes: draggingAppt.durationMinutes,
                          timezone,
                        });
                        const span = Math.max(60, hourBounds.totalMinutes);
                        const topPct =
                          ((snapped.minuteFromMidnight - hourBounds.gridStartMinute) / span) * 100;
                        const heightPct = (draggingAppt.durationMinutes / span) * 100;
                        setDragPreview({
                          dateKey: dk,
                          topPct,
                          heightPct,
                          timeLabel: snapped.timeLabel,
                          startsAtIso: snapped.startsAtIso,
                        });
                      }}
                      onDrop={(e) => {
                        if (!draggingAppt || !dragPreview || busy) return;
                        e.preventDefault();
                        const appt = draggingAppt;
                        const targetIso = dragPreview.startsAtIso;
                        const meta = formatDayShortMeta(dk, timezone);
                        const label = `${meta.fullLabel} às ${dragPreview.timeLabel}`;
                        setDraggingAppt(null);
                        setDragPreview(null);
                        if (targetIso !== appt.startsAt) {
                          onDropReschedule(appt, targetIso, label);
                        }
                      }}
                    >
                      {hourBounds.hours.map((h) => (
                        <div key={h.hour} className="agenda-hour-guide" aria-hidden="true" />
                      ))}

                      {bands.map((b) => {
                        const bandClass =
                          b.kind === "BLOCK"
                            ? "agenda-band agenda-band-block"
                            : b.kind === "EXTRA_OPENING"
                              ? "agenda-band agenda-band-extra"
                              : "agenda-band agenda-band-opening";
                        return (
                          <div
                            key={b.id}
                            className={bandClass}
                            style={{ top: `${b.topPct}%`, height: `${b.heightPct}%` }}
                          >
                            {b.kind === "BLOCK" && (
                              <>
                                <span className="agenda-band-block-label">
                                  Bloqueado ({b.startLabel}–{b.endLabel})
                                </span>
                                {canManageAvailability && onRemoveException && (
                                  <button
                                    type="button"
                                    className="agenda-band-block-remove"
                                    disabled={busy}
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      onRemoveException(b.id);
                                    }}
                                  >
                                    Liberar
                                  </button>
                                )}
                              </>
                            )}
                          </div>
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

                      {dragPreview && dragPreview.dateKey === dk && (
                        <div
                          className="agenda-drag-preview"
                          style={{
                            top: `${dragPreview.topPct}%`,
                            height: `${Math.max(4, dragPreview.heightPct)}%`,
                          }}
                        >
                          Mover para {dragPreview.timeLabel}
                        </div>
                      )}

                      {positioned.map((pos) => (
                        <CalendarTimedEventBlock
                          key={pos.item.id}
                          pos={pos}
                          busy={busy}
                          onDragStart={setDraggingAppt}
                          onDragEnd={() => {
                            setDraggingAppt(null);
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

          <div className="agenda-month-mobile-detail">
            <div className="action-cluster" style={{ justifyContent: "space-between" }}>
              <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                {formatDayShortMeta(anchorDateKey, timezone).fullLabel}
              </strong>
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
        </div>
      )}
    </section>
  );
}






