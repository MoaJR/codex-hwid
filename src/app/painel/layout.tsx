import React from "react";
import { redirect } from "next/navigation";
import { requirePanelPage } from "@/server/auth/guards";
import { AppShell } from "@/components/dashboard/app-shell";
import { getNavigationBadges } from "@/modules/account/overview-summary";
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

  const [navigationGroups, mobileNav, navBadges] = await Promise.all([
    Promise.resolve(navigationForRoles(actor.roles)),
    Promise.resolve(mobileNavigationForRoles(actor.roles)),
    getNavigationBadges(actor),
  ]);

  return (
    <AppShell
      userName={actor.name}
      roles={actor.roles}
      profile={profile}
      navigationGroups={navigationGroups}
      mobileItems={mobileNav.items}
      mobileHasMore={mobileNav.hasMore}
      navBadges={navBadges}
    >
      {children}
    </AppShell>
  );
}
