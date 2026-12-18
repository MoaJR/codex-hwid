"use client";

import React from "react";
import { Toaster } from "sonner";

/**
 * Toaster do painel autenticado (sonner) com tokens oficiais e sem hex avulso.
 * Anúncios acessíveis por `aria-live` nativo da biblioteca.
 */
export function PanelToaster() {
  return (
    <Toaster
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: "panel-toast",
          title: "panel-toast-title",
          description: "panel-toast-description",
        },
        style: {
          background: "var(--color-surface)",
          color: "var(--color-ink)",
          border: "1px solid var(--color-border)",
        },
      }}
    />
  );
}
