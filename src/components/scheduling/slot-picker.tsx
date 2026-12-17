"use client";

import React, { useMemo, useState } from "react";
import { Building2, CalendarDays, Clock, Video } from "lucide-react";
import type { ComputedSlotOption } from "@/modules/scheduling/availability.mjs";
import type { ServiceCatalogDto } from "@/modules/scheduling/scheduling-store";

export interface SlotPickerProps {
  services?: ServiceCatalogDto[];
  selectedServiceCode: string;
  onSelectService?: (code: string) => void;
  slots: ComputedSlotOption[];
  selectedSlotIso: string;
  onSelectSlot: (iso: string) => void;
  timezone: string;
  disabled?: boolean;
  emptyMessage?: string;
}

interface DayGroup {
  dayKey: string;
  weekdayShort: string;
  dayMonth: string;
  fullDateLabel: string;
  slots: ComputedSlotOption[];
}

function getDayKey(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function formatTimeOnly(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function SlotPicker({
  services,
  selectedServiceCode,
  onSelectService,
  slots,
  selectedSlotIso,
  onSelectSlot,
  timezone,
  disabled = false,
  emptyMessage = "Não há horários livres calculados para este serviço nos próximos dias.",
}: SlotPickerProps) {
  const dayGroups = useMemo<DayGroup[]>(() => {
    const map = new Map<string, DayGroup>();
    for (const slot of slots) {
      const key = getDayKey(slot.startsAt, timezone);
      let group = map.get(key);
      if (!group) {
        const dt = new Date(slot.startsAt);
        const weekdayShort = new Intl.DateTimeFormat("pt-BR", {
          timeZone: timezone,
          weekday: "short",
        })
          .format(dt)
          .replace(".", "");
        const dayMonth = new Intl.DateTimeFormat("pt-BR", {
          timeZone: timezone,
          day: "2-digit",
          month: "2-digit",
        }).format(dt);
        const fullDateLabel = new Intl.DateTimeFormat("pt-BR", {
          timeZone: timezone,
          weekday: "long",
          day: "2-digit",
          month: "long",
        }).format(dt);

        group = { dayKey: key, weekdayShort, dayMonth, fullDateLabel, slots: [] };
        map.set(key, group);
      }
      group.slots.push(slot);
    }
    return Array.from(map.values());
  }, [slots, timezone]);

  const effectiveSlotIso =
    selectedSlotIso && slots.some((s) => s.startsAt === selectedSlotIso)
      ? selectedSlotIso
      : slots[0]?.startsAt ?? "";

  const derivedDayKey = effectiveSlotIso
    ? getDayKey(effectiveSlotIso, timezone)
    : dayGroups[0]?.dayKey ?? "";

  const [manualDayKey, setManualDayKey] = useState<string>("");
  const activeDayKey =
    manualDayKey && dayGroups.some((g) => g.dayKey === manualDayKey)
      ? manualDayKey
      : derivedDayKey;

  const activeDayGroup =
    dayGroups.find((g) => g.dayKey === activeDayKey) ?? dayGroups[0] ?? null;

  const selectedService = services?.find((s) => s.code === selectedServiceCode) ?? null;

  return (
    <div className="slot-picker">
      {services && services.length > 0 && onSelectService && (
        <div className="field">
          <span className="field-label">1. Escolha a modalidade e tipo de atendimento</span>
          <div className="slot-service-grid" role="group" aria-label="Tipos de atendimento">
            {services.map((svc) => {
              const isSelected = svc.code === selectedServiceCode;
              const isOnline = svc.modality === "ONLINE";
              return (
                <button
                  key={svc.code}
                  type="button"
                  className="slot-service-card"
                  aria-pressed={isSelected}
                  disabled={disabled}
                  onClick={() => {
                    onSelectService(svc.code);
                    setManualDayKey("");
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-2)", width: "100%" }}>
                    <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      {isOnline ? (
                        <Video className="site-icon-sm" aria-hidden="true" focusable="false" />
                      ) : (
                        <Building2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                      )}
                      {isOnline ? "Telemedicina" : "Presencial"}
                    </span>
                    <span className="muted" style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>
                      {svc.durationMinutes} min
                    </span>
                  </div>
                  <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                    {svc.label}
                  </strong>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {slots.length === 0 ? (
        <div className="context-notice" role="status">
          <p className="muted">{emptyMessage}</p>
        </div>
      ) : (
        <>
          <div className="field">
            <span className="field-label">
              {services ? "2. Selecione o dia disponível" : "1. Selecione o dia disponível"}
            </span>
            <div className="slot-day-strip" role="group" aria-label="Dias com horários livres">
              {dayGroups.slice(0, 14).map((group) => {
                const isDaySelected = group.dayKey === activeDayGroup?.dayKey;
                return (
                  <button
                    key={group.dayKey}
                    type="button"
                    className="slot-day-pill"
                    aria-pressed={isDaySelected}
                    disabled={disabled}
                    onClick={() => {
                      setManualDayKey(group.dayKey);
                      if (group.slots[0]) {
                        onSelectSlot(group.slots[0].startsAt);
                      }
                    }}
                  >
                    <span style={{ fontSize: "var(--text-xs)", textTransform: "uppercase", fontWeight: 700, opacity: 0.85 }}>
                      {group.weekdayShort}
                    </span>
                    <strong>{group.dayMonth}</strong>
                    <span style={{ fontSize: "var(--text-xs)", opacity: 0.82 }}>
                      {group.slots.length} {group.slots.length === 1 ? "vaga" : "vagas"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeDayGroup && (
            <div className="field">
              <span className="field-label">
                {services ? "3. Escolha o horário" : "2. Escolha o horário"} —{" "}
                <span style={{ fontWeight: 500, color: "var(--color-muted)" }}>
                  {activeDayGroup.fullDateLabel}
                </span>
              </span>
              <div className="slot-time-grid" role="group" aria-label="Horários disponíveis no dia">
                {activeDayGroup.slots.map((slot) => {
                  const isTimeSelected = slot.startsAt === effectiveSlotIso;
                  return (
                    <button
                      key={slot.startsAt}
                      type="button"
                      className="slot-time-chip"
                      aria-pressed={isTimeSelected}
                      disabled={disabled}
                      onClick={() => onSelectSlot(slot.startsAt)}
                    >
                      <Clock
                        className="site-icon-sm"
                        style={{ marginRight: "6px" }}
                        aria-hidden="true"
                        focusable="false"
                      />
                      {formatTimeOnly(slot.startsAt, timezone)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {effectiveSlotIso && (
            <div className="slot-summary-bar" role="status">
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                <CalendarDays
                  className="site-icon"
                  style={{ color: "var(--brand-primary)" }}
                  aria-hidden="true"
                  focusable="false"
                />
                <span style={{ fontSize: "var(--text-sm)", color: "var(--brand-deep)" }}>
                  Selecionado:{" "}
                  <strong>
                    {activeDayGroup?.fullDateLabel} às {formatTimeOnly(effectiveSlotIso, timezone)}
                  </strong>
                  {selectedService ? ` • ${selectedService.label}` : ""}
                </span>
              </div>
              <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                Fuso: {timezone}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
