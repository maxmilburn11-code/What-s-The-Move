"use client";
import { Loader2, Radio } from "lucide-react";
import { useState } from "react";
import { CAPACITY_LEVELS, CAPACITY_STYLE, COVER_OPTIONS, WAIT_BUCKETS, waitColor } from "@/lib/constants";
import { relTime } from "@/lib/time";
import type { Bar, Capacity, StaffUpdate } from "@/lib/types";
import { useApp } from "../AppProvider";
import { cn } from "../ui";

/** One-tap live status: every tap saves immediately and stamps "Updated just now by Staff". */
export function StaffStatusEditor({ bar }: { bar: Bar }) {
  const { store, run, now } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [customCover, setCustomCover] = useState("");

  const current: StaffUpdate = {
    staff_wait_bucket: bar.staff_wait_bucket ?? 0,
    capacity_status: bar.capacity_status ?? "Chill",
    cover_charge: bar.cover_charge ?? "Free",
  };

  const push = async (patch: Partial<StaffUpdate>, key: string) => {
    setBusy(key);
    await run(() => store.updateStaffStatus(bar.id, { ...current, ...patch }), "Live status updated");
    setBusy(null);
  };

  return (
    <div className="card space-y-4 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-display font-bold text-white">
          <Radio size={18} className="text-rose-400" /> Live door status
        </div>
        <span className="text-xs text-slate-500">{bar.staff_updated_at ? `Updated ${relTime(bar.staff_updated_at, now)}` : "Never updated"}</span>
      </div>

      <div>
        <span className="label">Wait time</span>
        <div className="grid grid-cols-5 gap-1.5">
          {WAIT_BUCKETS.map((b) => {
            const on = bar.staff_wait_bucket === b.index;
            return (
              <button
                key={b.index}
                onClick={() => push({ staff_wait_bucket: b.index }, `w${b.index}`)}
                className={cn(
                  "flex h-14 flex-col items-center justify-center rounded-xl text-[11px] font-bold ring-1 transition active:scale-95",
                  on ? "bg-white/15 ring-amber-400" : "bg-white/5 ring-white/10 hover:bg-white/10",
                  waitColor(b.index),
                )}
              >
                {busy === `w${b.index}` ? <Loader2 size={16} className="animate-spin" /> : b.short}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="label">Capacity</span>
        <div className="grid grid-cols-4 gap-1.5">
          {CAPACITY_LEVELS.map((c: Capacity) => (
            <button
              key={c}
              onClick={() => push({ capacity_status: c }, c)}
              className={cn(
                "rounded-xl py-2.5 text-xs font-bold ring-1 transition active:scale-95",
                bar.capacity_status === c ? CAPACITY_STYLE[c] + " ring-2" : "bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10",
              )}
            >
              {busy === c ? <Loader2 size={14} className="mx-auto animate-spin" /> : c}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="label">Cover charge</span>
        <div className="flex flex-wrap gap-1.5">
          {COVER_OPTIONS.map((c) => (
            <button
              key={c}
              onClick={() => push({ cover_charge: c }, `c${c}`)}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-bold ring-1 transition active:scale-95",
                bar.cover_charge === c ? "bg-amber-400 text-ink-950 ring-amber-300" : "bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10",
              )}
            >
              {c}
            </button>
          ))}
          <form
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (customCover.trim()) push({ cover_charge: customCover.trim() }, "custom").then(() => setCustomCover(""));
            }}
          >
            <input value={customCover} onChange={(e) => setCustomCover(e.target.value)} placeholder="Other ($7)" className="input w-24 py-1.5 text-xs" />
            <button className="btn-ghost px-2.5 py-1.5 text-xs">Set</button>
          </form>
        </div>
      </div>
    </div>
  );
}
