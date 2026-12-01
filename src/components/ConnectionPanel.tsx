"use client";
import { CheckCircle2, CircleDashed, Database, Loader2, XCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { envReport, isSupabaseConfigured } from "@/lib/supabase/env";
import { useApp } from "./AppProvider";
import { cn } from "./ui";

type Check = "ok" | "bad" | "todo";

interface TestResult {
  state: Check;
  text: string;
}

/** Shows exactly why the app is (or isn't) using Supabase, with a live connection test. */
export function ConnectionPanel() {
  const { demoMode, setDemoMode } = useApp();
  const [test, setTest] = useState<TestResult | null>(null);
  const [busy, setBusy] = useState(false);
  const toggledOn = isSupabaseConfigured && !envReport.forceDemo && demoMode;

  const runTest = async () => {
    setBusy(true);
    try {
      const sb = getBrowserSupabase();
      const res = await sb.from("bars").select("id", { count: "exact", head: true });
      if (!res.error) {
        setTest(
          res.count
            ? { state: "ok", text: `Connected. Found ${res.count} bars in your database.` }
            : { state: "bad", text: "Connected, but the bars table is empty. Re-run supabase/schema.sql to load the seed data." },
        );
      } else if (res.error.code === "42501" || /permission denied/i.test(res.error.message ?? "")) {
        setTest({ state: "bad", text: "Reached Supabase, but the app isn't allowed to read the tables. Re-run the latest supabase/schema.sql (it adds the needed grants)." });
      } else if (res.status === 401 || res.status === 403) {
        setTest({ state: "bad", text: "Supabase rejected the key. Re-copy the anon / publishable key (not the secret key) and redeploy." });
      } else if (res.status === 404 || res.error.code === "PGRST205" || res.error.code === "42P01") {
        setTest({ state: "bad", text: "Reached Supabase, but the tables don't exist yet. Run supabase/schema.sql in the SQL Editor." });
      } else if (!res.status) {
        setTest({ state: "bad", text: "Couldn't reach that Supabase URL. Check the Project URL (it should end in .supabase.co)." });
      } else {
        setTest({ state: "bad", text: `Supabase returned an error (${res.status}): ${res.error.message || res.error.code || "unknown"}` });
      }
    } catch (e) {
      setTest({ state: "bad", text: `Couldn't reach Supabase: ${e instanceof Error ? e.message : "network error"}` });
    } finally {
      setBusy(false);
    }
  };

  const live = !demoMode;

  return (
    <div className="card space-y-3 p-4" id="connection">
      <div className="flex items-center gap-2">
        <Database size={18} className={live ? "text-emerald-300" : "text-cyan-300"} />
        <div className="font-semibold text-white">{live ? "Live: connected to Supabase" : "Demo Mode: using sample data"}</div>
      </div>

      <ul className="space-y-2 text-sm">
        <Row state={envReport.urlValid ? "ok" : "bad"} title="Supabase URL found in this build">
          {envReport.urlValid ? envReport.urlHost : envReport.urlPresent ? "NEXT_PUBLIC_SUPABASE_URL is set but isn't a valid https:// URL." : "NEXT_PUBLIC_SUPABASE_URL is missing."}
        </Row>
        <Row state={envReport.keyPresent && !envReport.keyLooksSecret ? "ok" : "bad"} title="Public (anon / publishable) key found">
          {envReport.keyLooksSecret
            ? "This looks like a SECRET / service_role key. Use the anon or publishable key instead."
            : envReport.keyPresent
              ? envReport.keyPreview
              : "NEXT_PUBLIC_SUPABASE_ANON_KEY is missing."}
        </Row>
        {isSupabaseConfigured && (
          <Row state={envReport.forceDemo || toggledOn ? "bad" : "ok"} title="Demo Mode switched off">
            {envReport.forceDemo ? (
              "NEXT_PUBLIC_FORCE_DEMO is set to true. Remove it (or set false) and redeploy."
            ) : toggledOn ? (
              <button onClick={() => setDemoMode(false)} className="font-semibold text-amber-300 underline underline-offset-2">
                It&apos;s on in this browser. Tap to switch to live data.
              </button>
            ) : (
              "Using live data."
            )}
          </Row>
        )}
        {isSupabaseConfigured && (
          <Row state={test?.state ?? "todo"} title="Database reachable & set up">
            {test ? test.text : "Tap Test connection below."}
          </Row>
        )}
      </ul>

      {isSupabaseConfigured ? (
        <button onClick={runTest} disabled={busy} className="btn-ghost w-full">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Database size={16} />} Test connection
        </button>
      ) : (
        <p className="rounded-xl bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100 ring-1 ring-amber-400/20">
          Add <b>NEXT_PUBLIC_SUPABASE_URL</b> and <b>NEXT_PUBLIC_SUPABASE_ANON_KEY</b> in Vercel → your project → Settings → Environment Variables, then
          <b> redeploy</b>. Next.js bakes these keys in when it builds, so a deployment made before you added them will stay in Demo Mode.
        </p>
      )}
    </div>
  );
}

function Row({ state, title, children }: { state: Check; title: string; children: ReactNode }) {
  const Icon = state === "ok" ? CheckCircle2 : state === "bad" ? XCircle : CircleDashed;
  return (
    <li className="flex gap-2.5">
      <Icon size={18} className={cn("mt-0.5 shrink-0", state === "ok" ? "text-emerald-400" : state === "bad" ? "text-rose-400" : "text-slate-500")} />
      <div className="min-w-0">
        <div className="font-medium text-slate-100">{title}</div>
        <div className="text-xs break-words text-slate-400">{children}</div>
      </div>
    </li>
  );
}
