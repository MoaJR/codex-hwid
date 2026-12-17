import type { Metadata } from "next";
import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { requirePermissionPage } from "@/server/auth/guards";
import { PERMISSIONS } from "@/modules/access/policy.mjs";
import { listEditorialArticles } from "@/modules/content/editorial-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { EditorialTableWorkspace } from "@/components/editorial/editorial-table-workspace";
import type { ArticleStatusName } from "@/modules/content/workflow.mjs";

export const metadata: Metadata = {
  title: "Conteúdos editoriais",
};

const VALID_STATUSES = new Set(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]);

export default async function PainelConteudosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePermissionPage(PERMISSIONS.CONTENT_WRITE);

  const params = await searchParams;
  const rawStatus = (params.status ?? "").trim().toUpperCase();
  const initialStatus = (VALID_STATUSES.has(rawStatus) ? rawStatus : "ALL") as
    | "ALL"
    | ArticleStatusName;

  const articles = await listEditorialArticles(null);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Conteúdo e presença"
        title="Conteúdos educativos"
        description="Gerencie rascunhos estruturados, conduza a revisão clínica e acompanhe os artigos publicados no blog institucional."
        actions={
          <Link href="/painel/conteudos/novo" className="button">
            <FilePlus2 className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>+ Novo rascunho</span>
          </Link>
        }
      />

      <EditorialTableWorkspace
        initialArticles={articles}
        initialStatus={initialStatus}
      />
    </>
  );
}
