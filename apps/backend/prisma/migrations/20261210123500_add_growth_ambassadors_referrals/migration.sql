-- Option B: Growth, Campus Ambassadors, Viral Referral Attribution & Bonus Generations

CREATE TABLE IF NOT EXISTS "ambassadors" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campus" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "channel" TEXT NOT NULL DEFAULT 'tiktok',
    "handle" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "user_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ambassadors_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ambassadors_code_key" ON "ambassadors"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "ambassadors_user_id_key" ON "ambassadors"("user_id");
CREATE INDEX IF NOT EXISTS "ambassadors_is_active_idx" ON "ambassadors"("is_active");
CREATE INDEX IF NOT EXISTS "ambassadors_channel_idx" ON "ambassadors"("channel");

ALTER TABLE "users"
    ADD COLUMN IF NOT EXISTS "referral_code" TEXT,
    ADD COLUMN IF NOT EXISTS "referred_by_user_id" INTEGER,
    ADD COLUMN IF NOT EXISTS "ambassador_id" INTEGER,
    ADD COLUMN IF NOT EXISTS "bonus_generations" DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "utm_source" TEXT,
    ADD COLUMN IF NOT EXISTS "utm_medium" TEXT,
    ADD COLUMN IF NOT EXISTS "utm_campaign" TEXT,
    ADD COLUMN IF NOT EXISTS "signup_platform" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "users_referral_code_key" ON "users"("referral_code");
CREATE INDEX IF NOT EXISTS "users_referred_by_user_id_idx" ON "users"("referred_by_user_id");
CREATE INDEX IF NOT EXISTS "users_ambassador_id_idx" ON "users"("ambassador_id");

DO $$ BEGIN
    ALTER TABLE "ambassadors"
        ADD CONSTRAINT "ambassadors_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "users"
        ADD CONSTRAINT "users_referred_by_user_id_fkey"
        FOREIGN KEY ("referred_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "users"
        ADD CONSTRAINT "users_ambassador_id_fkey"
        FOREIGN KEY ("ambassador_id") REFERENCES "ambassadors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "referral_rewards" (
    "id" SERIAL NOT NULL,
    "referrer_user_id" INTEGER NOT NULL,
    "invitee_user_id" INTEGER NOT NULL,
    "bonus_amount" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "status" TEXT NOT NULL DEFAULT 'GRANTED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_rewards_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "referral_rewards_invitee_user_id_key" ON "referral_rewards"("invitee_user_id");
CREATE INDEX IF NOT EXISTS "referral_rewards_referrer_user_id_created_at_idx" ON "referral_rewards"("referrer_user_id", "created_at");

DO $$ BEGIN
    ALTER TABLE "referral_rewards"
        ADD CONSTRAINT "referral_rewards_referrer_user_id_fkey"
        FOREIGN KEY ("referrer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "referral_rewards"
        ADD CONSTRAINT "referral_rewards_invitee_user_id_fkey"
        FOREIGN KEY ("invitee_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "acquisition_events" (
    "id" SERIAL NOT NULL,
    "event_type" TEXT NOT NULL,
    "ref_code" TEXT,
    "ambassador_id" INTEGER,
    "user_id" INTEGER,
    "session_hash" TEXT,
    "utm_source" TEXT,
    "utm_medium" TEXT,
    "utm_campaign" TEXT,
    "platform" TEXT,
    "path" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "acquisition_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "acquisition_events_event_type_created_at_idx" ON "acquisition_events"("event_type", "created_at");
CREATE INDEX IF NOT EXISTS "acquisition_events_ambassador_id_event_type_idx" ON "acquisition_events"("ambassador_id", "event_type");
CREATE INDEX IF NOT EXISTS "acquisition_events_ref_code_event_type_idx" ON "acquisition_events"("ref_code", "event_type");
CREATE INDEX IF NOT EXISTS "acquisition_events_user_id_event_type_idx" ON "acquisition_events"("user_id", "event_type");

DO $$ BEGIN
    ALTER TABLE "acquisition_events"
        ADD CONSTRAINT "acquisition_events_ambassador_id_fkey"
        FOREIGN KEY ("ambassador_id") REFERENCES "ambassadors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
