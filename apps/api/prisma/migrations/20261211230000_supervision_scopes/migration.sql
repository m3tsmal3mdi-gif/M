-- CreateEnum
CREATE TYPE "ScopeKind" AS ENUM ('stage', 'year', 'department');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'supervision_scope_added';
ALTER TYPE "AuditAction" ADD VALUE 'supervision_scope_removed';

-- CreateTable
CREATE TABLE "supervision_scopes" (
    "id" UUID NOT NULL,
    "supervisor_id" UUID NOT NULL,
    "kind" "ScopeKind" NOT NULL,
    "stage_id" UUID,
    "year_id" UUID,
    "department_id" UUID,
    "given_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supervision_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "supervision_scopes_supervisor_id_idx" ON "supervision_scopes"("supervisor_id");

-- CreateIndex
CREATE UNIQUE INDEX "supervision_scopes_supervisor_id_stage_id_key" ON "supervision_scopes"("supervisor_id", "stage_id");

-- CreateIndex
CREATE UNIQUE INDEX "supervision_scopes_supervisor_id_year_id_key" ON "supervision_scopes"("supervisor_id", "year_id");

-- CreateIndex
CREATE UNIQUE INDEX "supervision_scopes_supervisor_id_department_id_key" ON "supervision_scopes"("supervisor_id", "department_id");

-- AddForeignKey
ALTER TABLE "supervision_scopes" ADD CONSTRAINT "supervision_scopes_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supervision_scopes" ADD CONSTRAINT "supervision_scopes_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "academic_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supervision_scopes" ADD CONSTRAINT "supervision_scopes_year_id_fkey" FOREIGN KEY ("year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supervision_scopes" ADD CONSTRAINT "supervision_scopes_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supervision_scopes" ADD CONSTRAINT "supervision_scopes_given_by_id_fkey" FOREIGN KEY ("given_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Exactly one target, matching the kind (D-031).
ALTER TABLE "supervision_scopes" ADD CONSTRAINT "supervision_scopes_one_target" CHECK (
  ("kind" = 'stage' AND "stage_id" IS NOT NULL AND "year_id" IS NULL AND "department_id" IS NULL) OR
  ("kind" = 'year' AND "year_id" IS NOT NULL AND "stage_id" IS NULL AND "department_id" IS NULL) OR
  ("kind" = 'department' AND "department_id" IS NOT NULL AND "stage_id" IS NULL AND "year_id" IS NULL)
);
