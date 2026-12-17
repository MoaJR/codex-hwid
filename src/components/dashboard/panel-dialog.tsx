"use client";

import React, { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { X } from "lucide-react";

export interface PanelDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  eyebrow?: string;
  variant?: "modal" | "modal-lg" | "drawer";
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function PanelDialog({
  open,
  onClose,
  title,
  description,
  eyebrow,
  variant = "modal",
  footer,
  children,
}: PanelDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    previousActiveRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const frame = window.requestAnimationFrame(() => {
      const dialogEl = dialogRef.current;
      if (!dialogEl) return;
      const firstInput = dialogEl.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
      );
      if (firstInput) {
        firstInput.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    });

    const getFocusables = (): HTMLElement[] => {
      if (!dialogRef.current) return [];
      const selector =
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return Array.from(dialogRef.current.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
      );
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab") {
        const focusables = getFocusables();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !dialogRef.current?.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialogRef.current?.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      const restoreEl = previousActiveRef.current;
      if (restoreEl && typeof restoreEl.focus === "function") {
        window.requestAnimationFrame(() => {
          if (!document.querySelector('[role="dialog"]') && restoreEl.isConnected) {
            restoreEl.focus();
          }
        });
      }
    };
  }, [open]);

  const handleDrawerDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x > 95 || info.velocity.x > 480) {
      onCloseRef.current();
    }
  };

  const isDrawer = variant === "drawer";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="panel-backdrop"
            className="panel-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => onCloseRef.current()}
            aria-hidden="true"
          />

          {isDrawer ? (
            <motion.div
              key="panel-drawer"
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={description ? descId : undefined}
              className="panel-slide-drawer"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 320 }}
              dragElastic={{ left: 0, right: 0.2 }}
              onDragEnd={handleDrawerDragEnd}
            >
              <span className="panel-swipe-handle" aria-hidden="true" />
              <div className="panel-dialog-header">
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0 }}>
                  {eyebrow && <span className="eyebrow">{eyebrow}</span>}
                  <h2 id={titleId} style={{ fontSize: "var(--text-lg)" }}>
                    {title}
                  </h2>
                  {description && (
                    <p id={descId} className="muted">
                      {description}
                    </p>
                  )}
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  className="button-icon"
                  onClick={onClose}
                  aria-label="Fechar painel lateral"
                >
                  <X className="site-icon" aria-hidden="true" focusable="false" />
                </button>
              </div>

              <div className="panel-dialog-body">{children}</div>

              {footer && <div className="panel-dialog-footer">{footer}</div>}
            </motion.div>
          ) : (
            <div
              key="panel-modal-pos"
              className="panel-modal-positioner"
              onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
              }}
            >
              <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={description ? descId : undefined}
                className={variant === "modal-lg" ? "panel-modal panel-modal-lg" : "panel-modal"}
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <div className="panel-dialog-header">
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0 }}>
                    {eyebrow && <span className="eyebrow">{eyebrow}</span>}
                    <h2 id={titleId} style={{ fontSize: "var(--text-lg)" }}>
                      {title}
                    </h2>
                    {description && (
                      <p id={descId} className="muted">
                        {description}
                      </p>
                    )}
                  </div>
                  <button
                    ref={closeBtnRef}
                    type="button"
                    className="button-icon"
                    onClick={onClose}
                    aria-label="Fechar janela"
                  >
                    <X className="site-icon" aria-hidden="true" focusable="false" />
                  </button>
                </div>

                <div className="panel-dialog-body">{children}</div>

                {footer && <div className="panel-dialog-footer">{footer}</div>}
              </motion.div>
            </div>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
