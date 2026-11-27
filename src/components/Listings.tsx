"use client";
import Link from "next/link";
import Image from "next/image";
import { CalendarDays, Disc3, Mic2, Sparkles, Target, Trophy, Tv, Utensils, Wine } from "lucide-react";
import { DAY_SHORT } from "@/lib/constants";
import { fmtEventTime } from "@/lib/time";
import type { BarEvent, Deal, DealCategory, EventCategory, MenuItem } from "@/lib/types";
import { cn } from "./ui";

const DEAL_STYLE: Record<DealCategory, { icon: typeof Wine; cls: string }> = {
  "Drink Special": { icon: Wine, cls: "bg-amber-400/15 text-amber-300" },
  "Food Special": { icon: Utensils, cls: "bg-orange-400/15 text-orange-300" },
  "Promo/Cover Deal": { icon: Sparkles, cls: "bg-fuchsia-400/15 text-fuchsia-300" },
};

const EVENT_ICON: Record<EventCategory, typeof Mic2> = {
  "Live Music": Mic2,
  Trivia: Trophy,
  "Pool / Dart Tournament": Target,
  "DJ Set": Disc3,
  "Watch Party": Tv,
};

/** "Thursdays", "Mon & Wed", "Daily 4–7 PM", "Tonight Only"… */
export function dealSchedule(d: Deal, tonightDate?: string) {
  let days: string;
  if (d.one_off_date) days = d.one_off_date === tonightDate ? "Tonight Only" : `Only ${d.one_off_date}`;
  else if (d.days.length === 7) days = "Daily";
  else if (d.days.length === 1) days = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][d.days[0]];
  else if (d.days.length === 0) days = "No days set";
  else days = [...d.days].sort().map((x) => DAY_SHORT[x]).join(", ");
  const time = d.time_label?.replace(/^Daily\s*/i, "");
  return time ? `${days} · ${time}` : days;
}

export function DealItem({ deal, barName, tonightDate, actions }: { deal: Deal; barName?: string; tonightDate?: string; actions?: React.ReactNode }) {
  const s = DEAL_STYLE[deal.category];
  const Icon = s.icon;
  return (
    <div className="card flex gap-3 p-3">
      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", s.cls)}>
        <Icon size={19} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-white">{deal.title}</div>
            {barName && (
              <Link href={`/bars/${deal.bar_id}`} className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
                {barName}
              </Link>
            )}
          </div>
          {deal.price && <div className="shrink-0 font-display text-sm font-bold text-amber-300">{deal.price}</div>}
        </div>
        <div className="mt-0.5 text-xs text-slate-400">
          {deal.category} · {dealSchedule(deal, tonightDate)}
        </div>
        {deal.details && <div className="mt-1 text-[13px] text-slate-300">{deal.details}</div>}
        {actions && <div className="mt-2 flex gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function EventItem({ event, barName, now, actions }: { event: BarEvent; barName?: string; now: number; actions?: React.ReactNode }) {
  const Icon = EVENT_ICON[event.category] ?? CalendarDays;
  return (
    <div className="card flex gap-3 p-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300">
        <Icon size={19} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-white">{event.title}</div>
        {barName && (
          <Link href={`/bars/${event.bar_id}`} className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
            {barName}
          </Link>
        )}
        <div className="mt-0.5 text-xs text-slate-400">
          {event.category} · {fmtEventTime(event.starts_at, new Date(now))} · Cover: {event.cover || "Free"}
        </div>
        {event.description && <div className="mt-1 text-[13px] text-slate-300">{event.description}</div>}
        {actions && <div className="mt-2 flex gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function groupMenu(items: MenuItem[]) {
  const groups = new Map<string, MenuItem[]>();
  for (const m of [...items].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))) {
    const k = m.category || "Other";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(m);
  }
  return [...groups.entries()];
}

export function MenuList({ items, photoUrl, renderActions }: { items: MenuItem[]; photoUrl?: string | null; renderActions?: (m: MenuItem) => React.ReactNode }) {
  return (
    <div className="space-y-5">
      {photoUrl && (
        <a href={photoUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl ring-1 ring-white/10">
          <div className="relative aspect-[4/3] w-full">
            <Image src={photoUrl} alt="Menu photo" fill sizes="448px" className="object-cover" unoptimized={photoUrl.startsWith("data:")} />
          </div>
        </a>
      )}
      {groupMenu(items).map(([cat, list]) => (
        <div key={cat}>
          <h3 className="mb-2 text-xs font-bold tracking-widest text-amber-300/80 uppercase">{cat}</h3>
          <div className="card divide-y divide-white/[0.05]">
            {list.map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <div className="font-medium text-slate-100">{m.name}</div>
                  {m.description && <div className="text-xs text-slate-400">{m.description}</div>}
                  {renderActions && <div className="mt-1.5 flex gap-2">{renderActions(m)}</div>}
                </div>
                {m.price !== null && <div className="shrink-0 font-display font-semibold text-slate-200">${m.price.toFixed(2)}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
