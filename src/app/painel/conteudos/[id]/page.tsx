import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/server/auth/guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { getEditorialArticleById } from "@/modules/content/editorial-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ArticleEditorForm } from "@/components/editorial/article-editor-form";

export const metadata: Metadata = {
  title: "Gerenciar artigo editorial",
};

export default async function EditarConteudoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePermissionPage(PERMISSIONS.CONTENT_WRITE);
  const { id } = await params;

  const article = await getEditorialArticleById(id);
  if (!article) {
    notFound();
  }

  const canPublish = canAccess(actor, PERMISSIONS.CONTENT_PUBLISH);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Editor e revisão clínica"
        title={article.title}
        description="Edite os blocos estruturados enquanto o artigo estiver em rascunho ou conduza as transições do fluxo editorial."
        actions={
          <Link href="/painel/conteudos" className="button button-secondary">
            ← Todos os conteúdos
          </Link>
        }
      />

      <ArticleEditorForm
        mode="edit"
        initialArticle={article}
        canPublish={canPublish}
      />
    </>
  );
}
