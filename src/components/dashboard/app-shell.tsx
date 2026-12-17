"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { PanelIcon } from "@/components/dashboard/icons";
import {
  sectionForPath,
  type PanelModuleItem,
  type PanelNavigationGroup,
  type PanelProfile,
} from "@/modules/account/panel-access.mjs";

export interface AppShellProps {
  userName: string;
  roles: string[];
  profile: PanelProfile;
  navigationGroups: PanelNavigationGroup[];
  mobileItems: PanelModuleItem[];
  mobileHasMore: boolean;
  children: React.ReactNode;
}

export function AppShell({
  userName,
  roles,
  profile,
  navigationGroups,
  mobileItems,
  mobileHasMore,
  children,
}: AppShellProps) {
  const pathname = usePathname() || "/painel";
  const router = useRouter();
  const isPatientPortal = profile.experience === "patient";
  const storageKey = isPatientPortal
    ? "dv:sidebar-collapsed:patient"
    : "dv:sidebar-collapsed:professional";

  const [collapsed, setCollapsed] = useState(false);
  const [hydratedReady, setHydratedReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const drawerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const firstDrawerLinkRef = useRef<HTMLAnchorElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const shouldRestoreFocusRef = useRef(false);

  // Restore collapse preference after hydration to prevent SSR attribute mismatch or flash
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage restriction in private windows
    }
    const frame = window.requestAnimationFrame(() => {
      setHydratedReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [storageKey]);

  useEffect(() => {
    shouldRestoreFocusRef.current = false;
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) {
      if (shouldRestoreFocusRef.current) {
        shouldRestoreFocusRef.current = false;
        (lastTriggerRef.current ?? drawerTriggerRef.current)?.focus();
      }
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstDrawerLinkRef.current?.focus();

    const media =
      typeof window.matchMedia === "function" ? window.matchMedia("(min-width: 901px)") : null;
    const handleViewportChange = () => {
      if (media?.matches) {
        shouldRestoreFocusRef.current = false;
        setDrawerOpen(false);
      }
    };
    if (media?.matches) {
      setDrawerOpen(false);
      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }
    media?.addEventListener("change", handleViewportChange);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        shouldRestoreFocusRef.current = true;
        setDrawerOpen(false);
        return;
      }

      if (event.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => {
          const style = window.getComputedStyle(el);
          return style.display !== "none" && style.visibility !== "hidden" && !el.hasAttribute("inert");
        });

        if (focusables.length === 0) {
          event.preventDefault();
          drawerRef.current.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || !drawerRef.current.contains(active) || active === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || !drawerRef.current.contains(active) || active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      media?.removeEventListener("change", handleViewportChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(storageKey, next ? "1" : "0");
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const openDrawerFrom = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    shouldRestoreFocusRef.current = true;
    setDrawerOpen(false);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
    } catch {
      // Proceed to login even on network interruption
    }
    router.replace("/login");
    router.refresh();
  };

  const currentSection = sectionForPath(pathname, roles);
  const sidebarThemeClass = isPatientPortal
    ? "app-sidebar-patient"
    : "app-sidebar-professional";

  const primaryNavLabel = isPatientPortal
    ? "Navegação do portal do paciente"
    : "Navegação do painel profissional";
  const drawerNavLabel = isPatientPortal
    ? "Menu completo do portal do paciente"
    : "Menu completo do painel profissional";
  const quickNavLabel = isPatientPortal
    ? "Navegação rápida do portal do paciente"
    : "Navegação rápida do painel";

  return (
    <div
      className="app-shell"
      data-experience={profile.experience}
      data-collapsed={collapsed ? "true" : "false"}
      data-ready={hydratedReady ? "true" : "false"}
    >
      <a
        href="#painel-conteudo-principal"
        className="skip-link"
        tabIndex={drawerOpen ? -1 : undefined}
      >
        Pular para o conteúdo do painel
      </a>

      {/* Desktop Persistent & Collapsible Sidebar (≥ 901px) */}
      <aside
        id="app-desktop-sidebar"
        className={`app-sidebar ${sidebarThemeClass}`}
        aria-label={profile.panelTitle}
        {...(drawerOpen ? ({ inert: true } as React.HTMLAttributes<HTMLElement>) : {})}
      >
        <div className="app-sidebar-header">
          <Link
            href="/painel"
            className="app-brand-lockup"
            title={`${profile.panelTitle} — ${DOCTOR_CONFIG.name}`}
          >
            <span className="app-brand-mark">
              <Image
                src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                alt=""
                aria-hidden="true"
                width={28}
                height={34}
                style={{ width: "24px", height: "auto" }}
              />
            </span>
            <span className="app-brand-text">
              <span className="app-brand-title">{profile.panelTitle}</span>
              <span className="app-brand-subtitle">{profile.brandSubtitle}</span>
            </span>
          </Link>

          <button
            type="button"
            className="app-collapse-btn"
            aria-expanded={!collapsed}
            aria-controls="app-desktop-sidebar"
            aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
            title={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
            onClick={toggleCollapsed}
          >
            <PanelIcon name={collapsed ? "expand" : "collapse"} />
          </button>
        </div>

        <nav className="app-nav-scroll" aria-label={primaryNavLabel}>
          {navigationGroups.map((group) => (
            <div key={group.label} className="app-nav-group">
              <span className="app-nav-group-label">{group.label}</span>
              <ul className="app-nav-list">
                {group.items.map((item) => {
                  const isCurrent = currentSection.activeId === item.id;
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className="app-nav-link"
                        aria-current={isCurrent ? "page" : undefined}
                        title={item.title}
                      >
                        <PanelIcon name={item.icon} />
                        <span className="app-nav-label">{item.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="app-sidebar-footer">
          <div className="app-user-badge">
            <span className="app-user-name">{userName}</span>
            <span className="app-user-role">{profile.badgeLabel}</span>
          </div>

          <button
            type="button"
            className="app-signout-btn"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-busy={signingOut}
            title="Sair da conta"
          >
            <PanelIcon name="logout" />
            <span className="app-signout-label">
              {signingOut ? "Encerrando..." : "Sair da conta"}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Topbar (≤ 900px) */}
      <header
        className="app-topbar"
        {...(drawerOpen ? ({ inert: true } as React.HTMLAttributes<HTMLElement>) : {})}
      >
        <div className="app-topbar-brand">
          <span className="app-brand-mark" style={{ backgroundColor: "var(--color-surface-tinted)" }}>
            <Image
              src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
              alt=""
              aria-hidden="true"
              width={26}
              height={32}
              style={{ width: "22px", height: "auto" }}
            />
          </span>
          <span className="app-topbar-title">{currentSection.title}</span>
        </div>

        <button
          ref={drawerTriggerRef}
          type="button"
          className="app-drawer-trigger"
          aria-expanded={drawerOpen}
          aria-controls="app-mobile-drawer"
          onClick={() => openDrawerFrom(drawerTriggerRef.current)}
        >
          <PanelIcon name="menu" />
          <span>Abrir menu</span>
        </button>
      </header>

      {/* Mobile Accessible Drawer (≤ 900px) */}
      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
          <div
            ref={drawerRef}
            id="app-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={drawerNavLabel}
            tabIndex={-1}
            className={`app-drawer ${sidebarThemeClass}`}
          >
            <div className="app-sidebar-header">
              <div className="app-brand-lockup">
                <span className="app-brand-mark">
                  <Image
                    src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                    alt=""
                    aria-hidden="true"
                    width={28}
                    height={34}
                    style={{ width: "24px", height: "auto" }}
                  />
                </span>
                <span className="app-brand-text">
                  <span className="app-brand-title">{profile.panelTitle}</span>
                  <span className="app-brand-subtitle">{profile.brandSubtitle}</span>
                </span>
              </div>

              <button
                type="button"
                className="app-collapse-btn"
                onClick={closeDrawer}
                aria-label="Fechar menu"
              >
                <PanelIcon name="close" />
              </button>
            </div>

            <nav className="app-nav-scroll" aria-label={drawerNavLabel}>
              {navigationGroups.map((group, groupIndex) => (
                <div key={group.label} className="app-nav-group">
                  <span className="app-nav-group-label">{group.label}</span>
                  <ul className="app-nav-list">
                    {group.items.map((item, itemIndex) => {
                      const isCurrent = currentSection.activeId === item.id;
                      const isFirst = groupIndex === 0 && itemIndex === 0;
                      return (
                        <li key={item.id}>
                          <Link
                            ref={isFirst ? firstDrawerLinkRef : undefined}
                            href={item.href}
                            className="app-nav-link"
                            aria-current={isCurrent ? "page" : undefined}
                          >
                            <PanelIcon name={item.icon} />
                            <span>{item.title}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>

            <div className="app-sidebar-footer">
              <div className="app-user-badge">
                <span className="app-user-name">{userName}</span>
                <span className="app-user-role">{profile.badgeLabel}</span>
              </div>

              <button
                type="button"
                className="app-signout-btn"
                onClick={handleSignOut}
                disabled={signingOut}
                aria-busy={signingOut}
              >
                <PanelIcon name="logout" />
                <span>{signingOut ? "Encerrando..." : "Sair da conta"}</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Main Authenticated Content Area */}
      <div
        className="app-body"
        {...(drawerOpen ? ({ inert: true } as React.HTMLAttributes<HTMLDivElement>) : {})}
      >
        <main id="painel-conteudo-principal" className="app-main" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (≤ 900px, hidden while drawer is open) */}
      {!drawerOpen && mobileItems.length > 0 && (
        <nav className="app-bottom-nav" aria-label={quickNavLabel}>
          <ul className="app-bottom-nav-list">
            {mobileItems.map((item) => {
              const isCurrent = currentSection.activeId === item.id;
              return (
                <li key={item.id} className="app-bottom-nav-item">
                  <Link
                    href={item.href}
                    className="app-bottom-nav-action"
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    <PanelIcon name={item.icon} />
                    <span>{item.shortTitle}</span>
                  </Link>
                </li>
              );
            })}

            {mobileHasMore && (
              <li className="app-bottom-nav-item">
                <button
                  ref={moreTriggerRef}
                  type="button"
                  className="app-bottom-nav-action"
                  aria-label="Mais opções do menu"
                  aria-expanded={drawerOpen}
                  aria-controls="app-mobile-drawer"
                  onClick={() => openDrawerFrom(moreTriggerRef.current)}
                >
                  <PanelIcon name="more" />
                  <span>Mais</span>
                </button>
              </li>
            )}
          </ul>
        </nav>
      )}
    </div>
  );
}
