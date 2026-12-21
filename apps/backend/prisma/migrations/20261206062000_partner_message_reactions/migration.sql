-- Allow Impact Partners to react to messages in conversations they belong to
ALTER TABLE "message_reactions"
  ALTER COLUMN "user_id" DROP NOT NULL;

ALTER TABLE "message_reactions"
  ADD COLUMN IF NOT EXISTS "partner_id" INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS "message_reactions_message_id_partner_id_key"
  ON "message_reactions"("message_id", "partner_id");

CREATE INDEX IF NOT EXISTS "message_reactions_partner_id_idx"
  ON "message_reactions"("partner_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'message_reactions_partner_id_fkey'
  ) THEN
    ALTER TABLE "message_reactions"
      ADD CONSTRAINT "message_reactions_partner_id_fkey"
      FOREIGN KEY ("partner_id") REFERENCES "impact_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
