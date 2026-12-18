import React from "react";

/**
 * Iniciais determinísticas para avatares (sem depender de locale ou dados externos).
 */
export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? "—").toUpperCase();
  const first = parts[0]?.[0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return `${first}${last}`.toUpperCase();
}

export function PanelAvatar({
  name,
  size = "md",
  accent = false,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  accent?: boolean;
}) {
  const sizeClass =
    size === "sm" ? "panel-avatar panel-avatar-sm" : size === "lg" ? "panel-avatar panel-avatar-lg" : "panel-avatar";
  const className = accent ? `${sizeClass} panel-avatar-accent` : sizeClass;
  return (
    <span className={className} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
