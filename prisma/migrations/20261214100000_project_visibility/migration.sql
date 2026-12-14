ALTER TABLE "projects"
  ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'PRIVATE',
  ADD COLUMN "published_at" TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS "idx_projects_visibility_updated"
  ON "projects" ("visibility", "updated_at" DESC);
