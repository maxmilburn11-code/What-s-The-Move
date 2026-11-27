export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const FORCE_DEMO = process.env.NEXT_PUBLIC_FORCE_DEMO === "true";

/** True when real Supabase credentials are present. Missing keys => Demo Mode. */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
