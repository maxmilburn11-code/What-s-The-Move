"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ChevronRight, FileText, FlaskConical, Loader2, LogIn, LogOut, Mail, Phone, RotateCcw, ShieldCheck, Store, Trash2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { TermsModal } from "@/components/TermsModal";
import { Badge, Chip, Modal, PageHeader, Section, cn } from "@/components/ui";
import { ConnectionPanel } from "@/components/ConnectionPanel";
import { PREFERENCES } from "@/lib/constants";
import { DemoStore, DEMO_ACCOUNTS } from "@/lib/store/demo";
import { isOpenNow } from "@/lib/time";
import type { Role } from "@/lib/types";

const ROLE_LABEL: Record<Role, string> = { user: "User", venue_admin: "Venue Admin", super_admin: "Super Admin" };

export default function ProfilePage() {
  const { profile, realProfile, data, store, run, now, demoMode, canToggleDemo, setDemoMode, previewRole, setPreviewRole, ready } = useApp();
  const router = useRouter();
  const [prefs, setPrefs] = useState<string[]>([]);
  const [terms, setTerms] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => setPrefs(realProfile?.preferences ?? []), [realProfile?.preferences]);

  const prefsDirty = JSON.stringify([...prefs].sort()) !== JSON.stringify([...(realProfile?.preferences ?? [])].sort());
  const saved = data.bars.filter((b) => profile?.saved_bar_ids?.includes(b.id));
  const demo = store instanceof DemoStore ? store : null;

  if (!ready) return <div className="card mt-6 h-64 animate-pulse" />;

  return (
    <>
      <PageHeader title="Profile" />

      {!profile ? (
        <div className="card p-5 text-center">
          <p className="font-display text-lg font-bold text-white">You&apos;re browsing as a guest</p>
          <p className="mt-1 text-sm text-slate-400">Log in to post wait times, Vibe Checks and save your favorite bars.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/login" className="btn-ghost">
              <LogIn size={16} /> Log in
            </Link>
            <Link href="/signup" className="btn-primary">
              <UserPlus size={16} /> Sign up
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-cyan-400 font-display text-lg font-bold text-ink-950">
                  {(profile.full_name || profile.email || "?").slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-lg font-bold text-white">{profile.full_name || "No name"}</div>
                  <Badge className={cn(profile.role === "super_admin" ? "bg-amber-500/10 text-amber-300 ring-amber-400/30" : profile.role === "venue_admin" ? "bg-cyan-500/10 text-cyan-300 ring-cyan-400/30" : "bg-white/5 text-slate-300 ring-white/10")}>
                    {ROLE_LABEL[profile.role]}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="mt-3 space-y-1 text-sm text-slate-400">
              <div className="flex items-center gap-2">
                <Mail size={14} /> {profile.email}
              </div>
              {profile.phone && (
                <div className="flex items-center gap-2">
                  <Phone size={14} /> {profile.phone}
                </div>
              )}
            </div>
          </div>

          {(profile.role === "venue_admin" || profile.role === "super_admin") && (
            <div className="mt-3 space-y-2">
              {profile.role === "venue_admin" && (
                <DashLink href="/manage" icon={<Store size={20} />} title="Manage My Bar" subtitle={data.bars.find((b) => b.id === profile.assigned_bar_id)?.name ?? "No bar linked yet"} tone="cyan" />
              )}
              {profile.role === "super_admin" && <DashLink href="/admin" icon={<ShieldCheck size={20} />} title="Platform Admin" subtitle="Bars, roles, deals, menus & moderation" tone="amber" />}
            </div>
          )}

          <Section title="My preferences">
            <div className="flex flex-wrap gap-1.5">
              {PREFERENCES.map((p) => (
                <Chip key={p} size="sm" tone="cyan" active={prefs.includes(p)} onClick={() => setPrefs(prefs.includes(p) ? prefs.filter((x) => x !== p) : [...prefs, p])}>
                  {p}
                </Chip>
              ))}
            </div>
            {prefsDirty && (
              <button className="btn-cyan mt-3 w-full" onClick={() => run(() => store.updateMyProfile({ preferences: prefs }), "Preferences saved")}>
                Save preferences
              </button>
            )}
          </Section>

          <Section title={`Saved bars (${saved.length})`}>
            {saved.length === 0 ? (
              <p className="text-sm text-slate-500">Tap the bookmark on any bar to save it here.</p>
            ) : (
              <div className="card divide-y divide-white/[0.05]">
                {saved.map((b) => (
                  <Link key={b.id} href={`/bars/${b.id}`} className="flex items-center justify-between px-3.5 py-3 hover:bg-white/[0.03]">
                    <span className="flex items-center gap-2 font-medium text-slate-100">
                      <Bookmark size={14} className="text-amber-300" fill="currentColor" /> {b.name}
                    </span>
                    <span className={cn("text-xs", isOpenNow(b.hours, new Date(now)) ? "text-emerald-400" : "text-slate-500")}>
                      {isOpenNow(b.hours, new Date(now)) ? "Open" : "Closed"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      {(demoMode || realProfile?.role === "super_admin") && (
        <Section title="Database connection">
          <ConnectionPanel />
        </Section>
      )}

      {(demoMode || canToggleDemo) && (
        <Section title="Demo & presentation">
          <div id="demo" className="card space-y-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <FlaskConical size={16} className="text-cyan-300" /> Demo Mode
                </div>
                <p className="text-xs text-slate-400">
                  {canToggleDemo ? "Use local sample data instead of Supabase." : "Supabase isn't configured, so the app is running on local sample data."}
                </p>
              </div>
              {canToggleDemo && (
                <button
                  role="switch"
                  aria-checked={demoMode}
                  onClick={() => setDemoMode(!demoMode)}
                  className={cn("relative h-7 w-12 shrink-0 rounded-full transition", demoMode ? "bg-cyan-400" : "bg-white/15")}
                >
                  <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white transition-all", demoMode ? "left-6" : "left-1")} />
                </button>
              )}
            </div>

            {demoMode && profile && (
              <div>
                <span className="label">Presentation Role Preview</span>
                <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/5 p-1 ring-1 ring-white/10">
                  {([null, "user", "venue_admin", "super_admin"] as (Role | null)[]).map((r) => (
                    <button
                      key={r ?? "account"}
                      onClick={() => setPreviewRole(r)}
                      className={cn("rounded-lg py-2 text-[11px] font-bold transition", previewRole === r ? "bg-amber-400 text-ink-950" : "text-slate-300 hover:bg-white/5")}
                    >
                      {r ? ROLE_LABEL[r] : "My account"}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">Instantly preview the User, Venue Admin (The Pub) or Super Admin experience.</p>
              </div>
            )}

            {demo && (
              <div>
                <span className="label">Sign in as a demo account</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      [DEMO_ACCOUNTS.user, "Student"],
                      [DEMO_ACCOUNTS.venue, "Pub Manager"],
                      [DEMO_ACCOUNTS.admin, "Admin"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => {
                        setPreviewRole(null);
                        run(async () => demo.switchAccount(id), `Signed in as ${label}`);
                      }}
                      className={cn("btn-ghost px-2 py-2 text-xs", realProfile?.id === id && "ring-amber-400")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  className="btn-ghost mt-3 w-full text-xs"
                  onClick={() => {
                    if (window.confirm("Reset all demo data back to the original Athens sample data?")) {
                      setPreviewRole(null);
                      run(async () => demo.reset(), "Demo data reset");
                    }
                  }}
                >
                  <RotateCcw size={14} /> Reset demo data
                </button>
              </div>
            )}
          </div>
        </Section>
      )}

      <Section title="More">
        <div className="card divide-y divide-white/[0.05]">
          <button onClick={() => setTerms(true)} className="flex w-full items-center justify-between px-3.5 py-3 text-sm text-slate-200 hover:bg-white/[0.03]">
            <span className="flex items-center gap-2">
              <FileText size={16} /> User Terms & Community Guidelines
            </span>
            <ChevronRight size={16} className="text-slate-500" />
          </button>
          {profile && (
            <button
              onClick={async () => {
                setPreviewRole(null);
                if (await run(() => store.signOut(), "Signed out")) router.push("/");
              }}
              className="flex w-full items-center gap-2 px-3.5 py-3 text-sm text-rose-300 hover:bg-white/[0.03]"
            >
              <LogOut size={16} /> Sign out
            </button>
          )}
          {profile && (
            <button
              onClick={() => setDeleteOpen(true)}
              className="flex w-full items-center gap-2 px-3.5 py-3 text-sm font-semibold text-rose-400 hover:bg-rose-500/5"
            >
              <Trash2 size={16} /> Delete my account
            </button>
          )}
        </div>
      </Section>
      <p className="mt-6 text-center text-[11px] text-slate-600">Bar Crawl · Athens, OH · AIS 4200</p>
      <TermsModal open={terms} onClose={() => setTerms(false)} />
      <Modal open={deleteOpen} onClose={() => (setDeleteOpen(false), setConfirmText(""))} title="Delete your account?">
        <div className="space-y-3 text-sm text-slate-300">
          <p>This permanently deletes:</p>
          <ul className="list-disc space-y-1 pl-5 text-slate-400">
            <li>your login, name, email, phone and preferences</li>
            <li>your saved bars</li>
            <li>every Vibe Check and photo you posted</li>
            <li>your wait-time reports</li>
          </ul>
          <p className="font-semibold text-rose-300">This can&apos;t be undone.</p>
          <label className="block">
            <span className="label">Type DELETE to confirm</span>
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="input" autoCapitalize="characters" placeholder="DELETE" />
          </label>
          <div className="flex gap-2 pt-1">
            <button className="btn-ghost flex-1" onClick={() => (setDeleteOpen(false), setConfirmText(""))}>
              Cancel
            </button>
            <button
              className="btn-danger flex-1"
              disabled={confirmText.trim().toUpperCase() !== "DELETE" || deleting}
              onClick={async () => {
                setDeleting(true);
                setPreviewRole(null);
                const ok = await run(() => store.deleteAccount(), "Your account was deleted");
                setDeleting(false);
                if (ok) {
                  setDeleteOpen(false);
                  setConfirmText("");
                  router.push("/");
                }
              }}
            >
              {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Delete forever
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function DashLink({ href, icon, title, subtitle, tone }: { href: string; icon: React.ReactNode; title: string; subtitle: string; tone: "amber" | "cyan" }) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-3 rounded-2xl p-4 ring-1 transition hover:brightness-110",
        tone === "amber" ? "bg-amber-400/10 text-amber-200 ring-amber-400/30" : "bg-cyan-400/10 text-cyan-200 ring-cyan-400/30",
      )}
    >
      {icon}
      <div className="min-w-0 flex-1">
        <div className="font-display font-bold">{title}</div>
        <div className="truncate text-xs opacity-75">{subtitle}</div>
      </div>
      <ChevronRight size={18} />
    </Link>
  );
}
