import Link from "next/link";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { SiteIcon } from "@/components/site/site-icons";

export default function NotFoundPage() {
  return (
    <PublicSiteShell>
      <section className="section">
        <div className="container">
          <div className="panel" style={{ maxWidth: "600px", display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-lg">
                <SiteIcon name="compass" className="site-icon-lg" />
              </span>
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Erro 404
              </span>
            </div>
            <h1>Página não encontrada</h1>
            <p style={{ color: "var(--color-ink-secondary)" }}>
              O endereço acessado não existe, foi movido ou não está disponível publicamente.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <Link href="/" className="button">
                <SiteIcon name="arrow-left" className="site-icon-sm" />
                <span>Voltar ao início</span>
              </Link>
              <Link href="/blog" className="button button-secondary">
                <SiteIcon name="book" className="site-icon-sm" />
                <span>Ver conteúdos educativos</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
