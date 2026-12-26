-- Sphera Phase 4: Proactive Companion Initiatives (Layer 3 Memory) & Opt-in Auto-Preparation

ALTER TABLE "sphera_preferences"
  ADD COLUMN IF NOT EXISTS "proactive_prep_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "proactive_prep_weekly_cap" INTEGER NOT NULL DEFAULT 2;

CREATE TABLE IF NOT EXISTS "agent_initiatives" (
  "id" SERIAL NOT NULL,
  "user_id" INTEGER NOT NULL,
  "subject_id" INTEGER,
  "session_id" INTEGER,
  "annale_id" INTEGER,
  "task_id" INTEGER,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "cta_label" TEXT NOT NULL,
  "target_url" TEXT,
  "action_payload" JSONB,
  "dedup_key" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "acted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "agent_initiatives_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_initiatives_user_id_fkey'
  ) THEN
    ALTER TABLE "agent_initiatives"
      ADD CONSTRAINT "agent_initiatives_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "agent_initiatives_user_id_dedup_key_key"
  ON "agent_initiatives"("user_id", "dedup_key");

CREATE INDEX IF NOT EXISTS "agent_initiatives_user_id_status_expires_at_idx"
  ON "agent_initiatives"("user_id", "status", "expires_at");

CREATE INDEX IF NOT EXISTS "agent_initiatives_user_id_created_at_idx"
  ON "agent_initiatives"("user_id", "created_at");
