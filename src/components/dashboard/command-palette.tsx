"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search, X } from "lucide-react";
import type { PanelNavigationGroup } from "@/modules/account/panel-access.mjs";
import { PanelIcon } from "@/components/dashboard/icons";
import { PanelAvatar } from "@/components/dashboard/panel-avatar";

export interface CommandPalettePatient {
  id: string;
  name: string;
  email: string;
}

interface PaletteAction {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: "patients" | "calendar" | "article";
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function CommandPalette({
  open,
  onOpenChange,
  groups,
  canSearchPatients,
  canCreatePatient,
  canQuickSchedule,
  canQuickContent,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  groups: PanelNavigationGroup[];
  canSearchPatients: boolean;
  canCreatePatient: boolean;
  canQuickSchedule: boolean;
  canQuickContent: boolean;
}) {
  const router = useRouter();
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState<CommandPalettePatient[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [patientError, setPatientError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setPatients([]);
    setPatientError(false);
    setLoadingPatients(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousActive = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const input = backdropRef.current?.querySelector<HTMLInputElement>("input[cmdk-input]");
    const focusFrame = window.requestAnimationFrame(() => {
      input?.focus({ preventScroll: true });
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
        return;
      }
      if (event.key === "Tab") {
        const container = backdropRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((element) => element.getAttribute("aria-hidden") !== "true");
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (previousActive && typeof previousActive.focus === "function" && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open || !canSearchPatients) return;
    const clean = query.trim();
    if (clean.length < 2) {
      setPatients([]);
      setPatientError(false);
      setLoadingPatients(false);
      return;
    }
    const controller = new AbortController();
    setLoadingPatients(true);
    setPatientError(false);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/medico/patients?q=${encodeURIComponent(clean)}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setPatients([]);
            setPatientError(true);
          }
          return;
        }
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; items?: CommandPalettePatient[] }
          | null;
        if (!controller.signal.aborted) {
          setPatients(Array.isArray(data?.items) ? data.items.slice(0, 8) : []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setPatients([]);
          setPatientError(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingPatients(false);
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, canSearchPatients]);

  const normalizedQuery = normalizeText(query);

  const moduleItems = useMemo(
    () =>
      groups.flatMap((group) =>
        group.items.map((item) => ({ ...item, groupLabel: group.label }))
      ),
    [groups]
  );

  const filteredModules = useMemo(() => {
    if (!normalizedQuery) return moduleItems;
    return moduleItems.filter((item) =>
      normalizeText(`${item.title} ${item.description} ${item.groupLabel}`).includes(normalizedQuery)
    );
  }, [moduleItems, normalizedQuery]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [];
    if (canCreatePatient) {
      list.push({
        id: "novo-paciente",
        label: "Cadastrar paciente",
        description: "Abrir o cadastro com nome, e-mail e senha inicial",
        href: "/painel/pacientes?acao=novo-paciente",
        icon: "patients",
      });
    }
    if (canQuickSchedule) {
      list.push({
        id: "nova-consulta",
        label: "Agendar nova consulta",
        description: "Abrir a agenda com o seletor de horários",
        href: "/painel/agenda?acao=nova-consulta",
        icon: "calendar",
      });
    }
    if (canQuickContent) {
      list.push({
        id: "novo-rascunho",
        label: "Criar rascunho educativo",
        description: "Novo artigo estruturado para o blog",
        href: "/painel/conteudos/novo",
        icon: "article",
      });
    }
    return list;
  }, [canCreatePatient, canQuickSchedule, canQuickContent]);

  const filteredActions = useMemo(() => {
    if (!normalizedQuery) return actions;
    return actions.filter((action) =>
      normalizeText(`${action.label} ${action.description}`).includes(normalizedQuery)
    );
  }, [actions, normalizedQuery]);

  if (!open) return null;

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const showPatientGroup = canSearchPatients && normalizedQuery.length >= 2;
  const showEmpty =
    normalizedQuery.length > 0 &&
    filteredModules.length === 0 &&
    filteredActions.length === 0 &&
    patients.length === 0 &&
    !loadingPatients &&
    !(showPatientGroup && patientError);

  return (
    <div
      ref={backdropRef}
      className="command-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Busca global do painel"
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <Command
        label="Busca global do painel"
        className="command-panel"
        shouldFilter={false}
        loop
      >
        <div className="command-input-row">
          <Search className="site-icon" aria-hidden="true" focusable="false" />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            placeholder="Buscar pacientes, páginas e ações..."
            aria-label="Buscar pacientes, páginas e ações"
            className="command-input"
          />
          <button
            type="button"
            className="button-icon"
            aria-label="Fechar busca global"
            onClick={() => onOpenChange(false)}
          >
            <X className="site-icon-sm" aria-hidden="true" focusable="false" />
          </button>
        </div>

        <Command.List className="command-list">
          {filteredModules.length > 0 && (
            <Command.Group heading={<span className="command-group-label">Navegação</span>}>
              {filteredModules.map((item) => (
                <Command.Item
                  key={`module-${item.id}`}
                  value={`module:${item.id}`}
                  className="command-item"
                  onSelect={() => go(item.href)}
                >
                  <span className="command-item-icon" aria-hidden="true">
                    <PanelIcon name={item.icon} />
                  </span>
                  <span className="command-item-body">
                    <span className="command-item-title">{item.title}</span>
                    <span className="command-item-sub">{item.description}</span>
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {filteredActions.length > 0 && (
            <Command.Group heading={<span className="command-group-label">Ações rápidas</span>}>
              {filteredActions.map((action) => (
                <Command.Item
                  key={`action-${action.id}`}
                  value={`action:${action.id}`}
                  className="command-item"
                  onSelect={() => go(action.href)}
                >
                  <span className="command-item-icon" aria-hidden="true">
                    <PanelIcon name={action.icon} />
                  </span>
                  <span className="command-item-body">
                    <span className="command-item-title">{action.label}</span>
                    <span className="command-item-sub">{action.description}</span>
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {showPatientGroup && (
            <Command.Group heading={<span className="command-group-label">Pacientes</span>}>
              {loadingPatients && (
                <div className="command-empty" role="status">
                  Buscando pacientes...
                </div>
              )}
              {!loadingPatients && patientError && (
                <div className="command-empty" role="status">
                  Não foi possível buscar pacientes agora.
                </div>
              )}
              {!loadingPatients &&
                !patientError &&
                patients.map((patient) => (
                  <Command.Item
                    key={`patient-${patient.id}`}
                    value={`patient:${patient.id}`}
                    className="command-item"
                    onSelect={() => go(`/painel/pacientes?paciente=${encodeURIComponent(patient.id)}`)}
                  >
                    <PanelAvatar name={patient.name} size="sm" />
                    <span className="command-item-body">
                      <span className="command-item-title">{patient.name}</span>
                      <span className="command-item-sub">{patient.email}</span>
                    </span>
                  </Command.Item>
                ))}
              {!loadingPatients && !patientError && patients.length === 0 && (
                <div className="command-empty" role="status">
                  Nenhum paciente encontrado com “{query.trim()}”.
                </div>
              )}
            </Command.Group>
          )}

          {showEmpty && <div className="command-empty">Nenhum resultado encontrado.</div>}
        </Command.List>

        <div className="command-footer" aria-hidden="true">
          <span>
            <span className="command-kbd">↑</span> <span className="command-kbd">↓</span> navegar
          </span>
          <span>
            <span className="command-kbd">Enter</span> abrir
          </span>
          <span>
            <span className="command-kbd">Esc</span> fechar
          </span>
        </div>
      </Command>
    </div>
  );
}

