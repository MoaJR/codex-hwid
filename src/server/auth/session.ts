import "server-only";
import { headers } from "next/headers";
import { getAuth } from "@/server/auth/config";
import { getPrisma } from "@/server/db/client";
import { normalizeRoles } from "@/modules/access/policy.mjs";

export interface VerifiedActor {
  userId: string;
  sessionId: string;
  email: string;
  name: string;
  roles: string[];
}

/**
 * Resolves the authenticated actor and persisted roles from the server database.
 * Never trusts client-supplied userId or role claims.
 */
export async function getVerifiedActor(requestHeaders?: Headers): Promise<VerifiedActor | null> {
  const auth = getAuth();
  if (!auth) {
    return null;
  }

  try {
    const hdrs = requestHeaders ?? (await headers());
    const sessionResult = await auth.api.getSession({
      headers: hdrs,
    });

    if (!sessionResult?.session?.id || !sessionResult?.user?.id) {
      return null;
    }

    const prisma = getPrisma();
    const userRecord = await prisma.user.findUnique({
      where: { id: sessionResult.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        roles: {
          select: {
            role: true,
          },
        },
      },
    });

    if (!userRecord) {
      return null;
    }

    const roles = normalizeRoles(userRecord.roles.map((r) => r.role));
    return {
      userId: userRecord.id,
      sessionId: sessionResult.session.id,
      email: userRecord.email,
      name: userRecord.name,
      roles,
    };
  } catch {
    return null;
  }
}
