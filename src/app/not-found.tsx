import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";

export default function NotFoundPage() {
  return (
    <SiteShell>
      <section className="section">
        <div className="container">
          <div className="panel" style={{ maxWidth: "600px", display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <span className="eyebrow">Erro 404</span>
            <h1>Página não encontrada</h1>
            <p style={{ color: "var(--color-ink-secondary)" }}>
              O endereço acessado não existe, foi movido ou não está disponível publicamente.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <Link href="/" className="button">
                Voltar ao início
              </Link>
              <Link href="/blog" className="button button-secondary">
                Ver conteúdos educativos
              </Link>
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
