-- Sphera Live V2.0 (Pack Rentrée): modes (CLASSIC, SPRINT_60S, SURVIVAL),
-- async challenges (48h), Sphera v3.0 source links, guestToken anti-collision,
-- streak, lives, and completion tracking.

ALTER TABLE "quiz_live_sessions"
  ADD COLUMN IF NOT EXISTS "mode" TEXT NOT NULL DEFAULT 'CLASSIC',
  ADD COLUMN IF NOT EXISTS "delivery_mode" TEXT NOT NULL DEFAULT 'LIVE',
  ADD COLUMN IF NOT EXISTS "expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "source_session_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "source_subject_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "config" JSONB;

ALTER TABLE "quiz_live_participants"
  ADD COLUMN IF NOT EXISTS "guest_token" TEXT,
  ADD COLUMN IF NOT EXISTS "streak" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lives" INTEGER,
  ADD COLUMN IF NOT EXISTS "completed_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "quiz_live_participants_session_id_guest_token_key"
  ON "quiz_live_participants"("session_id", "guest_token");
