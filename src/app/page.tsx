"use client";
import { ArrowDownUp, Beer, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BarCard } from "@/components/BarCard";
import { Chip, Empty, PageHeader, cn } from "@/components/ui";
import { DAY_NAMES } from "@/lib/constants";
import { activityScore, crowdEstimate, dealsTonight, effectiveWait, eventsOnNight, staffStatus } from "@/lib/metrics";
import { isOpenNow, nightOf } from "@/lib/time";

const FILTERS = ["Open Now", "Short Line (<15m)", "Drink Deals", "Food Deals", "Live Music/Events", "Matches My Preferences"] as const;
type Filter = (typeof FILTERS)[number];
const SORTS = ["Shortest Wait", "Most Active Vibe", "A–Z"] as const;
type Sort = (typeof SORTS)[number];

export default function TonightPage() {
  const { data, now, profile, ready } = useApp();
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Filter[]>([]);
  const [sort, setSort] = useState<Sort>("Shortest Wait");
  const night = nightOf(new Date(now));

  const rows = useMemo(() => {
    const nowDate = new Date(now);
    const tonightDeals = dealsTonight(data.deals, nowDate);
    const tonightEvents = eventsOnNight(data.events, night.date);
    const prefs = profile?.preferences ?? [];
    return data.bars.map((bar) => {
      const reports = data.waitReports.filter((r) => r.bar_id === bar.id);
      const deals = tonightDeals.filter((d) => d.bar_id === bar.id);
      const events = tonightEvents.filter((e) => e.bar_id === bar.id);
      const vibes = data.vibeChecks.filter((v) => v.bar_id === bar.id && !v.hidden).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const latestVibe = vibes[0] && now - new Date(vibes[0].created_at).getTime() < 6 * 3600_000 ? vibes[0] : null;
      const wait = effectiveWait(staffStatus(bar, now), crowdEstimate(reports, now));
      const allDeals = data.deals.filter((d) => d.bar_id === bar.id);
      const menu = data.menuItems.filter((m) => m.bar_id === bar.id);
      return {
        bar,
        reports,
        deals,
        events,
        latestVibe,
        wait,
        open: isOpenNow(bar.hours, nowDate),
        activity: activityScore(bar, data, now),
        matched: bar.tags.filter((t) => prefs.includes(t)),
        haystack: [bar.name, bar.music, bar.description, ...bar.tags, ...allDeals.map((d) => `${d.title} ${d.details}`), ...events.map((e) => `${e.title} ${e.category}`), ...vibes.slice(0, 5).map((v) => v.music), ...menu.map((m) => m.name)]
          .join(" ")
          .toLowerCase(),
      };
    });
  }, [data, now, profile, night.date]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (needle && !r.haystack.includes(needle)) return false;
      for (const f of filters) {
        if (f === "Open Now" && !r.open) return false;
        if (f === "Short Line (<15m)" && (r.wait === null || r.wait >= 15)) return false;
        if (f === "Drink Deals" && !r.deals.some((d) => d.category === "Drink Special")) return false;
        if (f === "Food Deals" && !r.deals.some((d) => d.category === "Food Special")) return false;
        if (f === "Live Music/Events" && r.events.length === 0 && !r.bar.tags.includes("Live Music")) return false;
        if (f === "Matches My Preferences" && r.matched.length === 0) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      if (sort === "A–Z") return a.bar.name.localeCompare(b.bar.name);
      if (sort === "Most Active Vibe") return b.activity - a.activity || a.bar.name.localeCompare(b.bar.name);
      // Shortest wait: open bars first, unknown waits last
      if (a.open !== b.open) return a.open ? -1 : 1;
      const aw = a.wait ?? 999;
      const bw = b.wait ?? 999;
      return aw - bw || a.bar.name.localeCompare(b.bar.name);
    });
    return list;
  }, [rows, q, filters, sort]);

  const toggle = (f: Filter) => setFilters((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));
  const openCount = rows.filter((r) => r.open).length;

  return (
    <>
      <PageHeader
        title={
          <>
            What&apos;s the <span className="text-amber-300">Move?</span>
          </>
        }
        subtitle={`Athens, OH · ${DAY_NAMES[night.day]} night · ${openCount} open now`}
      />

      <div className="sticky top-0 z-30 -mx-4 bg-ink-950/90 px-4 pt-1 pb-3 backdrop-blur-xl">
        <div className="relative">
          <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bars, deals, music…" className="input pr-9 pl-10" aria-label="Search" />
          {q && (
            <button onClick={() => setQ("")} className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-white" aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
          {FILTERS.map((f) => (
            <Chip key={f} active={filters.includes(f)} onClick={() => toggle(f)} size="sm" tone={f === "Matches My Preferences" ? "cyan" : "amber"}>
              {f}
            </Chip>
          ))}
        </div>
        <div className="mt-2.5 flex items-center gap-2 text-xs">
          <ArrowDownUp size={13} className="text-slate-500" />
          <div className="flex rounded-lg bg-white/5 p-0.5 ring-1 ring-white/10">
            {SORTS.map((s) => (
              <button
                key={s}
                onClick={() => setSort(s)}
                className={cn("rounded-md px-2.5 py-1 font-semibold transition", sort === s ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200")}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filters.includes("Matches My Preferences") && !profile?.preferences?.length && (
        <p className="mb-3 rounded-xl bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200 ring-1 ring-cyan-400/20">Set your preferences in Profile to use this filter.</p>
      )}

      {!ready ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card h-48 animate-pulse" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <Empty icon={<Beer size={32} />} title="No bars match">
          Try removing a filter or searching something else.
        </Empty>
      ) : (
        <div className="space-y-3">
          {shown.map((r) => (
            <BarCard key={r.bar.id} bar={r.bar} reports={r.reports} dealsTonight={r.deals} eventsTonight={r.events} latestVibe={r.latestVibe} matchedPrefs={r.matched} />
          ))}
        </div>
      )}
    </>
  );
}
