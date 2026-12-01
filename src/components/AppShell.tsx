"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Beer, Camera, FlaskConical, Plus, Tag, User } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "./AppProvider";
import { QuickPostModal } from "./QuickPostModal";
import { cn } from "./ui";

const TABS = [
  { href: "/", label: "Tonight", icon: Beer },
  { href: "/deals", label: "Deals", icon: Tag },
  { href: "/feed", label: "Vibes", icon: Camera },
  { href: "/profile", label: "Profile", icon: User },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { quickPost, demoMode, previewRole, loadError } = useApp();
  const active = (href: string) => (href === "/" ? pathname === "/" || pathname.startsWith("/bars") : pathname.startsWith(href) || (href === "/profile" && ["/manage", "/admin", "/login", "/signup"].some((p) => pathname.startsWith(p))));

  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_600px_at_50%_-200px,rgba(251,191,36,0.08),transparent),radial-gradient(800px_400px_at_100%_0,rgba(34,211,238,0.06),transparent)]">
      <div className="relative mx-auto min-h-dvh max-w-md bg-ink-950/60 shadow-2xl shadow-black/60 sm:border-x sm:border-white/[0.06]">
        {demoMode && (
          <Link
            href="/profile#demo"
            className="flex items-center justify-center gap-1.5 bg-gradient-to-r from-cyan-500/15 via-cyan-400/10 to-amber-400/15 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-cyan-200"
          >
            <FlaskConical size={12} /> DEMO MODE · local sample data
            {previewRole && <span className="text-amber-300">· previewing {previewRole.replace("_", " ")}</span>}
          </Link>
        )}
        {loadError && (
          <div className="bg-rose-500/15 px-4 py-2 text-xs text-rose-200">
            Couldn&apos;t reach the database: {loadError}
            {/permission denied/i.test(loadError) && " · Re-run the latest supabase/schema.sql in the Supabase SQL Editor."}
          </div>
        )}
        <main className="px-4 pb-32">{children}</main>

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md" aria-label="Primary">
          <div className="mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-center rounded-2xl bg-ink-900/90 px-1 py-1.5 shadow-2xl shadow-black/60 ring-1 ring-white/10 backdrop-blur-xl">
            {TABS.slice(0, 2).map((t) => (
              <NavItem key={t.href} {...t} active={active(t.href)} />
            ))}
            <div className="flex justify-center">
              <button
                onClick={() => quickPost.show()}
                className="glow-amber -mt-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-ink-950 transition active:scale-95"
                aria-label="Post a wait time or Vibe Check"
              >
                <Plus size={28} strokeWidth={2.75} />
              </button>
            </div>
            {TABS.slice(2).map((t) => (
              <NavItem key={t.href} {...t} active={active(t.href)} />
            ))}
          </div>
        </nav>
        <QuickPostModal />
      </div>
    </div>
  );
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Beer; active: boolean }) {
  return (
    <Link href={href} className={cn("flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition", active ? "text-amber-300" : "text-slate-500 hover:text-slate-300")}>
      <Icon size={21} strokeWidth={active ? 2.5 : 2} />
      {label}
    </Link>
  );
}
