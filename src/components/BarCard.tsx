"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, CalendarDays, Clock, MapPin, Music2, Sparkles, Utensils, Wine } from "lucide-react";
import { CROWD_STYLE } from "@/lib/constants";
import { isLive } from "@/lib/metrics";
import { isOpenNow, relTime, tonightHoursLabel } from "@/lib/time";
import type { Bar, BarEvent, Deal, VibeCheck, WaitReport } from "@/lib/types";
import { useApp } from "./AppProvider";
import { Badge, cn } from "./ui";
import { WaitPanels } from "./WaitPanels";

export function OpenBadge({ bar, now }: { bar: Bar; now: number }) {
  const open = isOpenNow(bar.hours, new Date(now));
  return (
    <Badge className={open ? "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30" : "bg-white/5 text-slate-500 ring-white/10"}>
      <span className={cn("h-1.5 w-1.5 rounded-full", open ? "bg-emerald-400" : "bg-slate-600")} />
      {open ? "Open" : "Closed"}
    </Badge>
  );
}

export function SaveButton({ barId }: { barId: string }) {
  const { profile, store, run, toast } = useApp();
  const saved = profile?.saved_bar_ids?.includes(barId) ?? false;
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!profile) return toast("Log in to save bars", "error");
        const next = saved ? profile.saved_bar_ids.filter((x) => x !== barId) : [...(profile.saved_bar_ids ?? []), barId];
        run(() => store.updateMyProfile({ saved_bar_ids: next }), saved ? "Removed from saved" : "Saved");
      }}
      className={cn("rounded-full p-1.5 transition", saved ? "text-amber-300" : "text-slate-500 hover:text-slate-300")}
      aria-label={saved ? "Unsave bar" : "Save bar"}
    >
      <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}

export function BarCard({
  bar,
  reports,
  dealsTonight,
  eventsTonight,
  latestVibe,
  matchedPrefs,
}: {
  bar: Bar;
  reports: WaitReport[];
  dealsTonight: Deal[];
  eventsTonight: BarEvent[];
  latestVibe: VibeCheck | null;
  matchedPrefs: string[];
}) {
  const router = useRouter();
  const { now } = useApp();
  const drinks = dealsTonight.filter((d) => d.category === "Drink Special");
  const food = dealsTonight.filter((d) => d.category === "Food Special");
  const promos = dealsTonight.filter((d) => d.category === "Promo/Cover Deal");

  return (
    <article
      onClick={() => router.push(`/bars/${bar.id}`)}
      className="card cursor-pointer p-3.5 transition hover:ring-white/15 active:scale-[0.995]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link href={`/bars/${bar.id}`} onClick={(e) => e.stopPropagation()} className="truncate font-display text-[17px] font-bold text-white">
              {bar.name}
            </Link>
            <OpenBadge bar={bar} now={now} />
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-400">
            <span className="flex min-w-0 items-center gap-1 truncate">
              <MapPin size={12} className="shrink-0" />
              {bar.address.split(",")[0]}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <Clock size={12} />
              {tonightHoursLabel(bar.hours, new Date(now))}
            </span>
          </div>
        </div>
        <SaveButton barId={bar.id} />
      </div>

      {bar.tags.length > 0 && (
        <div className="no-scrollbar mt-2 flex gap-1 overflow-x-auto">
          {bar.tags.map((t) => (
            <span
              key={t}
              className={cn(
                "shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium",
                matchedPrefs.includes(t) ? "bg-cyan-400/15 text-cyan-200" : "bg-white/5 text-slate-400",
              )}
            >
              {matchedPrefs.includes(t) && "✓ "}
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3">
        <WaitPanels bar={bar} reports={reports} compact />
      </div>

      {(dealsTonight.length > 0 || eventsTonight.length > 0 || latestVibe) && (
        <div className="mt-2.5 space-y-1.5 text-xs">
          {drinks[0] && (
            <Row icon={<Wine size={13} className="text-amber-300" />}>
              <b className="text-slate-200">{drinks[0].price}</b> {drinks[0].title}
              {drinks.length > 1 && <span className="text-slate-500"> +{drinks.length - 1} more</span>}
            </Row>
          )}
          {food[0] && (
            <Row icon={<Utensils size={13} className="text-orange-300" />}>
              <b className="text-slate-200">{food[0].price}</b> {food[0].title}
            </Row>
          )}
          {promos[0] && (
            <Row icon={<Sparkles size={13} className="text-fuchsia-300" />}>
              {promos[0].title}
            </Row>
          )}
          {eventsTonight[0] && (
            <Row icon={<CalendarDays size={13} className="text-cyan-300" />}>
              {eventsTonight[0].title} <span className="text-slate-500">· {eventsTonight[0].cover}</span>
            </Row>
          )}
          {latestVibe && (
            <Row icon={<Music2 size={13} className="text-slate-400" />}>
              <span className={cn("rounded px-1 py-px text-[10.5px] font-semibold", CROWD_STYLE[latestVibe.crowd_level])}>{latestVibe.crowd_level}</span>{" "}
              <span className="text-slate-400">“{latestVibe.caption || latestVibe.music}”</span>{" "}
              <span className={isLive(latestVibe, now) ? "text-rose-300" : "text-slate-500"}>· {relTime(latestVibe.created_at, now)}</span>
            </Row>
          )}
        </div>
      )}
    </article>
  );
}

function Row({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-1.5 text-slate-300">
      <span className="mt-px shrink-0">{icon}</span>
      <span className="line-clamp-1">{children}</span>
    </div>
  );
}
