import "server-only";
import { redirect } from "next/navigation";
import { getVerifiedActor, type VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";

/**
 * Requires an authenticated user with at least one valid persisted role.
 * Anonymous users or accounts without roles are redirected to /login.
 */
export async function requirePanelPage(): Promise<VerifiedActor> {
  const actor = await getVerifiedActor();
  if (!actor || !canAccess(actor, PERMISSIONS.PANEL_ACCESS)) {
    redirect("/login");
  }
  return actor;
}

/**
 * Requires self-account access for /painel/conta.
 */
export async function requireAccountPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (!canAccess(actor, PERMISSIONS.ACCOUNT_SELF, { targetUserId: actor.userId })) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires a specific permission; returns to /painel without revealing protected modules
 * when the user is authenticated but lacks the grant (per docs/SECURITY.md).
 */
export async function requirePermissionPage(
  permission: string,
  scope?: Record<string, unknown>
): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (!canAccess(actor, permission, scope)) {
    redirect("/painel");
  }
  return actor;
}
