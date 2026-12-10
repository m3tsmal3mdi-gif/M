import type { Prisma } from "@prisma/client";

/**
 * Key of the PostgreSQL advisory lock that serialises role changes: grants, revocations and the
 * initial owner. Two owners revoking each other at the same moment cannot leave the system
 * without an owner, and two server instances starting together cannot both grant the first owner.
 */
const ROLE_CHANGE_LOCK = 0x5_10_05;

/** Takes the role-change lock until the end of the transaction. */
export async function lockRoleChanges(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ROLE_CHANGE_LOCK})`;
}
