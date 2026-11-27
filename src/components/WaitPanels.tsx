"use client";
import { AlertTriangle, Check, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { CAPACITY_STYLE, WAIT_BUCKETS, waitColor } from "@/lib/constants";
import { crowdEstimate, isMismatch, staffStatus } from "@/lib/metrics";
import { relTime } from "@/lib/time";
import type { Bar, WaitReport } from "@/lib/types";
import { useApp } from "./AppProvider";
import { Badge, cn } from "./ui";

/** Side-by-side Venue/Staff update vs. Crowd estimate (the anti-bias dual system). */
export function WaitPanels({ bar, reports, compact }: { bar: Bar; reports: WaitReport[]; compact?: boolean }) {
  const { now, profile, store, run, quickPost, toast } = useApp();
  const [confirmed, setConfirmed] = useState(false);
  const staff = staffStatus(bar, now);
  const crowd = crowdEstimate(reports, now);
  const mismatch = isMismatch(staff, crowd);

  const stop = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  const confirm = async (e: React.MouseEvent) => {
    stop(e);
    if (!profile) return toast("Log in to confirm wait times", "error");
    if (!crowd) return;
    const ok = await run(() => store.addWaitReport(bar.id, crowd.bucket, true), "Thanks! Confirmation counted.");
    if (ok) setConfirmed(true);
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {/* Venue / bouncer */}
        <div className={cn("rounded-xl bg-ink-900/80 ring-1 ring-white/[0.06]", compact ? "p-2.5" : "p-3.5")}>
          <div className="mb-1 flex items-center gap-1 text-[10px] font-bold tracking-wider text-cyan-300/90 uppercase">
            <ShieldCheck size={12} /> Venue / Staff
          </div>
          {staff ? (
            <>
              <div className={cn("font-display font-bold", compact ? "text-lg" : "text-2xl", staff.stale ? "text-slate-500" : waitColor(staff.bucket))}>
                {WAIT_BUCKETS[staff.bucket].label}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1">
                {staff.capacity && <Badge className={CAPACITY_STYLE[staff.capacity]}>{staff.capacity}</Badge>}
                {staff.cover && <Badge className="bg-white/5 text-slate-300 ring-white/10">Cover: {staff.cover}</Badge>}
              </div>
              <div className={cn("mt-1.5 text-[11px]", staff.stale ? "text-amber-400/80" : "text-slate-500")}>
                {staff.stale ? "Stale · " : ""}Updated {relTime(staff.updatedAt, now)} by Staff
              </div>
            </>
          ) : (
            <div className="py-1 text-xs leading-snug text-slate-500">No staff update tonight</div>
          )}
        </div>

        {/* Crowd */}
        <div className={cn("rounded-xl bg-ink-900/80 ring-1 ring-white/[0.06]", compact ? "p-2.5" : "p-3.5")}>
          <div className="mb-1 flex items-center gap-1 text-[10px] font-bold tracking-wider text-amber-300/90 uppercase">
            <Users size={12} /> Crowd Estimate
          </div>
          {crowd ? (
            <>
              <div className={cn("font-display font-bold", compact ? "text-lg" : "text-2xl", waitColor(crowd.bucket))}>{WAIT_BUCKETS[crowd.bucket].label}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                ~{Math.round(crowd.minutes)} min avg · {crowd.count} report{crowd.count === 1 ? "" : "s"}
              </div>
              <button
                onClick={confirm}
                disabled={confirmed}
                className={cn(
                  "mt-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ring-1 transition",
                  confirmed ? "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30" : "bg-white/5 text-slate-200 ring-white/10 hover:bg-white/10",
                )}
              >
                <Check size={12} /> {confirmed ? "Confirmed" : "Still Accurate?"}
              </button>
            </>
          ) : (
            <>
              <div className="py-1 text-xs leading-snug text-slate-500">No reports in the last 2h</div>
              <button
                onClick={(e) => {
                  stop(e);
                  quickPost.show(bar.id);
                }}
                className="mt-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200"
              >
                + Be the first
              </button>
            </>
          )}
        </div>
      </div>
      {mismatch && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 ring-1 ring-amber-400/20">
          <AlertTriangle size={13} /> Crowd vs. Staff Mismatch: reports differ by {Math.abs(staff!.bucket - crowd!.bucket)} wait levels
        </div>
      )}
    </div>
  );
}
