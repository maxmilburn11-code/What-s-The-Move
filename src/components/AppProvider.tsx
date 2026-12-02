"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DemoStore } from "@/lib/store/demo";
import { LiveStore } from "@/lib/store/live";
import { FORCE_DEMO, isSupabaseConfigured } from "@/lib/supabase/env";
import type { AppData, DataStore, Profile, Role } from "@/lib/types";

const DEMO_TOGGLE_KEY = "wtm-demo-toggle";
const PREVIEW_KEY = "wtm-preview-role";

const EMPTY: AppData = { bars: [], deals: [], events: [], menuItems: [], waitReports: [], vibeChecks: [] };

interface Toast {
  id: number;
  text: string;
  tone: "ok" | "error";
}

interface AppCtx {
  store: DataStore;
  data: AppData;
  /** Effective profile (role preview applied in Demo Mode). */
  profile: Profile | null;
  realProfile: Profile | null;
  ready: boolean;
  loadError: string | null;
  now: number;
  demoMode: boolean;
  canToggleDemo: boolean;
  setDemoMode: (on: boolean) => void;
  previewRole: Role | null;
  setPreviewRole: (r: Role | null) => void;
  refresh: () => Promise<void>;
  /** Run a mutation, refresh data, and show a toast. Returns true on success. */
  run: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
  toast: (text: string, tone?: "ok" | "error") => void;
  quickPost: { open: boolean; barId: string | null; show: (barId?: string | null) => void; hide: () => void };
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used inside <AppProvider>");
  return c;
}

function readLS(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLS(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<DataStore | null>(null);
  const [data, setData] = useState<AppData>(EMPTY);
  const [realProfile, setRealProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [previewRole, setPreviewRoleState] = useState<Role | null>(null);
  /** Set at boot when a super admin switched this browser into Demo Mode. */
  const [demoUnlocked, setDemoUnlocked] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [qp, setQp] = useState<{ open: boolean; barId: string | null }>({ open: false, barId: null });
  const toastId = useRef(0);

  // Pick the backend once on the client. Without Supabase (or with FORCE_DEMO) the
  // whole deployment runs on sample data. Otherwise everyone gets live data, and the
  // browser's Demo Mode toggle is only honored after Supabase confirms the signed-in
  // account is a super admin.
  useEffect(() => {
    let cancelled = false;
    const applySavedPreview = () => {
      const pr = readLS(PREVIEW_KEY);
      if (pr === "user" || pr === "venue_admin" || pr === "super_admin") setPreviewRoleState(pr);
    };
    (async () => {
      if (!isSupabaseConfigured || FORCE_DEMO) {
        setStore(new DemoStore());
        applySavedPreview();
        return;
      }
      const live = new LiveStore();
      let allowDemo = false;
      if (readLS(DEMO_TOGGLE_KEY) === "on") {
        try {
          allowDemo = (await live.getProfile())?.role === "super_admin";
        } catch {
          allowDemo = false;
        }
        if (!allowDemo) writeLS(DEMO_TOGGLE_KEY, null);
      }
      if (cancelled) return;
      if (allowDemo) {
        setDemoUnlocked(true);
        setStore(new DemoStore());
        applySavedPreview();
      } else {
        setStore(live);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!store) return;
    try {
      const [d, p] = await Promise.all([store.load(), store.getProfile()]);
      setData(d);
      setRealProfile(p);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load data");
    } finally {
      setReady(true);
      setNow(Date.now());
    }
  }, [store]);

  useEffect(() => {
    if (!store) return;
    refresh();
    const off = store.onAuthChange(() => refresh());
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const poll = store.mode === "live" ? setInterval(refresh, 60_000) : null;
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      off();
      clearInterval(tick);
      if (poll) clearInterval(poll);
      window.removeEventListener("focus", onFocus);
    };
  }, [store, refresh]);

  const toast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const run = useCallback(
    async (fn: () => Promise<unknown>, success?: string) => {
      try {
        await fn();
        await refresh();
        if (success) toast(success);
        return true;
      } catch (e) {
        toast(e instanceof Error ? e.message : "Something went wrong", "error");
        return false;
      }
    },
    [refresh, toast],
  );

  const demoMode = store?.mode !== "live";

  const profile = useMemo<Profile | null>(() => {
    if (!realProfile) return null;
    if (!demoMode || !previewRole) return realProfile;
    return {
      ...realProfile,
      role: previewRole,
      assigned_bar_id: previewRole === "venue_admin" ? (realProfile.assigned_bar_id ?? data.bars[0]?.id ?? null) : realProfile.assigned_bar_id,
    };
  }, [realProfile, previewRole, demoMode, data.bars]);

  const value: AppCtx | null = store
    ? {
        store,
        data,
        profile,
        realProfile,
        ready,
        loadError,
        now,
        demoMode,
        // Only super admins can switch between live data and Demo Mode. In Demo Mode the
        // profile belongs to a sample account, so rely on the role verified at boot.
        canToggleDemo: isSupabaseConfigured && !FORCE_DEMO && (demoMode ? demoUnlocked : realProfile?.role === "super_admin"),
        setDemoMode: (on) => {
          if (on && realProfile?.role !== "super_admin") return;
          writeLS(DEMO_TOGGLE_KEY, on ? "on" : "off");
          window.location.reload();
        },
        previewRole,
        setPreviewRole: (r) => {
          setPreviewRoleState(r);
          writeLS(PREVIEW_KEY, r);
        },
        refresh,
        run,
        toast,
        quickPost: {
          ...qp,
          show: (barId = null) => setQp({ open: true, barId }),
          hide: () => setQp({ open: false, barId: null }),
        },
      }
    : null;

  if (!value) return <BootScreen />;

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] mx-auto flex max-w-md flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-xl px-4 py-2.5 text-sm font-medium shadow-xl ring-1 backdrop-blur ${
              t.tone === "ok" ? "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30" : "bg-rose-500/15 text-rose-200 ring-rose-400/30"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

function BootScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="text-center">
        <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
        <p className="text-sm text-slate-400">Lining up the crawl…</p>
      </div>
    </div>
  );
}
