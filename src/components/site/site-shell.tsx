"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOCTOR_CONFIG } from "@/config/doctor";

const PUBLIC_NAV_ITEMS = [
  { href: "/", label: "Início" },
  { href: "/sobre", label: "Sobre" },
  { href: "/tratamentos", label: "Tratamentos" },
  { href: "/consulta-online", label: "Consulta online" },
  { href: "/blog", label: "Conteúdos" },
  { href: "/contato", label: "Contato" },
] as const;

function isRouteCurrent(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const firstDrawerLinkRef = useRef<HTMLAnchorElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstDrawerLinkRef.current?.focus();

    const getFocusableElements = (): HTMLElement[] => {
      const container = drawerRef.current;
      if (!container) return [];
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        triggerRef.current?.focus();
        return;
      }

      if (event.key === "Tab") {
        const focusables = getFocusableElements();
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

    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(min-width: 980px)")
        : null;

    if (mediaQuery?.matches) {
      setDrawerOpen(false);
    }

    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    mediaQuery?.addEventListener("change", handleMediaChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      mediaQuery?.removeEventListener("change", handleMediaChange);
    };
  }, [drawerOpen]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="site-wrapper">
      <a
        href="#conteudo-principal"
        className="skip-link"
        {...(drawerOpen ? ({ inert: true } as React.AnchorHTMLAttributes<HTMLAnchorElement>) : {})}
      >
        Pular para o conteúdo principal
      </a>

      <header
        className="site-header"
        {...(drawerOpen ? ({ inert: true } as React.HTMLAttributes<HTMLElement>) : {})}
      >
        <div className="container site-header-inner">
          <Link href="/" className="site-brand-link" aria-label="Dr. Douglas Vaz — Página inicial">
            <Image
              src={DOCTOR_CONFIG.brandAssets.fullLogo.src}
              alt={DOCTOR_CONFIG.brandAssets.fullLogo.alt}
              width={DOCTOR_CONFIG.brandAssets.fullLogo.width}
              height={DOCTOR_CONFIG.brandAssets.fullLogo.height}
              className="site-brand-logo-full"
              priority
            />
            <Image
              src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
              alt=""
              aria-hidden="true"
              width={DOCTOR_CONFIG.brandAssets.iconLogo.width}
              height={DOCTOR_CONFIG.brandAssets.iconLogo.height}
              className="site-brand-logo-icon"
              priority
            />
            <span className="site-brand-compact-text" aria-hidden="true">
              {DOCTOR_CONFIG.shortName}
            </span>
          </Link>

          <nav className="site-nav-desktop" aria-label="Navegação institucional">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const current = isRouteCurrent(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="site-nav-link"
                  aria-current={current ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="site-header-actions">
            <Link
              href="/login"
              className="button button-secondary"
              aria-current={pathname === "/login" ? "page" : undefined}
            >
              Área autenticada
            </Link>
            <Link
              href="/agendar"
              className="button"
              aria-current={pathname === "/agendar" ? "page" : undefined}
            >
              Agendamento
            </Link>
          </div>

          <button
            ref={triggerRef}
            type="button"
            className="site-menu-toggle"
            aria-expanded={drawerOpen}
            aria-controls="menu-institucional-mobile"
            onClick={() => setDrawerOpen((prev) => !prev)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
            <span>Menu</span>
          </button>
        </div>
      </header>

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
          <div
            ref={drawerRef}
            id="menu-institucional-mobile"
            role="dialog"
            aria-modal="true"
            aria-label="Menu institucional"
            className="site-mobile-drawer"
          >
            <div className="site-mobile-drawer-header">
              <strong style={{ color: "var(--brand-deep)" }}>{DOCTOR_CONFIG.name}</strong>
              <button
                type="button"
                className="button button-secondary"
                onClick={closeDrawer}
                aria-label="Fechar menu institucional"
              >
                Fechar
              </button>
            </div>

            <nav aria-label="Navegação institucional móvel">
              <ul className="site-mobile-nav-list">
                {PUBLIC_NAV_ITEMS.map((item, index) => {
                  const current = isRouteCurrent(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        ref={index === 0 ? firstDrawerLinkRef : undefined}
                        href={item.href}
                        className="site-mobile-nav-link"
                        aria-current={current ? "page" : undefined}
                      >
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", marginTop: "auto" }}>
              <Link href="/agendar" className="button">
                Agendamento
              </Link>
              <Link href="/login" className="button button-secondary">
                Entrar na área autenticada
              </Link>
            </div>
          </div>
        </>
      )}

      <div
        className="site-main"
        {...(drawerOpen ? ({ inert: true } as React.HTMLAttributes<HTMLDivElement>) : {})}
      >
        <main id="conteudo-principal" tabIndex={-1}>
          {children}
        </main>

        <footer className="site-footer">
          <div className="container">
            <div className="site-footer-grid">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                  <div className="app-brand-mark">
                    <Image
                      src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                      alt=""
                      aria-hidden="true"
                      width={28}
                      height={34}
                      style={{ width: "26px", height: "auto" }}
                    />
                  </div>
                  <div>
                    <strong style={{ color: "var(--color-on-brand)", display: "block" }}>
                      {DOCTOR_CONFIG.name}
                    </strong>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--color-sidebar-muted)" }}>
                      {DOCTOR_CONFIG.specialtyLabel}
                    </span>
                  </div>
                </div>
                <p>
                  Cuidado psiquiátrico individualizado, pautado por escuta atenta, rigor científico
                  e respeito à singularidade de cada paciente.
                </p>
              </div>

              <div>
                <h2>Navegação</h2>
                <ul className="site-footer-links">
                  <li>
                    <Link href="/sobre" className="site-footer-link">
                      Apresentação profissional
                    </Link>
                  </li>
                  <li>
                    <Link href="/tratamentos" className="site-footer-link">
                      Áreas de acompanhamento
                    </Link>
                  </li>
                  <li>
                    <Link href="/consulta-online" className="site-footer-link">
                      Consulta online
                    </Link>
                  </li>
                  <li>
                    <Link href="/blog" className="site-footer-link">
                      Conteúdos educativos
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h2>Acesso e transparência</h2>
                <ul className="site-footer-links">
                  <li>
                    <Link href="/agendar" className="site-footer-link">
                      Orientações de agendamento
                    </Link>
                  </li>
                  <li>
                    <Link href="/login" className="site-footer-link">
                      Painel e portal autenticados
                    </Link>
                  </li>
                  <li>
                    <Link href="/contato" className="site-footer-link">
                      Contato e orientações de urgência
                    </Link>
                  </li>
                  <li>
                    <Link href="/privacidade" className="site-footer-link">
                      Privacidade e proteção de dados
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <div className="site-footer-bottom">
              <p>
                Os conteúdos publicados neste site têm caráter exclusivamente educativo e não
                substituem avaliação médica presencial ou por telemedicina.
              </p>
              <p>
                Em situações de urgência ou risco imediato, procure pronto-atendimento médico ou
                entre em contato com o SAMU (192).
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
