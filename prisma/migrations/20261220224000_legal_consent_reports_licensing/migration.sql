-- AlterTable
ALTER TABLE "user"
  ADD COLUMN "terms_accepted_at" TIMESTAMPTZ(6),
  ADD COLUMN "terms_version" TEXT,
  ADD COLUMN "age_confirmed_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "consent_records" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "policy_version" TEXT NOT NULL,
  "granted" BOOLEAN NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consent_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "idx_consent_records_user" ON "consent_records"("user_id");

-- AlterTable
ALTER TABLE "projects"
  ADD COLUMN "license" TEXT NOT NULL DEFAULT 'ALL_RIGHTS_RESERVED',
  ADD COLUMN "forked_from_id" TEXT,
  ADD COLUMN "forked_from_owner_name" TEXT;

-- CreateTable
CREATE TABLE "content_reports" (
  "id" TEXT NOT NULL,
  "project_id" TEXT NOT NULL,
  "reporter_id" TEXT,
  "reason" TEXT NOT NULL,
  "details" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ(6),
  "resolved_by" TEXT,

  CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_content_reports_status" ON "content_reports"("status");

-- CreateIndex
CREATE INDEX "idx_content_reports_project" ON "content_reports"("project_id");
