import React from "react";
import { redirect } from "next/navigation";
import { requirePanelPage } from "@/server/auth/guards";
import { AppShell } from "@/components/dashboard/app-shell";
import {
  mobileNavigationForRoles,
  navigationForRoles,
  profileForRoles,
} from "@/modules/account/panel-access.mjs";

export const dynamic = "force-dynamic";

export default async function PainelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requirePanelPage();
  const profile = profileForRoles(actor.roles);

  if (!profile) {
    redirect("/login");
  }

  const navigationGroups = navigationForRoles(actor.roles);
  const mobileNav = mobileNavigationForRoles(actor.roles);

  return (
    <AppShell
      userName={actor.name}
      roles={actor.roles}
      profile={profile}
      navigationGroups={navigationGroups}
      mobileItems={mobileNav.items}
      mobileHasMore={mobileNav.hasMore}
    >
      {children}
    </AppShell>
  );
}
