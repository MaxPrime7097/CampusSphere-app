CREATE INDEX IF NOT EXISTS "users_role_is_active_idx" ON "users"("role", "is_active");
CREATE INDEX IF NOT EXISTS "resources_folder_id_idx" ON "resources"("folder_id");
CREATE INDEX IF NOT EXISTS "resource_saves_user_id_saved_at_idx" ON "resource_saves"("user_id", "saved_at");
CREATE INDEX IF NOT EXISTS "sphere_files_sphere_id_created_at_idx" ON "sphere_files"("sphere_id", "created_at");
