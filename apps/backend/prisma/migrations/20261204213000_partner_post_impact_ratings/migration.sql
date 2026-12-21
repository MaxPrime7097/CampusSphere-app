-- Allow Impact Partners to rate post impact alongside students
ALTER TABLE "post_impact_ratings"
  ALTER COLUMN "user_id" DROP NOT NULL;

ALTER TABLE "post_impact_ratings"
  ADD COLUMN IF NOT EXISTS "partner_id" INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS "post_impact_ratings_post_id_partner_id_key"
  ON "post_impact_ratings"("post_id", "partner_id");

CREATE INDEX IF NOT EXISTS "post_impact_ratings_partner_id_idx"
  ON "post_impact_ratings"("partner_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'post_impact_ratings_partner_id_fkey'
  ) THEN
    ALTER TABLE "post_impact_ratings"
      ADD CONSTRAINT "post_impact_ratings_partner_id_fkey"
      FOREIGN KEY ("partner_id") REFERENCES "impact_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
