-- AlterEnum: NotificationType
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'TASK_BLOCKED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'TASK_DEADLINE_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MILESTONE_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SPHERE_ANNOUNCEMENT';

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "SphereArtifactType" AS ENUM ('AUTO_PLAN', 'AUDIT', 'DEFENSE_COACH');

-- AlterTable: spheres
ALTER TABLE "spheres"
    ADD COLUMN IF NOT EXISTS "project_deadline" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "project_brief" TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS "expected_format" TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS "pinned_rubric_file_id" INTEGER;

-- AlterTable: sphere_members
ALTER TABLE "sphere_members"
    ADD COLUMN IF NOT EXISTS "project_role" TEXT NOT NULL DEFAULT '';

-- AlterTable: sphere_files
ALTER TABLE "sphere_files"
    ADD COLUMN IF NOT EXISTS "version_group_id" TEXT,
    ADD COLUMN IF NOT EXISTS "version_number" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'general',
    ADD COLUMN IF NOT EXISTS "is_pinned" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: tasks
ALTER TABLE "tasks"
    ADD COLUMN IF NOT EXISTS "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "blocked_reason" TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS "blocked_at" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "milestone_id" INTEGER;

-- AlterTable: messages
ALTER TABLE "messages"
    ADD COLUMN IF NOT EXISTS "topic_tag" TEXT,
    ADD COLUMN IF NOT EXISTS "is_pinned" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable: sphere_announcements
CREATE TABLE "sphere_announcements" (
    "id" SERIAL NOT NULL,
    "sphere_id" INTEGER NOT NULL,
    "author_id" INTEGER,
    "partner_id" INTEGER,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sphere_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable: sphere_milestones
CREATE TABLE "sphere_milestones" (
    "id" SERIAL NOT NULL,
    "sphere_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "due_date" TIMESTAMP(3),
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'TODO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sphere_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable: sphere_links
CREATE TABLE "sphere_links" (
    "id" SERIAL NOT NULL,
    "sphere_id" INTEGER NOT NULL,
    "added_by_id" INTEGER,
    "partner_id" INTEGER,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'other',
    "category" TEXT NOT NULL DEFAULT 'reference',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sphere_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable: sphere_meeting_notes
CREATE TABLE "sphere_meeting_notes" (
    "id" SERIAL NOT NULL,
    "sphere_id" INTEGER NOT NULL,
    "author_id" INTEGER,
    "partner_id" INTEGER,
    "title" TEXT NOT NULL,
    "decisions" TEXT NOT NULL,
    "action_items" JSONB NOT NULL DEFAULT '[]',
    "next_meeting_at" TIMESTAMP(3),
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sphere_meeting_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable: sphere_checklist_items
CREATE TABLE "sphere_checklist_items" (
    "id" SERIAL NOT NULL,
    "sphere_id" INTEGER NOT NULL,
    "section" TEXT NOT NULL DEFAULT 'review',
    "label" TEXT NOT NULL,
    "is_checked" BOOLEAN NOT NULL DEFAULT false,
    "assignee_id" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sphere_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable: sphere_project_artifacts
CREATE TABLE "sphere_project_artifacts" (
    "id" SERIAL NOT NULL,
    "sphere_id" INTEGER NOT NULL,
    "type" "SphereArtifactType" NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "source_file_id" INTEGER,
    "created_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sphere_project_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sphere_files_sphere_id_version_group_id_idx" ON "sphere_files"("sphere_id", "version_group_id");
CREATE INDEX IF NOT EXISTS "sphere_announcements_sphere_id_is_pinned_created_at_idx" ON "sphere_announcements"("sphere_id", "is_pinned", "created_at");
CREATE INDEX IF NOT EXISTS "sphere_milestones_sphere_id_position_idx" ON "sphere_milestones"("sphere_id", "position");
CREATE INDEX IF NOT EXISTS "sphere_milestones_due_date_status_idx" ON "sphere_milestones"("due_date", "status");
CREATE INDEX IF NOT EXISTS "sphere_links_sphere_id_is_pinned_created_at_idx" ON "sphere_links"("sphere_id", "is_pinned", "created_at");
CREATE INDEX IF NOT EXISTS "sphere_meeting_notes_sphere_id_is_pinned_created_at_idx" ON "sphere_meeting_notes"("sphere_id", "is_pinned", "created_at");
CREATE INDEX IF NOT EXISTS "sphere_checklist_items_sphere_id_section_position_idx" ON "sphere_checklist_items"("sphere_id", "section", "position");
CREATE INDEX IF NOT EXISTS "sphere_project_artifacts_sphere_id_type_created_at_idx" ON "sphere_project_artifacts"("sphere_id", "type", "created_at");

-- AddForeignKey
ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_milestone_id_fkey"
    FOREIGN KEY ("milestone_id") REFERENCES "sphere_milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "sphere_announcements"
    ADD CONSTRAINT "sphere_announcements_sphere_id_fkey"
    FOREIGN KEY ("sphere_id") REFERENCES "spheres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_announcements"
    ADD CONSTRAINT "sphere_announcements_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_announcements"
    ADD CONSTRAINT "sphere_announcements_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "impact_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sphere_milestones"
    ADD CONSTRAINT "sphere_milestones_sphere_id_fkey"
    FOREIGN KEY ("sphere_id") REFERENCES "spheres"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sphere_links"
    ADD CONSTRAINT "sphere_links_sphere_id_fkey"
    FOREIGN KEY ("sphere_id") REFERENCES "spheres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_links"
    ADD CONSTRAINT "sphere_links_added_by_id_fkey"
    FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_links"
    ADD CONSTRAINT "sphere_links_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "impact_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sphere_meeting_notes"
    ADD CONSTRAINT "sphere_meeting_notes_sphere_id_fkey"
    FOREIGN KEY ("sphere_id") REFERENCES "spheres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_meeting_notes"
    ADD CONSTRAINT "sphere_meeting_notes_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_meeting_notes"
    ADD CONSTRAINT "sphere_meeting_notes_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "impact_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sphere_checklist_items"
    ADD CONSTRAINT "sphere_checklist_items_sphere_id_fkey"
    FOREIGN KEY ("sphere_id") REFERENCES "spheres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_checklist_items"
    ADD CONSTRAINT "sphere_checklist_items_assignee_id_fkey"
    FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "sphere_project_artifacts"
    ADD CONSTRAINT "sphere_project_artifacts_sphere_id_fkey"
    FOREIGN KEY ("sphere_id") REFERENCES "spheres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sphere_project_artifacts"
    ADD CONSTRAINT "sphere_project_artifacts_source_file_id_fkey"
    FOREIGN KEY ("source_file_id") REFERENCES "sphere_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sphere_project_artifacts"
    ADD CONSTRAINT "sphere_project_artifacts_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
