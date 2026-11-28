-- CreateTable: resource_impact_ratings (mirrors post_impact_ratings so resource
-- ratings are persisted server-side instead of trusting client localStorage).
CREATE TABLE "resource_impact_ratings" (
    "id" SERIAL NOT NULL,
    "resource_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_impact_ratings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "resource_impact_ratings_value_range" CHECK ("value" >= 1 AND "value" <= 5)
);

CREATE UNIQUE INDEX "resource_impact_ratings_resource_id_user_id_key"
    ON "resource_impact_ratings"("resource_id", "user_id");

ALTER TABLE "resource_impact_ratings"
    ADD CONSTRAINT "resource_impact_ratings_resource_id_fkey"
    FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "resource_impact_ratings"
    ADD CONSTRAINT "resource_impact_ratings_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Repair corrupted data before applying non-negative CHECK constraints:
-- 1. Recompute every post's impact_score from its actual post_impact_ratings rows.
UPDATE "posts" p
SET "impact_score" = COALESCE((
    SELECT SUM(pir."value")
    FROM "post_impact_ratings" pir
    WHERE pir."post_id" = p."id"
), 0)
WHERE p."impact_score" < 0
   OR p."impact_score" <> COALESCE((
        SELECT SUM(pir."value")
        FROM "post_impact_ratings" pir
        WHERE pir."post_id" = p."id"
    ), 0);

-- 2. Clamp any negative resource impact_score to 0.
UPDATE "resources"
SET "impact_score" = 0
WHERE "impact_score" < 0;

-- 3. Repair any user whose impact_score dropped below 0 by recalculating from
--    legitimate sources (resource uploads * 5 + post ratings + resource scores).
UPDATE "users" u
SET "impact_score" = GREATEST(
    0,
    COALESCE((SELECT COUNT(*) * 5 FROM "resources" r WHERE r."author_id" = u."id"), 0)
    + COALESCE((
        SELECT SUM(pir."value")
        FROM "post_impact_ratings" pir
        INNER JOIN "posts" p ON p."id" = pir."post_id"
        WHERE p."author_id" = u."id"
    ), 0)
    + COALESCE((SELECT SUM(r."impact_score") FROM "resources" r WHERE r."author_id" = u."id"), 0)
)
WHERE u."impact_score" < 0;

-- Guardrails: impact_score can never become negative at the database level.
ALTER TABLE "users"
    ADD CONSTRAINT "users_impact_score_non_negative" CHECK ("impact_score" >= 0);

ALTER TABLE "posts"
    ADD CONSTRAINT "posts_impact_score_non_negative" CHECK ("impact_score" >= 0);

ALTER TABLE "resources"
    ADD CONSTRAINT "resources_impact_score_non_negative" CHECK ("impact_score" >= 0);
