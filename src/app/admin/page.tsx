"use client";
import Link from "next/link";
import { ArrowLeft, Building2, CheckCircle2, Flag, Lock, Pencil, Plus, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BarContentEditor } from "@/components/admin/BarContentEditor";
import { BarForm } from "@/components/admin/BarForm";
import { StaffStatusEditor } from "@/components/admin/StaffStatusEditor";
import { Badge, Empty, PageHeader, Section, Tabs, cn } from "@/components/ui";
import { VibePhoto } from "@/components/VibeCard";
import { relTime } from "@/lib/time";
import type { Bar, Profile, Role } from "@/lib/types";

type Tab = "bars" | "users" | "moderation";

export default function AdminPage() {
  const { profile, data, ready, now } = useApp();
  const [tab, setTab] = useState<Tab>("bars");
  const [selected, setSelected] = useState<string | null>(null);

  // Deep link from a bar page: /admin?bar=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("bar");
    if (id) setSelected(id);
  }, []);

  if (!ready) return <div className="card mt-6 h-64 animate-pulse" />;
  if (profile?.role !== "super_admin") {
    return (
      <>
        <PageHeader title="Platform Admin" />
        <Empty icon={<Lock size={28} />} title="Super Admins only">
          {profile ? "Your account doesn't have platform access." : "Log in with a super admin account."}
        </Empty>
      </>
    );
  }

  const flagged = data.vibeChecks.filter((v) => v.flag_count > 0 || v.hidden);
  const bar = selected ? data.bars.find((b) => b.id === selected) : null;

  if (bar) {
    return (
      <>
        <button onClick={() => setSelected(null)} className="mt-4 -ml-1 inline-flex items-center gap-1 text-sm font-medium text-slate-400 hover:text-white">
          <ArrowLeft size={16} /> All bars
        </button>
        <PageHeader
          title={bar.name}
          subtitle={bar.address}
          right={
            <Link href={`/bars/${bar.id}`} className="btn-ghost px-3 py-2 text-xs">
              View
            </Link>
          }
        />
        <StaffStatusEditor bar={bar} />
        <Section title="Deals, events & menu">
          <BarContentEditor bar={bar} />
        </Section>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Platform Admin" subtitle="Bars, roles and moderation across Athens" right={<ShieldCheck className="mt-1 text-amber-300" />} />
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Bars" value={data.bars.length} />
        <Stat label="Live reports" value={data.waitReports.filter((r) => now - new Date(r.created_at).getTime() < 2 * 3600_000).length} />
        <Stat label="Flagged" value={flagged.length} warn={flagged.length > 0} />
      </div>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "bars", label: "Bars" },
          { id: "users", label: "Users & Roles" },
          { id: "moderation", label: "Moderation", count: flagged.length },
        ]}
      />
      <div className="pt-4">
        {tab === "bars" && <BarsTab onSelect={setSelected} />}
        {tab === "users" && <UsersTab />}
        {tab === "moderation" && <ModerationTab />}
      </div>
    </>
  );
}

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="card py-3">
      <div className={cn("font-display text-2xl font-bold", warn ? "text-rose-300" : "text-white")}>{value}</div>
      <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{label}</div>
    </div>
  );
}

function BarsTab({ onSelect }: { onSelect: (id: string) => void }) {
  const { data, store, run } = useApp();
  const [edit, setEdit] = useState<Partial<Bar> | null | undefined>(undefined);
  const [q, setQ] = useState("");
  const bars = data.bars.filter((b) => b.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a bar" className="input py-2 pl-9" />
        </div>
        <button className="btn-primary" onClick={() => setEdit(null)}>
          <Plus size={16} /> Add
        </button>
      </div>
      {bars.map((b) => {
        const counts = [data.deals.filter((d) => d.bar_id === b.id).length, data.events.filter((e) => e.bar_id === b.id).length, data.menuItems.filter((m) => m.bar_id === b.id).length];
        return (
          <div key={b.id} className="card flex items-center gap-3 p-3">
            <button onClick={() => onSelect(b.id)} className="min-w-0 flex-1 text-left">
              <div className="truncate font-semibold text-white">{b.name}</div>
              <div className="truncate text-xs text-slate-400">
                {counts[0]} deals · {counts[1]} events · {counts[2]} menu items
              </div>
            </button>
            <button onClick={() => setEdit(b)} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white" aria-label={`Edit ${b.name}`}>
              <Pencil size={16} />
            </button>
            <button
              onClick={() => {
                if (window.confirm(`Delete ${b.name} and all its deals, events, menu and posts?`)) run(() => store.deleteBar(b.id), "Bar deleted");
              }}
              className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10"
              aria-label={`Delete ${b.name}`}
            >
              <Trash2 size={16} />
            </button>
          </div>
        );
      })}
      {edit !== undefined && <BarForm initial={edit} onClose={() => setEdit(undefined)} />}
    </div>
  );
}

const ROLE_STYLE: Record<Role, string> = {
  user: "bg-white/5 text-slate-300 ring-white/10",
  venue_admin: "bg-cyan-500/10 text-cyan-300 ring-cyan-400/30",
  super_admin: "bg-amber-500/10 text-amber-300 ring-amber-400/30",
};

function UsersTab() {
  const { store, data, run, toast, realProfile } = useApp();
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [q, setQ] = useState("");
  const load = useCallback(() => {
    store
      .listProfiles()
      .then(setUsers)
      .catch((e) => toast(e.message, "error"));
  }, [store, toast]);
  useEffect(load, [load]);

  const barName = useMemo(() => Object.fromEntries(data.bars.map((b) => [b.id, b.name])), [data.bars]);
  const list = (users ?? []).filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  const update = async (u: Profile, role: Role, barId: string | null) => {
    if (role === "venue_admin" && !barId) barId = data.bars[0]?.id ?? null;
    const ok = await run(() => store.setRole(u.id, role, barId), "Role updated");
    if (ok) load();
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" className="input py-2 pl-9" />
      </div>
      {users === null && <div className="card h-24 animate-pulse" />}
      {users && list.length === 0 && <Empty icon={<Users size={26} />} title="No users found" />}
      {list.map((u) => (
        <div key={u.id} className="card space-y-2.5 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-semibold text-white">
                {u.full_name || "(no name)"} {u.id === realProfile?.id && <span className="text-xs text-slate-500">(you)</span>}
              </div>
              <div className="truncate text-xs text-slate-400">
                {u.email} {u.phone && `· ${u.phone}`}
              </div>
            </div>
            <Badge className={ROLE_STYLE[u.role]}>{u.role.replace("_", " ")}</Badge>
          </div>
          <div className="grid grid-cols-[1fr_1.3fr] gap-2">
            <select className="input py-2 text-sm" value={u.role} onChange={(e) => update(u, e.target.value as Role, u.assigned_bar_id)}>
              <option value="user">User</option>
              <option value="venue_admin">Venue Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <select
              className="input py-2 text-sm disabled:opacity-40"
              disabled={u.role !== "venue_admin"}
              value={u.assigned_bar_id ?? ""}
              onChange={(e) => update(u, "venue_admin", e.target.value || null)}
            >
              <option value="">No bar</option>
              {data.bars.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          {u.role === "venue_admin" && u.assigned_bar_id && (
            <div className="flex items-center gap-1 text-[11px] text-cyan-300">
              <Building2 size={12} /> Manages {barName[u.assigned_bar_id] ?? "unknown bar"}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ModerationTab() {
  const { data, store, run, now } = useApp();
  const barName = useMemo(() => Object.fromEntries(data.bars.map((b) => [b.id, b.name])), [data.bars]);
  const flagged = data.vibeChecks.filter((v) => v.flag_count > 0 || v.hidden).sort((a, b) => b.flag_count - a.flag_count);
  if (!flagged.length) return <Empty icon={<CheckCircle2 size={28} />} title="All clear">No reported Vibe Checks.</Empty>;
  return (
    <div className="space-y-3">
      {flagged.map((v) => (
        <div key={v.id} className="card overflow-hidden">
          <VibePhoto vibe={v} className="aspect-[16/7]" />
          <div className="space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 truncate text-sm font-semibold text-white">{barName[v.bar_id] ?? "Unknown bar"}</div>
              <div className="flex shrink-0 gap-1">
                <Badge className="bg-rose-500/10 text-rose-300 ring-rose-400/30">
                  <Flag size={10} /> {v.flag_count}
                </Badge>
                {v.hidden && <Badge className="bg-white/5 text-slate-400 ring-white/10">Hidden</Badge>}
              </div>
            </div>
            <p className="text-sm text-slate-300">“{v.caption || "(no caption)"}”</p>
            <p className="text-xs text-slate-500">
              {v.author_name} · {relTime(v.created_at, now)}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button className="btn-ghost py-2 text-xs" onClick={() => run(() => store.setVibeHidden(v.id, !v.hidden), v.hidden ? "Post restored" : "Post hidden")}>
                {v.hidden ? "Restore & clear flags" : "Hide"}
              </button>
              <button className="btn-danger py-2 text-xs" onClick={() => window.confirm("Permanently delete this post?") && run(() => store.deleteVibe(v.id), "Post deleted")}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
