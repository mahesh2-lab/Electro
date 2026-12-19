CREATE TABLE "beta_settings" (
  "user_id" TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enabled" BOOLEAN NOT NULL,
  "options" TEXT[] NOT NULL
);
