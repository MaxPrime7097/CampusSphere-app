-- Sphera Workspace 360: Subject lifecycle, deterministic insights cache, and subject-scoped persistent chat threads.

ALTER TABLE "study_subjects"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'actif',
  ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "insights_cache" JSONB,
  ADD COLUMN IF NOT EXISTS "insights_computed_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "study_subjects_owner_id_status_idx"
  ON "study_subjects"("owner_id", "status");

ALTER TABLE "sphera_chat_threads"
  ADD COLUMN IF NOT EXISTS "subject_id" INTEGER;

CREATE INDEX IF NOT EXISTS "sphera_chat_threads_subject_id_idx"
  ON "sphera_chat_threads"("subject_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sphera_chat_threads_subject_id_fkey'
  ) THEN
    ALTER TABLE "sphera_chat_threads"
      ADD CONSTRAINT "sphera_chat_threads_subject_id_fkey"
      FOREIGN KEY ("subject_id") REFERENCES "study_subjects"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
