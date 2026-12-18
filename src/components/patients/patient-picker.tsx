"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search } from "lucide-react";
import { PanelAvatar } from "@/components/dashboard/panel-avatar";
import { foldText } from "@/modules/patients/directory-filters.mjs";

export interface PatientPickerOption {
  id: string;
  name: string;
}

/**
 * Seletor pesquisável de paciente (combobox acessível) para formulários GET canônicos
 * (`?paciente=<id>`). Não recebe dado clínico: apenas identificador e nome.
 */
export function PatientPicker({
  action,
  patients,
  selectedId = "",
  label,
  hint,
  name = "paciente",
  placeholder = "Buscar paciente por nome...",
  submitLabel = "Ver prontuários do paciente",
  hiddenFields,
  id,
}: {
  action: string;
  patients: PatientPickerOption[];
  selectedId?: string;
  label: string;
  hint?: string;
  name?: string;
  placeholder?: string;
  submitLabel?: string;
  hiddenFields?: Record<string, string | undefined>;
  id?: string;
}) {
  // Id determinístico (sem `useId`) para não divergir entre SSR e hidratação.
  const baseId =
    id ?? `patient-picker-${action.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;
  const inputId = `${baseId}-input`;
  const listId = `${baseId}-listbox`;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialPatient = patients.find((patient) => patient.id === selectedId) ?? null;
  const [query, setQuery] = useState(initialPatient?.name ?? "");
  const [selected, setSelected] = useState(initialPatient?.id ?? "");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    const folded = foldText(query);
    const base = folded
      ? patients.filter((patient) => foldText(patient.name).includes(folded))
      : patients;
    return base.slice(0, 60);
  }, [patients, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onDocPointer = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocPointer);
    return () => document.removeEventListener("mousedown", onDocPointer);
  }, [open]);

  const selectOption = (option: PatientPickerOption) => {
    setSelected(option.id);
    setQuery(option.name);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
      );
      return;
    }
    if (event.key === "Enter" && open && filtered[activeIndex]) {
      event.preventDefault();
      selectOption(filtered[activeIndex]);
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const activeOption = open ? filtered[activeIndex] : undefined;

  return (
    <form method="get" action={action} className="form-stack">
      {hiddenFields &&
        Object.entries(hiddenFields).map(([key, value]) =>
          value ? <input key={key} type="hidden" name={key} value={value} /> : null
        )}

      <div className="field">
        <label htmlFor={inputId} className="field-label">
          {label}
        </label>
        <div className="patient-picker" ref={containerRef}>
          <div className="patient-picker-control">
            <Search
              className="site-icon-sm patient-picker-icon"
              aria-hidden="true"
              focusable="false"
            />
            <input
              id={inputId}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-autocomplete="list"
              aria-activedescendant={
                activeOption ? `${baseId}-opt-${activeOption.id}` : undefined
              }
              autoComplete="off"
              className="field-input patient-picker-input"
              placeholder={placeholder}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected("");
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={handleKeyDown}
            />
          </div>

          {open && (
            <ul
              id={listId}
              role="listbox"
              aria-label={`Pacientes disponíveis para ${label}`}
              className="patient-picker-list"
            >
              {filtered.length === 0 ? (
                <li className="patient-picker-empty" role="presentation">
                  Nenhum paciente encontrado.
                </li>
              ) : (
                filtered.map((patient, index) => (
                  <li
                    key={patient.id}
                    id={`${baseId}-opt-${patient.id}`}
                    role="option"
                    aria-selected={patient.id === selected}
                    className={
                      index === activeIndex
                        ? "patient-picker-option patient-picker-option-active"
                        : "patient-picker-option"
                    }
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectOption(patient)}
                  >
                    <PanelAvatar name={patient.name} size="sm" />
                    <span className="patient-picker-option-name">{patient.name}</span>
                    {patient.id === selected && (
                      <Check className="site-icon-sm" aria-hidden="true" focusable="false" />
                    )}
                  </li>
                ))
              )}
            </ul>
          )}

          <input type="hidden" name={name} value={selected} />
        </div>
        {hint && <span className="field-hint">{hint}</span>}
      </div>

      <div className="action-cluster">
        <button type="submit" className="button" disabled={!selected}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

