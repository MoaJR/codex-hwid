import type { Metadata } from "next";
import Link from "next/link";
import { requirePermissionPage } from "@/server/auth/guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ArticleEditorForm } from "@/components/editorial/article-editor-form";

export const metadata: Metadata = {
  title: "Novo rascunho editorial",
};

export default async function NovoConteudoPage() {
  const actor = await requirePermissionPage(PERMISSIONS.CONTENT_WRITE);
  const canPublish = canAccess(actor, PERMISSIONS.CONTENT_PUBLISH);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Conteúdo e presença"
        title="Novo rascunho educativo"
        description="Todo artigo inicia como rascunho estruturado e permanece invisível ao público até aprovação e publicação clínica."
        actions={
          <Link href="/painel/conteudos" className="button button-secondary">
            ← Voltar para conteúdos
          </Link>
        }
      />

      <ArticleEditorForm mode="create" canPublish={canPublish} />
    </>
  );
}
