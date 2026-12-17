import React from "react";
import { SiteShell } from "@/components/site/site-shell";
import { getPublicInstitutionalSettings } from "@/modules/settings/settings-store";

export async function PublicSiteShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const institutional = await getPublicInstitutionalSettings();

  return (
    <SiteShell
      specialtyLabel={institutional.titleLabel}
      footerBio={institutional.footerBio}
    >
      {children}
    </SiteShell>
  );
}
