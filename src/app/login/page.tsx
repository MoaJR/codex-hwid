import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { LoginForm } from "@/components/auth/login-form";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { getAuthEnvironmentStatus } from "@/server/auth/config";
import { getVerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { getInitialSetupStatus } from "@/modules/account/provisioning";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acesso autenticado",
  description:
    "Acesso exclusivo ao Painel profissional e ao Portal do paciente do consultório Dr. Douglas Vaz.",
};

export default async function LoginPage() {
  const actor = await getVerifiedActor();
  if (actor && canAccess(actor, PERMISSIONS.PANEL_ACCESS)) {
    redirect("/painel");
  }

  const authEnv = getAuthEnvironmentStatus();
  const setupStatus = authEnv.ready ? await getInitialSetupStatus() : null;

  return (
    <PublicSiteShell>
      <section className="auth-section">
        <div className="container">
          <div className="auth-card">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--space-3)" }}>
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
                Acesso restrito
              </span>
              <h1 style={{ fontSize: "var(--text-xl)" }}>Entrar na sua conta</h1>
              <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
                Acesso único para o Painel profissional (equipe autorizada) e para o Portal do
                paciente (contas previamente cadastradas).
              </p>
            </div>

            {setupStatus?.setupNeeded && (
              <div className="context-notice" role="status">
                <strong style={{ color: "var(--brand-deep)" }}>
                  Primeiro acesso do consultório pendente
                </strong>
                <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
                  Nenhuma conta foi ativada neste banco ainda. Conclua a{" "}
                  <Link href="/primeiro-acesso">
                    ativação única protegida do Dr. Douglas Vaz
                  </Link>{" "}
                  para liberar o Painel profissional.
                </p>
              </div>
            )}

            {authEnv.ready ? (
              <LoginForm />
            ) : (
              <div className="context-notice" role="status">
                <strong style={{ color: "var(--brand-deep)" }}>
                  Autenticação desabilitada neste ambiente
                </strong>
                <p className="muted">
                  O acesso autenticado aguarda ativação de ambiente e conexão com o banco de dados.
                  As páginas institucionais e educativas permanecem disponíveis normalmente.
                </p>
              </div>
            )}

            <div
              style={{
                paddingTop: "var(--space-4)",
                borderTop: "1px solid var(--color-border)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2)",
              }}
            >
              <p className="muted">
                Não há cadastro público automático. Caso ainda não possua acesso, consulte as{" "}
                <Link href="/agendar">orientações de primeiro atendimento</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
