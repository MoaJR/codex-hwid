import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requirePermissionPage } from "@/server/auth/guards";
import { PERMISSIONS } from "@/modules/access/policy.mjs";
import { getAdminInstitutionalSettings } from "@/modules/settings/settings-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { InstitutionalSettingsForm } from "@/components/admin/institutional-settings-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Configurações institucionais",
};

export default async function PainelConfiguracoesInstitucionaisPage() {
  const actor = await requirePermissionPage(PERMISSIONS.SETTINGS_MANAGE);
  const settings = await getAdminInstitutionalSettings(actor);

  if (!settings) {
    return null;
  }

  return (
    <>
      <DashboardPageHeader
        eyebrow="Gestão institucional"
        title="Configurações institucionais do site"
        description="Preencha os registros profissionais, canais de atendimento, canal oficial LGPD e defina a titulação exibida nas páginas públicas."
        actions={
          <div className="action-cluster">
            <Link href="/sobre" className="button button-secondary button-sm">
              <span>Ver página Sobre</span>
              <ExternalLink className="site-icon-sm" aria-hidden="true" focusable="false" />
            </Link>
            <Link href="/privacidade" className="button button-ghost button-sm">
              <span>Ver Privacidade</span>
              <ExternalLink className="site-icon-sm" aria-hidden="true" focusable="false" />
            </Link>
          </div>
        }
      />

      <AdminSubnav
        active="settings"
        completedCount={settings.completion.completedCount}
        totalCount={settings.completion.totalCount}
      />

      <InstitutionalSettingsForm initialSettings={settings} />
    </>
  );
}
