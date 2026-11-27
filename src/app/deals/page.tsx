"use client";
import { CalendarDays, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { DealItem, EventItem } from "@/components/Listings";
import { Chip, Empty, PageHeader, Section, cn } from "@/components/ui";
import { DAY_NAMES, DAY_SHORT, EVENT_CATEGORIES } from "@/lib/constants";
import { dealAppliesOn, eventsOnNight } from "@/lib/metrics";
import { dateForNightDay, nightOf } from "@/lib/time";

const CATS = ["All", "Drink Special", "Food Special", "Promo/Cover Deal", "Events"] as const;
type Cat = (typeof CATS)[number];
const CAT_LABEL: Record<Cat, string> = { All: "All", "Drink Special": "Drinks", "Food Special": "Food", "Promo/Cover Deal": "Promos & Cover", Events: "Events" };

export default function DealsPage() {
  const { data, now, ready } = useApp();
  const tonight = nightOf(new Date(now));
  const [day, setDay] = useState(tonight.day);
  const [cat, setCat] = useState<Cat>("All");
  const [eventCat, setEventCat] = useState<string | null>(null);

  const barName = useMemo(() => Object.fromEntries(data.bars.map((b) => [b.id, b.name])), [data.bars]);
  const date = dateForNightDay(day, new Date(now));

  const deals = useMemo(
    () =>
      cat === "Events"
        ? []
        : data.deals
            .filter((d) => barName[d.bar_id] && dealAppliesOn(d, day, date) && (cat === "All" || d.category === cat))
            .sort((a, b) => a.category.localeCompare(b.category) || barName[a.bar_id].localeCompare(barName[b.bar_id])),
    [data.deals, day, date, cat, barName],
  );
  const events = useMemo(
    () => (cat === "All" || cat === "Events" ? eventsOnNight(data.events, date).filter((e) => barName[e.bar_id] && (!eventCat || e.category === eventCat)) : []),
    [data.events, date, cat, eventCat, barName],
  );

  return (
    <>
      <PageHeader title="Deals & Events" subtitle={day === tonight.day ? `Tonight · ${DAY_NAMES[day]}` : `${DAY_NAMES[day]} · ${date}`} />

      <div className="sticky top-0 z-30 -mx-4 space-y-2.5 bg-ink-950/90 px-4 pt-1 pb-3 backdrop-blur-xl">
        <div className="grid grid-cols-7 gap-1">
          {DAY_SHORT.map((d, i) => (
            <button
              key={d}
              onClick={() => setDay(i)}
              className={cn(
                "rounded-xl py-2 text-center text-xs font-semibold ring-1 transition",
                day === i ? "bg-amber-400 text-ink-950 ring-amber-300" : "bg-white/5 text-slate-300 ring-white/10",
              )}
            >
              {d}
              {i === tonight.day && <span className={cn("block text-[9px] font-bold", day === i ? "text-ink-950/70" : "text-amber-300")}>TONIGHT</span>}
            </button>
          ))}
        </div>
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
          {CATS.map((c) => (
            <Chip key={c} active={cat === c} onClick={() => setCat(c)} size="sm" tone="cyan">
              {CAT_LABEL[c]}
            </Chip>
          ))}
        </div>
        {cat === "Events" && (
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
            <Chip size="sm" active={!eventCat} onClick={() => setEventCat(null)}>
              Any event
            </Chip>
            {EVENT_CATEGORIES.map((c) => (
              <Chip key={c} size="sm" active={eventCat === c} onClick={() => setEventCat(c)}>
                {c}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {!ready ? (
        <div className="card h-40 animate-pulse" />
      ) : (
        <>
          {(cat === "All" || cat === "Events") && (
            <Section title={`Events (${events.length})`}>
              {events.length ? (
                <div className="space-y-2">
                  {events.map((e) => (
                    <EventItem key={e.id} event={e} barName={barName[e.bar_id]} now={now} />
                  ))}
                </div>
              ) : (
                <Empty icon={<CalendarDays size={26} />} title="No events this night" />
              )}
            </Section>
          )}
          {cat !== "Events" && (
            <Section title={`Deals (${deals.length})`}>
              {deals.length ? (
                <div className="space-y-2">
                  {deals.map((d) => (
                    <DealItem key={d.id} deal={d} barName={barName[d.bar_id]} tonightDate={tonight.date} />
                  ))}
                </div>
              ) : (
                <Empty icon={<Tag size={26} />} title="No deals found" />
              )}
            </Section>
          )}
        </>
      )}
    </>
  );
}
