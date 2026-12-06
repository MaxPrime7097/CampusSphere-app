-- Allow Impact Partners to create and manage tasks in spheres they own
ALTER TABLE "tasks"
  ALTER COLUMN "created_by_id" DROP NOT NULL;

ALTER TABLE "tasks"
  ADD COLUMN IF NOT EXISTS "partner_id" INTEGER;

CREATE INDEX IF NOT EXISTS "tasks_partner_id_idx"
  ON "tasks"("partner_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tasks_partner_id_fkey'
  ) THEN
    ALTER TABLE "tasks"
      ADD CONSTRAINT "tasks_partner_id_fkey"
      FOREIGN KEY ("partner_id") REFERENCES "impact_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
