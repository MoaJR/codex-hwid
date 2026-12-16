import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";

export interface AuditEventInput {
  action: string;
  outcome?: "ALLOWED" | "DENIED" | "FAILED";
  source: string;
  actorUserId?: string | null;
  subjectUserId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
}

/**
 * Persists minimal, sanitized audit metadata without PII, clinical content,
 * tokens, IP addresses, user-agents, or HTTP payloads.
 */
export async function recordAuditEvent(
  db: PrismaClient | Prisma.TransactionClient,
  input: AuditEventInput
): Promise<void> {
  await db.auditEvent.create({
    data: {
      action: input.action,
      outcome: input.outcome ?? "ALLOWED",
      source: input.source,
      actorUserId: input.actorUserId ?? null,
      subjectUserId: input.subjectUserId ?? null,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
    },
  });
}
