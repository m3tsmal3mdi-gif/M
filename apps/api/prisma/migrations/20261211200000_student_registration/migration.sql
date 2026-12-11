-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('male', 'female');
-- CreateEnum
CREATE TYPE "RegistrationMethod" AS ENUM ('google', 'password');
-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('pending', 'accepted', 'rejected');
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.
ALTER TYPE "AuditAction" ADD VALUE 'student_registered';
ALTER TYPE "AuditAction" ADD VALUE 'registration_accepted';
ALTER TYPE "AuditAction" ADD VALUE 'registration_rejected';
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "password_hash" VARCHAR(255);
-- CreateTable
CREATE TABLE "student_registrations" (
    "user_id" UUID NOT NULL,
    "method" "RegistrationMethod" NOT NULL,
    "full_name" VARCHAR(200) NOT NULL,
    "birth_date" DATE NOT NULL,
    "gender" "Gender" NOT NULL,
    "nationality" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(16) NOT NULL,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    CONSTRAINT "student_registrations_pkey" PRIMARY KEY ("user_id")
);
-- CreateIndex
CREATE INDEX "student_registrations_status_created_at_idx" ON "student_registrations"("status", "created_at");
-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
