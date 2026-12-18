"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion, type PanInfo } from "framer-motion";
import { CalendarPlus, ChevronRight, ExternalLink, FilePlus2, Search } from "lucide-react";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { PanelIcon } from "@/components/dashboard/icons";
import { CommandPalette } from "@/components/dashboard/command-palette";
import { PanelToaster } from "@/components/dashboard/panel-toaster";
import {
  sectionForPath,
  type PanelModuleItem,
  type PanelNavigationGroup,
  type PanelProfile,
} from "@/modules/account/panel-access.mjs";

export interface AppShellNavBadges {
  schedule?: number;
  content?: number;
  patient?: number;
}

export interface AppShellProps {
  userName: string;
  roles: string[];
  profile: PanelProfile;
  navigationGroups: PanelNavigationGroup[];
  mobileItems: PanelModuleItem[];
  mobileHasMore: boolean;
  navBadges?: AppShellNavBadges;
  children: React.ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DV";
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? "DV").toUpperCase();
  const first = parts[0]?.[0] ?? "D";
  const last = parts[parts.length - 1]?.[0] ?? "V";
  return `${first}${last}`.toUpperCase();
}

export function AppShell({
  userName,
  roles,
  profile,
  navigationGroups,
  mobileItems,
  mobileHasMore,
  navBadges,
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
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const drawerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const firstDrawerLinkRef = useRef<HTMLAnchorElement | null>(null);
  const restoreFocusRef = useRef(false);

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
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (!drawerOpen && restoreFocusRef.current) {
      restoreFocusRef.current = false;
      (lastTriggerRef.current ?? drawerTriggerRef.current)?.focus();
    }
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstDrawerLinkRef.current?.focus();

    const getFocusableElements = (): HTMLElement[] => {
      if (!drawerRef.current) return [];
      const selector =
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return Array.from(drawerRef.current.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        restoreFocusRef.current = true;
        setDrawerOpen(false);
        return;
      }

      if (event.key === "Tab") {
        const focusables = getFocusableElements();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !drawerRef.current?.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !drawerRef.current?.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const desktopMedia = window.matchMedia("(min-width: 901px)");
    const onMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    desktopMedia.addEventListener("change", onMediaChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      desktopMedia.removeEventListener("change", onMediaChange);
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
    restoreFocusRef.current = true;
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

  const initials = getInitials(userName);
  const canQuickSchedule =
    !isPatientPortal && (roles.includes("DOCTOR") || roles.includes("SECRETARY"));
  const canQuickContent =
    !isPatientPortal && (roles.includes("DOCTOR") || roles.includes("ADMIN"));
  const canSearchPatients = canQuickSchedule;
  const canCreatePatient = canQuickSchedule;
  const hasOverlayOpen = drawerOpen || paletteOpen;

  const badgeForModule = (moduleId: string): number | undefined => {
    if (!navBadges) return undefined;
    if (moduleId === "schedule") return navBadges.schedule;
    if (moduleId === "content") return navBadges.content;
    if (moduleId === "patient") return navBadges.patient;
    return undefined;
  };

  const handleMobileDrawerDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -80 || info.velocity.x < -420) {
      closeDrawer();
    }
  };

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
    <MotionConfig reducedMotion="user">
      <div
        className="app-shell"
        data-experience={profile.experience}
        data-collapsed={collapsed ? "true" : "false"}
        data-ready={hydratedReady ? "true" : "false"}
      >
      <a href="#painel-conteudo-principal" className="skip-link">
        Pular para o conteúdo do painel
      </a>

      {/* Desktop Persistent & Collapsible Sidebar (≥ 901px) */}
      <aside
        id="app-desktop-sidebar"
        className={`app-sidebar ${sidebarThemeClass}`}
        aria-label={profile.panelTitle}
        {...(hasOverlayOpen ? ({ inert: true } as React.HTMLAttributes<HTMLElement>) : {})}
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
                  const badgeCount = badgeForModule(item.id);
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className="app-nav-link"
                        aria-current={isCurrent ? "page" : undefined}
                        title={
                          badgeCount
                            ? `${item.title} (${badgeCount})`
                            : item.title
                        }
                      >
                        <PanelIcon name={item.icon} />
                        <span className="app-nav-label">{item.title}</span>
                        {typeof badgeCount === "number" && badgeCount > 0 && (
                          <span className="app-nav-badge" aria-hidden="true">
                            {badgeCount}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="app-sidebar-footer">
          <div className="app-user-row">
            <span className="app-user-avatar" aria-hidden="true">
              {initials}
            </span>
            <div className="app-user-badge" style={{ padding: 0, minWidth: 0 }}>
              <span className="app-user-name">{userName}</span>
              <span className="app-user-role">{profile.badgeLabel}</span>
            </div>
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
        {...(hasOverlayOpen ? ({ inert: true } as React.HTMLAttributes<HTMLElement>) : {})}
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

        <div className="app-topbar-actions-mobile">
          <button
            type="button"
            className="app-topbar-search-mobile"
            aria-label="Abrir busca global"
            aria-haspopup="dialog"
            onClick={() => setPaletteOpen(true)}
          >
            <Search className="site-icon" aria-hidden="true" focusable="false" />
          </button>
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
        </div>
      </header>

      {/* Mobile Accessible Drawer with Swipe-Left Gesture (≤ 900px) */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              key="mobile-drawer-backdrop"
              className="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={closeDrawer}
              aria-hidden="true"
            />
            <motion.div
              key="mobile-drawer-panel"
              ref={drawerRef}
              id="app-mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={drawerNavLabel}
              className={`app-drawer ${sidebarThemeClass}`}
              style={{ touchAction: "pan-y" }}
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
              drag="x"
              dragConstraints={{ left: -300, right: 0 }}
              dragElastic={{ left: 0.18, right: 0 }}
              onDragEnd={handleMobileDrawerDragEnd}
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
                        const badgeCount = badgeForModule(item.id);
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
                              {typeof badgeCount === "number" && badgeCount > 0 && (
                                <span className="app-nav-badge" aria-hidden="true">
                                  {badgeCount}
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>

              <div className="app-sidebar-footer">
                <div className="app-user-row">
                  <span className="app-user-avatar" aria-hidden="true">
                    {initials}
                  </span>
                  <div className="app-user-badge" style={{ padding: 0, minWidth: 0 }}>
                    <span className="app-user-name">{userName}</span>
                    <span className="app-user-role">{profile.badgeLabel}</span>
                  </div>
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
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Authenticated Content Area */}
      <div
        className="app-body"
        {...(hasOverlayOpen ? ({ inert: true } as React.HTMLAttributes<HTMLDivElement>) : {})}
      >
        <div className="app-desktop-topbar">
          <nav className="app-breadcrumb" aria-label="Localização atual">
            <Link href="/painel" className="app-breadcrumb-link">
              {profile.panelTitle}
            </Link>
            <ChevronRight className="site-icon-sm" aria-hidden="true" focusable="false" />
            {pathname.startsWith("/painel/administracao/configuracoes") ? (
              <>
                <Link href="/painel/administracao" className="app-breadcrumb-link">
                  {currentSection.title}
                </Link>
                <ChevronRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span className="app-breadcrumb-current" aria-current="page">
                  Configurações institucionais
                </span>
              </>
            ) : (
              <span className="app-breadcrumb-current" aria-current="page">
                {currentSection.title}
              </span>
            )}
          </nav>

          <div className="app-topbar-actions">
            <button
              type="button"
              className="app-topbar-search"
              aria-label="Abrir busca global"
              aria-haspopup="dialog"
              onClick={() => setPaletteOpen(true)}
            >
              <Search className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span className="app-topbar-search-label">
                Buscar pacientes, páginas e ações…
              </span>
              <span className="app-topbar-kbd" aria-hidden="true">
                Ctrl K
              </span>
            </button>
            {canQuickSchedule && (
              <Link href="/painel/agenda?acao=nova-consulta" className="button button-sm">
                <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Nova consulta</span>
              </Link>
            )}
            {canQuickContent && (
              <Link href="/painel/conteudos/novo" className="button button-secondary button-sm">
                <FilePlus2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Novo rascunho</span>
              </Link>
            )}
            {isPatientPortal && (
              <Link href="/painel/acompanhamento?acao=solicitar" className="button button-sm">
                <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Solicitar horário</span>
              </Link>
            )}
            <Link href="/" className="button button-ghost button-sm">
              <span>Site público</span>
              <ExternalLink className="site-icon-sm" aria-hidden="true" focusable="false" />
            </Link>
          </div>
        </div>

        <main id="painel-conteudo-principal" className="app-main" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (≤ 900px, hidden while drawer is open) */}
      {!hasOverlayOpen && mobileItems.length > 0 && (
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

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        groups={navigationGroups}
        canSearchPatients={canSearchPatients}
        canCreatePatient={canCreatePatient}
        canQuickSchedule={canQuickSchedule}
        canQuickContent={canQuickContent}
      />
      <PanelToaster />
    </MotionConfig>
  );
}
