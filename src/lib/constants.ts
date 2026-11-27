import type { Capacity, CrowdLevel, DealCategory, EventCategory, MusicVibe } from "./types";

export const WAIT_BUCKETS = [
  { index: 0, label: "No Wait", short: "0m", minutes: 0 },
  { index: 1, label: "5–10 min", short: "5–10m", minutes: 7.5 },
  { index: 2, label: "15–20 min", short: "15–20m", minutes: 17.5 },
  { index: 3, label: "30–45 min", short: "30–45m", minutes: 37.5 },
  { index: 4, label: "45+ min", short: "45m+", minutes: 55 },
] as const;

export const CAPACITY_LEVELS: Capacity[] = ["Chill", "Busy", "Packed", "At Capacity"];
export const COVER_OPTIONS = ["Free", "$3", "$5", "$10", "$15"];

export const PREFERENCES = [
  "Cheap Drinks",
  "Live Music",
  "Chill / No Line",
  "Dance / DJ",
  "Late Night Food",
  "Patio",
  "Sports / Pool",
];

export const CROWD_LEVELS: CrowdLevel[] = ["Dead", "Warming Up", "Lively", "Packed"];
export const MUSIC_VIBES: MusicVibe[] = ["DJ / Dance", "Live Band", "TouchTunes / Jukebox", "Chill / Talking", "Sports"];
export const DEAL_CATEGORIES: DealCategory[] = ["Drink Special", "Food Special", "Promo/Cover Deal"];
export const EVENT_CATEGORIES: EventCategory[] = ["Live Music", "Trivia", "Pool / Dart Tournament", "DJ Set", "Watch Party"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const CAPTION_MAX = 140;
/** Crowd reports older than this drop out of the live average. */
export const CROWD_WINDOW_MIN = 120;
/** Staff updates older than this are shown as stale. */
export const STAFF_STALE_MIN = 120;

export const CAPACITY_STYLE: Record<Capacity, string> = {
  Chill: "text-emerald-300 bg-emerald-500/10 ring-emerald-400/30",
  Busy: "text-amber-300 bg-amber-500/10 ring-amber-400/30",
  Packed: "text-orange-300 bg-orange-500/10 ring-orange-400/30",
  "At Capacity": "text-rose-300 bg-rose-500/10 ring-rose-400/30",
};

export const CROWD_STYLE: Record<CrowdLevel, string> = {
  Dead: "text-slate-300 bg-slate-500/15",
  "Warming Up": "text-cyan-300 bg-cyan-500/15",
  Lively: "text-amber-300 bg-amber-500/15",
  Packed: "text-rose-300 bg-rose-500/15",
};

export function waitColor(index: number | null): string {
  if (index === null) return "text-slate-400";
  return ["text-emerald-300", "text-lime-300", "text-amber-300", "text-orange-300", "text-rose-300"][index];
}
