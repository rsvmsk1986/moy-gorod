import { PrismaClient } from "@prisma/client";

export const db = new PrismaClient();

export async function audit(actorId: string | null, action: string, entity: string, entityId: string | number, data?: unknown) {
  await db.auditLog.create({
    data: { actorId, action, entity, entityId: String(entityId), data: data === undefined ? undefined : (data as object) },
  });
}
