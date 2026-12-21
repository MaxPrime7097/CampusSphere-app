-- Add PushDevice table (Web Push VAPID + Android/iOS FCM) and Sphera notification preferences

CREATE TYPE "PushPlatform" AS ENUM ('WEB', 'ANDROID', 'IOS');
CREATE TYPE "PushApp" AS ENUM ('SPHERA', 'CAMPUS');

ALTER TABLE "notification_settings"
  ADD COLUMN IF NOT EXISTS "sphera_study_reminders" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sphera_generation_ready" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sphera_weekly_quota" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "push_devices" (
  "id" SERIAL NOT NULL,
  "user_id" INTEGER NOT NULL,
  "app" "PushApp" NOT NULL DEFAULT 'SPHERA',
  "platform" "PushPlatform" NOT NULL,
  "token_key" TEXT NOT NULL,
  "endpoint" TEXT,
  "p256dh" TEXT,
  "auth" TEXT,
  "fcm_token" TEXT,
  "user_agent" TEXT,
  "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_devices_token_key_key" ON "push_devices"("token_key");
CREATE INDEX IF NOT EXISTS "push_devices_user_id_app_idx" ON "push_devices"("user_id", "app");

ALTER TABLE "push_devices"
  ADD CONSTRAINT "push_devices_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
