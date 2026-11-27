import type { DayHours } from "./types";

export const TZ = "America/New_York";
const DAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Wall-clock parts in Athens, OH (Eastern time) regardless of the viewer's timezone. */
export function athensParts(d: Date = new Date()) {
  const p: Record<string, string> = {};
  for (const x of partsFmt.formatToParts(d)) p[x.type] = x.value;
  const hour = Number(p.hour) % 24;
  return {
    day: DAY_INDEX[p.weekday] ?? 0,
    minutes: hour * 60 + Number(p.minute),
    date: `${p.year}-${p.month}-${p.day}`,
  };
}

/** "Tonight" rolls over at 4 AM, so 1 AM Saturday still counts as Friday night. */
export function nightOf(d: Date = new Date()) {
  return athensParts(new Date(d.getTime() - 4 * 3600_000));
}

/** The calendar date (YYYY-MM-DD) of the next occurrence of a weekday, counting tonight. */
export function dateForNightDay(day: number, now: Date = new Date()) {
  const tonight = nightOf(now);
  const offset = (day - tonight.day + 7) % 7;
  return nightOf(new Date(now.getTime() + offset * 86400_000)).date;
}

const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + (m || 0);
};

export function isOpenNow(hours: DayHours[], d: Date = new Date()): boolean {
  if (!hours?.length) return false;
  const { day, minutes } = athensParts(d);
  const today = hours[day];
  if (today) {
    const o = toMin(today[0]);
    let c = toMin(today[1]);
    if (c <= o) c += 1440;
    if (minutes >= o && minutes < c) return true;
  }
  const y = hours[(day + 6) % 7];
  if (y) {
    const o = toMin(y[0]);
    const c = toMin(y[1]);
    if (c <= o && minutes < c) return true;
  }
  return false;
}

export function fmtClock(s: string) {
  const [h, m] = s.split(":").map(Number);
  if (h === 0 && m === 0) return "Midnight";
  const suffix = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hh}:${String(m).padStart(2, "0")} ${suffix}` : `${hh} ${suffix}`;
}

export function hoursLabel(h: DayHours) {
  return h ? `${fmtClock(h[0])} – ${fmtClock(h[1])}` : "Closed";
}

export function tonightHoursLabel(hours: DayHours[], d: Date = new Date()) {
  return hoursLabel(hours?.[nightOf(d).day] ?? null);
}

export function minutesAgo(iso: string | null, now: number = Date.now()) {
  if (!iso) return Infinity;
  return (now - new Date(iso).getTime()) / 60000;
}

export function relTime(iso: string | null, now: number = Date.now()) {
  if (!iso) return "never";
  const m = Math.max(0, Math.round(minutesAgo(iso, now)));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const eventFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

export function fmtEventTime(iso: string, now: Date = new Date()) {
  const d = new Date(iso);
  if (nightOf(d).date === nightOf(now).date) return `Tonight · ${timeFmt.format(d)}`;
  return eventFmt.format(d);
}

/** Convert an Athens-local "YYYY-MM-DDTHH:MM" (from <input type=datetime-local>) to an ISO string. */
export function athensLocalToIso(local: string) {
  const guess = new Date(local + ":00Z");
  // offset between UTC and Athens wall time at that moment
  const p = athensParts(guess);
  const wall = Date.UTC(Number(p.date.slice(0, 4)), Number(p.date.slice(5, 7)) - 1, Number(p.date.slice(8, 10)), Math.floor(p.minutes / 60), p.minutes % 60);
  const offset = wall - guess.getTime();
  return new Date(guess.getTime() - offset).toISOString();
}

export function isoToAthensLocal(iso: string) {
  const p = athensParts(new Date(iso));
  const h = String(Math.floor(p.minutes / 60)).padStart(2, "0");
  const m = String(p.minutes % 60).padStart(2, "0");
  return `${p.date}T${h}:${m}`;
}
