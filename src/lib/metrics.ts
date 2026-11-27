import { CROWD_WINDOW_MIN, STAFF_STALE_MIN, WAIT_BUCKETS } from "./constants";
import { minutesAgo, nightOf, dateForNightDay } from "./time";
import type { AppData, Bar, BarEvent, Deal, VibeCheck, WaitReport } from "./types";

export function bucketFromMinutes(min: number) {
  let best = 0;
  for (const b of WAIT_BUCKETS) if (Math.abs(b.minutes - min) < Math.abs(WAIT_BUCKETS[best].minutes - min)) best = b.index;
  return best;
}

export interface CrowdEstimate {
  minutes: number;
  bucket: number;
  count: number;
  lastAt: string | null;
}

/**
 * Weighted average of crowd reports from the last 2 hours. Newer reports count
 * more (linear decay to a 15% floor); anything older than 2h is excluded.
 */
export function crowdEstimate(reports: WaitReport[], now = Date.now()): CrowdEstimate | null {
  let wSum = 0;
  let vSum = 0;
  let count = 0;
  let lastAt: string | null = null;
  for (const r of reports) {
    const age = minutesAgo(r.created_at, now);
    if (age < 0 || age > CROWD_WINDOW_MIN) continue;
    const w = Math.max(0.15, 1 - age / CROWD_WINDOW_MIN);
    wSum += w;
    vSum += w * WAIT_BUCKETS[r.bucket].minutes;
    count++;
    if (!lastAt || r.created_at > lastAt) lastAt = r.created_at;
  }
  if (!count) return null;
  const minutes = vSum / wSum;
  return { minutes, bucket: bucketFromMinutes(minutes), count, lastAt };
}

export interface StaffStatus {
  bucket: number;
  capacity: Bar["capacity_status"];
  cover: string | null;
  updatedAt: string;
  stale: boolean;
}

export function staffStatus(bar: Bar, now = Date.now()): StaffStatus | null {
  if (bar.staff_wait_bucket === null || bar.staff_wait_bucket === undefined || !bar.staff_updated_at) return null;
  return {
    bucket: bar.staff_wait_bucket,
    capacity: bar.capacity_status,
    cover: bar.cover_charge,
    updatedAt: bar.staff_updated_at,
    stale: minutesAgo(bar.staff_updated_at, now) > STAFF_STALE_MIN,
  };
}

export function isMismatch(staff: StaffStatus | null, crowd: CrowdEstimate | null) {
  return !!staff && !staff.stale && !!crowd && Math.abs(staff.bucket - crowd.bucket) >= 2;
}

/** Best current guess in minutes: fresh staff update first, then crowd, else null. */
export function effectiveWait(staff: StaffStatus | null, crowd: CrowdEstimate | null): number | null {
  if (staff && !staff.stale) return WAIT_BUCKETS[staff.bucket].minutes;
  if (crowd) return crowd.minutes;
  return null;
}

export function dealAppliesOn(deal: Deal, day: number, date: string) {
  if (deal.one_off_date) return deal.one_off_date === date;
  return deal.days.includes(day);
}

export function dealsTonight(deals: Deal[], now = new Date()) {
  const n = nightOf(now);
  return deals.filter((d) => dealAppliesOn(d, n.day, n.date));
}

export function eventsOnNight(events: BarEvent[], date: string) {
  return events.filter((e) => nightOf(new Date(e.starts_at)).date === date).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export function eventsForDay(events: BarEvent[], day: number, now = new Date()) {
  return eventsOnNight(events, dateForNightDay(day, now));
}

export function isLive(v: VibeCheck, now = Date.now()) {
  return minutesAgo(v.created_at, now) < 120;
}

export function freshness(v: VibeCheck, now = Date.now()): "Live" | "Earlier Tonight" | "Older" {
  const m = minutesAgo(v.created_at, now);
  if (m < 120) return "Live";
  if (m < 360) return "Earlier Tonight";
  return "Older";
}

const CROWD_SCORE = { Dead: 0, "Warming Up": 1, Lively: 2, Packed: 3 } as const;
const CAP_SCORE = { Chill: 0, Busy: 2, Packed: 3, "At Capacity": 4 } as const;

/** Rough "how much is happening here" score for the Most Active Vibe sort. */
export function activityScore(bar: Bar, data: AppData, now = Date.now()) {
  let s = 0;
  for (const v of data.vibeChecks) {
    if (v.bar_id !== bar.id || v.hidden) continue;
    const age = minutesAgo(v.created_at, now);
    if (age > 360) continue;
    s += (2 + CROWD_SCORE[v.crowd_level]) * (age < 120 ? 1 : 0.4);
  }
  for (const r of data.waitReports) {
    if (r.bar_id === bar.id && minutesAgo(r.created_at, now) <= CROWD_WINDOW_MIN) s += 0.75 + r.bucket * 0.25;
  }
  const st = staffStatus(bar, now);
  if (st && !st.stale && st.capacity) s += CAP_SCORE[st.capacity];
  return s;
}
