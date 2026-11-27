"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Camera, CalendarDays, Clock, MapPin, Music2, Plus, Settings, Tag, Utensils } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { OpenBadge, SaveButton } from "@/components/BarCard";
import { DealItem, EventItem, MenuList } from "@/components/Listings";
import { Empty, Section, Tabs, cn } from "@/components/ui";
import { VibeCard } from "@/components/VibeCard";
import { WaitPanels } from "@/components/WaitPanels";
import { DAY_NAMES, WAIT_BUCKETS } from "@/lib/constants";
import { dealAppliesOn } from "@/lib/metrics";
import { hoursLabel, nightOf, relTime } from "@/lib/time";

type Tab = "overview" | "vibes" | "deals" | "menu";

export default function BarPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, now, ready, quickPost, profile } = useApp();
  const [tab, setTab] = useState<Tab>("overview");
  const bar = data.bars.find((b) => b.id === id || b.slug === id);

  const d = useMemo(() => {
    if (!bar) return null;
    const night = nightOf(new Date(now));
    const deals = data.deals.filter((x) => x.bar_id === bar.id);
    return {
      night,
      reports: data.waitReports.filter((r) => r.bar_id === bar.id),
      recentReports: data.waitReports
        .filter((r) => r.bar_id === bar.id && now - new Date(r.created_at).getTime() < 2 * 3600_000)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      vibes: data.vibeChecks.filter((v) => v.bar_id === bar.id && !v.hidden).sort((a, b) => b.created_at.localeCompare(a.created_at)),
      dealsTonight: deals.filter((x) => dealAppliesOn(x, night.day, night.date)),
      dealsOther: deals.filter((x) => !dealAppliesOn(x, night.day, night.date)),
      events: data.events.filter((e) => e.bar_id === bar.id && new Date(e.starts_at).getTime() > now - 4 * 3600_000).sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
      menu: data.menuItems.filter((m) => m.bar_id === bar.id),
    };
  }, [bar, data, now]);

  if (!ready) return <div className="card mt-6 h-64 animate-pulse" />;
  if (!bar || !d)
    return (
      <div className="pt-10">
        <Empty title="Bar not found">
          <Link href="/" className="text-amber-300">
            Back to tonight
          </Link>
        </Empty>
      </div>
    );

  const canManage = profile && (profile.role === "super_admin" || (profile.role === "venue_admin" && profile.assigned_bar_id === bar.id));

  return (
    <>
      <div className="flex items-center justify-between pt-4">
        <button onClick={() => (history.length > 1 ? router.back() : router.push("/"))} className="-ml-2 rounded-full p-2 text-slate-300 hover:bg-white/5" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="flex items-center gap-1">
          {canManage && (
            <Link href={profile.role === "super_admin" ? `/admin?bar=${bar.id}` : "/manage"} className="btn-ghost px-2.5 py-1.5 text-xs">
              <Settings size={14} /> Manage
            </Link>
          )}
          <SaveButton barId={bar.id} />
        </div>
      </div>

      <div className="mt-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[28px] leading-tight font-bold text-white">{bar.name}</h1>
          <OpenBadge bar={bar} now={now} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-400">
          <a href={`https://maps.google.com/?q=${encodeURIComponent(bar.address)}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-slate-200">
            <MapPin size={14} /> {bar.address.replace(", Athens, OH 45701", "")}
          </a>
          <span className="flex items-center gap-1">
            <Clock size={14} /> Tonight {hoursLabel(bar.hours[d.night.day] ?? null)}
          </span>
          <span>{bar.price_level}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {bar.tags.map((t) => (
            <span key={t} className="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] font-medium text-slate-300">
              {t}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview & Wait" },
            { id: "vibes", label: "Vibe Checks", count: d.vibes.length },
            { id: "deals", label: "Deals & Events", count: d.dealsTonight.length + d.events.length },
            { id: "menu", label: "Menu" },
          ]}
        />
      </div>

      {tab === "overview" && (
        <div className="pt-4">
          <WaitPanels bar={bar} reports={d.reports} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => quickPost.show(bar.id)} className="btn-primary">
              <Plus size={16} /> Log wait time
            </button>
            <button onClick={() => quickPost.show(bar.id)} className="btn-cyan">
              <Camera size={16} /> Vibe Check
            </button>
          </div>

          {d.recentReports.length > 0 && (
            <Section title="Recent crowd reports (2h)">
              <div className="card divide-y divide-white/[0.05]">
                {d.recentReports.slice(0, 6).map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-3.5 py-2 text-sm">
                    <span className="text-slate-200">
                      {WAIT_BUCKETS[r.bucket].label}
                      {r.is_confirmation && <span className="ml-1.5 text-[11px] text-emerald-400">✓ confirmed</span>}
                    </span>
                    <span className="text-xs text-slate-500">{relTime(r.created_at, now)}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          <Section title="About">
            <p className="text-[15px] leading-relaxed text-slate-300">{bar.description}</p>
            {bar.music && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-400">
                <Music2 size={14} /> Usually: {bar.music}
              </p>
            )}
          </Section>

          {(d.dealsTonight.length > 0 || d.events.some((e) => nightOf(new Date(e.starts_at)).date === d.night.date)) && (
            <Section title="Tonight" action={<button onClick={() => setTab("deals")} className="text-xs font-semibold text-amber-300">All deals →</button>}>
              <div className="space-y-2">
                {d.events
                  .filter((e) => nightOf(new Date(e.starts_at)).date === d.night.date)
                  .map((e) => (
                    <EventItem key={e.id} event={e} now={now} />
                  ))}
                {d.dealsTonight.map((x) => (
                  <DealItem key={x.id} deal={x} tonightDate={d.night.date} />
                ))}
              </div>
            </Section>
          )}

          <Section title="Hours">
            <div className="card divide-y divide-white/[0.05] text-sm">
              {DAY_NAMES.map((name, i) => (
                <div key={name} className={cn("flex justify-between px-3.5 py-2", i === d.night.day ? "font-semibold text-amber-200" : "text-slate-300")}>
                  <span>{name}</span>
                  <span>{hoursLabel(bar.hours[i] ?? null)}</span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      )}

      {tab === "vibes" && (
        <div className="space-y-3 pt-4">
          <button onClick={() => quickPost.show(bar.id)} className="btn-cyan w-full">
            <Camera size={16} /> Post a Vibe Check here
          </button>
          {d.vibes.length === 0 ? (
            <Empty icon={<Camera size={30} />} title="No Vibe Checks yet">
              Be the first to show what it&apos;s like inside.
            </Empty>
          ) : (
            d.vibes.map((v) => <VibeCard key={v.id} vibe={v} showBar={false} />)
          )}
        </div>
      )}

      {tab === "deals" && (
        <div className="pt-2">
          <Section title={`Tonight's deals (${DAY_NAMES[d.night.day]})`}>
            {d.dealsTonight.length ? (
              <div className="space-y-2">
                {d.dealsTonight.map((x) => (
                  <DealItem key={x.id} deal={x} tonightDate={d.night.date} />
                ))}
              </div>
            ) : (
              <Empty icon={<Tag size={26} />} title="No deals tonight" />
            )}
          </Section>
          <Section title="Upcoming events">
            {d.events.length ? (
              <div className="space-y-2">
                {d.events.map((e) => (
                  <EventItem key={e.id} event={e} now={now} />
                ))}
              </div>
            ) : (
              <Empty icon={<CalendarDays size={26} />} title="No upcoming events" />
            )}
          </Section>
          {d.dealsOther.length > 0 && (
            <Section title="Other days">
              <div className="space-y-2">
                {d.dealsOther.map((x) => (
                  <DealItem key={x.id} deal={x} tonightDate={d.night.date} />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}

      {tab === "menu" && (
        <div className="pt-4">
          {d.menu.length || bar.menu_photo_url ? (
            <MenuList items={d.menu} photoUrl={bar.menu_photo_url} />
          ) : (
            <Empty icon={<Utensils size={26} />} title="No menu posted yet" />
          )}
        </div>
      )}
    </>
  );
}
