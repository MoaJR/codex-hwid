import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { InitialSetupForm } from "@/components/auth/initial-setup-form";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { getVerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { getInitialSetupStatus } from "@/modules/account/provisioning";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ativação inicial do titular",
  description:
    "Ativação única e protegida da conta unificada de médico e administrador do consultório Dr. Douglas Vaz.",
};

export default async function PrimeiroAcessoPage() {
  const actor = await getVerifiedActor();
  if (actor && canAccess(actor, PERMISSIONS.PANEL_ACCESS)) {
    redirect("/painel");
  }

  const status = await getInitialSetupStatus();

  return (
    <PublicSiteShell>
      <section className="auth-section">
        <div className="container">
          <div className="auth-card" style={{ maxWidth: "540px" }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "var(--space-3)",
              }}
            >
              <span className="auth-brand-badge" aria-hidden="true">
                <Image
                  src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                  alt=""
                  aria-hidden="true"
                  width={40}
                  height={48}
                  style={{ width: "32px", height: "auto" }}
                />
              </span>
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Configuração única de ambiente
              </span>
              <h1 style={{ fontSize: "var(--text-xl)" }}>
                Ativação da conta titular ({DOCTOR_CONFIG.name})
              </h1>
              <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
                Criação única da conta unificada de médico e administrador, protegida pela chave
                privada do servidor e bloqueada automaticamente após o primeiro uso.
              </p>
            </div>

            {!status.authReady || !status.secretConfigured ? (
              <div className="context-notice" role="status">
                <strong style={{ color: "var(--brand-deep)" }}>
                  Ambiente aguardando configuração de autenticação
                </strong>
                <p className="muted">
                  Verifique se <code>AUTH_ENABLED=true</code>, <code>DATABASE_URL</code>,{" "}
                  <code>BETTER_AUTH_URL</code> e <code>BETTER_AUTH_SECRET</code> estão definidos no
                  servidor antes de realizar a ativação inicial.
                </p>
              </div>
            ) : !status.setupNeeded ? (
              <div className="form-stack" role="status">
                <div className="context-notice">
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Ativação inicial já concluída
                  </strong>
                  <p className="muted">
                    O consultório já possui conta titular provisionada. Por segurança, esta etapa
                    inicial permanece encerrada e novos acessos de secretaria ou pacientes são
                    gerenciados dentro do Painel profissional.
                  </p>
                </div>
                <Link href="/login" className="button" style={{ width: "100%", textAlign: "center" }}>
                  Ir para a tela de login
                </Link>
              </div>
            ) : (
              <InitialSetupForm usesDedicatedToken={status.usesDedicatedToken} />
            )}
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
