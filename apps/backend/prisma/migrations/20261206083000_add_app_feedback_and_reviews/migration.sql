-- CreateEnum
CREATE TYPE "FeedbackApp" AS ENUM ('CAMPUS', 'SPHERA');

-- CreateEnum
CREATE TYPE "FeedbackCategory" AS ENUM ('BUG', 'IDEA', 'UX', 'SUPPORT', 'OTHER');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'RESOLVED', 'ARCHIVED');

-- CreateTable: app_feedbacks
CREATE TABLE "app_feedbacks" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "name" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "app" "FeedbackApp" NOT NULL DEFAULT 'CAMPUS',
    "category" "FeedbackCategory" NOT NULL DEFAULT 'IDEA',
    "subject" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "page_url" TEXT NOT NULL DEFAULT '',
    "app_version" TEXT NOT NULL DEFAULT '',
    "user_agent" TEXT NOT NULL DEFAULT '',
    "status" "FeedbackStatus" NOT NULL DEFAULT 'NEW',
    "admin_note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_feedbacks_pkey" PRIMARY KEY ("id")
);

-- CreateTable: app_reviews
CREATE TABLE "app_reviews" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "app" "FeedbackApp" NOT NULL DEFAULT 'CAMPUS',
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "allow_public_testimonial" BOOLEAN NOT NULL DEFAULT false,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "app_reviews_rating_range" CHECK ("rating" >= 1 AND "rating" <= 5)
);

-- CreateIndex
CREATE INDEX "app_feedbacks_app_status_created_at_idx" ON "app_feedbacks"("app", "status", "created_at");
CREATE INDEX "app_feedbacks_user_id_idx" ON "app_feedbacks"("user_id");

CREATE UNIQUE INDEX "app_reviews_user_id_app_key" ON "app_reviews"("user_id", "app");
CREATE INDEX "app_reviews_app_rating_idx" ON "app_reviews"("app", "rating");
CREATE INDEX "app_reviews_is_featured_allow_public_testimonial_idx" ON "app_reviews"("is_featured", "allow_public_testimonial");

-- AddForeignKey
ALTER TABLE "app_feedbacks"
    ADD CONSTRAINT "app_feedbacks_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "app_reviews"
    ADD CONSTRAINT "app_reviews_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
