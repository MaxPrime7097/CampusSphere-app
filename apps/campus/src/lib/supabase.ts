import { createClient } from "@supabase/supabase-js";

const DEFAULT_SUPABASE_URL = "https://csxljdrlvzkdweecjbei.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzeGxqZHJsdnprZHdlZWNqYmVpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyMjUxNTYsImV4cCI6MjA5MDgwMTE1Nn0.JDdHlMOzBQTQ5gweij9pPsF1dHel6U1WvQdmIB0a5z0";

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || DEFAULT_SUPABASE_URL;
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
