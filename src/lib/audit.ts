import "server-only";

import { db } from "./db";
import { auditEvents } from "./db/schema";

export async function recordAudit(actorEmail: string, action: string, target: string, details?: string): Promise<void> {
  await db.insert(auditEvents).values({ actorEmail, action, target, details: details ?? null });
}
