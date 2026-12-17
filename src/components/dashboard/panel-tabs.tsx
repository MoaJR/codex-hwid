"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";

export interface PanelTabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number;
  alertBadge?: boolean;
}

export interface PanelTabsProps<T extends string = string> {
  ariaLabel: string;
  tabs: ReadonlyArray<PanelTabOption<T>>;
  activeTab: T;
  onChange: (nextTab: T) => void;
  layoutGroupId: string;
  trailingActions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Accessible WAI-ARIA tablist with keyboard navigation (ArrowLeft/Right/Home/End),
 * animated shared Framer Motion indicator, and horizontal swipe gesture on touch devices.
 */
export function PanelTabs<T extends string = string>({
  ariaLabel,
  tabs,
  activeTab,
  onChange,
  layoutGroupId,
  trailingActions,
  children,
}: PanelTabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );

  function focusAndSelect(index: number) {
    const target = tabs[index];
    if (!target) return;
    onChange(target.id);
    tabRefs.current[index]?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (tabs.length <= 1) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusAndSelect((index + 1) % tabs.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusAndSelect((index - 1 + tabs.length) % tabs.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusAndSelect(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusAndSelect(tabs.length - 1);
    }
  }

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const targetEl = event.target as HTMLElement | null;
    if (
      targetEl?.closest(
        "input, select, textarea, button, a, table, .agenda-timegrid-scroll, .agenda-calendar-card, .data-table-scroll, .slot-day-strip, [data-no-tab-swipe='true']"
      )
    ) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }

    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    // Horizontal swipe only when clearly horizontal (does not hijack vertical scroll)
    if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.8) {
      if (dx < 0 && activeIndex < tabs.length - 1) {
        const next = tabs[activeIndex + 1];
        if (next) onChange(next.id);
      } else if (dx > 0 && activeIndex > 0) {
        const prev = tabs[activeIndex - 1];
        if (prev) onChange(prev.id);
      }
    }
  }

  const activeTabId = `${layoutGroupId}-tab-${activeTab}`;
  const activePanelId = `${layoutGroupId}-panel-${activeTab}`;

  return (
    <div className="panel-tabs-wrap">
      <div className="panel-tabs-bar">
        <div role="tablist" aria-label={ariaLabel} className="panel-tabs-list">
          {tabs.map((tab, idx) => {
            const isSelected = tab.id === activeTab;
            const tabId = `${layoutGroupId}-tab-${tab.id}`;
            const panelId = `${layoutGroupId}-panel-${tab.id}`;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                tabIndex={isSelected ? 0 : -1}
                className="panel-tab-btn"
                onClick={() => onChange(tab.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && (
                  <span
                    className={
                      tab.alertBadge && tab.badge > 0
                        ? "panel-tab-badge panel-tab-badge-alert"
                        : "panel-tab-badge"
                    }
                  >
                    {tab.badge}
                  </span>
                )}
                {isSelected && (
                  <motion.span
                    layoutId={`${layoutGroupId}-active-indicator`}
                    className="panel-tab-indicator"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {trailingActions && <div className="action-cluster">{trailingActions}</div>}
      </div>

      <div
        id={activePanelId}
        role="tabpanel"
        aria-labelledby={activeTabId}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
          style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
}
