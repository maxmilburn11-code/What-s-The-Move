// Values are cleaned up because copy/paste mistakes (quotes, spaces, a trailing
// "/rest/v1") are the most common reason a deployment silently stays in Demo Mode.
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();

const RAW_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const SUPABASE_URL = RAW_URL.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
// Newer Supabase projects call the public key "publishable"; accept either name.
export const SUPABASE_ANON_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) || clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
export const FORCE_DEMO = clean(process.env.NEXT_PUBLIC_FORCE_DEMO).toLowerCase() === "true";

const urlLooksValid = /^https?:\/\/[^\s/]+/i.test(SUPABASE_URL);

/** True when real Supabase credentials are present. Missing keys => Demo Mode. */
export const isSupabaseConfigured = Boolean(urlLooksValid && SUPABASE_ANON_KEY);

/** What the build actually received, for the in-app connection checker. */
export const envReport = {
  urlPresent: RAW_URL.length > 0,
  urlValid: urlLooksValid,
  urlHost: urlLooksValid ? SUPABASE_URL.replace(/^https?:\/\//i, "").split("/")[0] : "",
  keyPresent: SUPABASE_ANON_KEY.length > 0,
  keyPreview: SUPABASE_ANON_KEY ? `${SUPABASE_ANON_KEY.slice(0, 14)}…` : "",
  /** service_role / secret keys must never be shipped to the browser. */
  keyLooksSecret: SUPABASE_ANON_KEY.startsWith("sb_secret_") || /service_role/.test(decodeRole(SUPABASE_ANON_KEY)),
  forceDemo: FORCE_DEMO,
};

function decodeRole(key: string) {
  try {
    const part = key.split(".")[1];
    if (!part) return "";
    const json = typeof atob === "function" ? atob(part.replace(/-/g, "+").replace(/_/g, "/")) : Buffer.from(part, "base64").toString();
    return String(JSON.parse(json).role ?? "");
  } catch {
    return "";
  }
}
