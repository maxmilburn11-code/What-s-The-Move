"use client";
import seed from "@/data/seed.json";
import { blobToDataUrl, compressImage } from "@/lib/image";
import { athensLocalToIso, nightOf } from "@/lib/time";
import type { AppData, Bar, DataStore, DayHours, Deal, BarEvent, MenuItem, Profile, Role, VibeCheck, WaitReport } from "@/lib/types";

const KEY = "wtm-demo-v2";
const SHIFT_AFTER_MS = 6 * 3600_000;

type DemoUser = Profile & { password: string };
interface DemoState {
  seededAt: number;
  data: AppData;
  users: DemoUser[];
  currentUserId: string | null;
}

const rid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
const isoAgo = (min: number, now: number) => new Date(now - min * 60000).toISOString();

function addDays(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const DEMO_ACCOUNTS = {
  user: "demo-user-0000-0000-000000000001",
  venue: "demo-user-0000-0000-000000000002",
  admin: "demo-user-0000-0000-000000000003",
};

function stripPassword(u: DemoUser): Profile {
  const p: Partial<DemoUser> = { ...u };
  delete p.password;
  return structuredClone(p as Profile);
}

function buildInitial(now = Date.now()): DemoState {
  const tonight = nightOf(new Date(now)).date;
  const data: AppData = { bars: [], deals: [], events: [], menuItems: [], waitReports: [], vibeChecks: [] };
  for (const b of seed.bars) {
    data.bars.push({
      id: b.id,
      slug: b.slug,
      name: b.name,
      address: b.address,
      description: b.description,
      tags: b.tags,
      music: b.music,
      price_level: b.price_level,
      hours: b.hours as DayHours[],
      image_url: null,
      menu_photo_url: null,
      staff_wait_bucket: b.staff ? b.staff.bucket : null,
      capacity_status: (b.staff?.capacity as Bar["capacity_status"]) ?? null,
      cover_charge: b.staff?.cover ?? null,
      staff_updated_at: b.staff ? isoAgo(b.staff.minutesAgo, now) : null,
    });
    for (const d of b.deals)
      data.deals.push({ id: d.id, bar_id: b.id, title: d.title, category: d.category as Deal["category"], days: d.days, time_label: d.time_label, one_off_date: null, price: d.price, details: d.details });
    for (const e of b.events)
      data.events.push({
        id: e.id,
        bar_id: b.id,
        title: e.title,
        category: e.category as BarEvent["category"],
        starts_at: athensLocalToIso(`${addDays(tonight, e.dayOffset)}T${e.time}`),
        cover: e.cover,
        description: e.description,
      });
    for (const m of b.menu)
      data.menuItems.push({ id: m.id, bar_id: b.id, category: m.category, name: m.name, price: m.price, description: m.description, sort_order: m.sort_order });
    for (const w of b.waits)
      data.waitReports.push({ id: w.id, bar_id: b.id, user_id: null, bucket: w.bucket, is_confirmation: false, created_at: isoAgo(w.minutesAgo, now) });
    for (const v of b.vibes)
      data.vibeChecks.push({
        id: v.id,
        bar_id: b.id,
        user_id: null,
        author_name: v.author,
        photo_url: null,
        crowd_level: v.crowd as VibeCheck["crowd_level"],
        music: v.music as VibeCheck["music"],
        caption: v.caption,
        flag_count: 0,
        hidden: false,
        created_at: isoAgo(v.minutesAgo, now),
      });
  }
  // One pre-flagged post so the moderation queue has something to show.
  data.vibeChecks.push({
    id: "demo-flagged-vibe",
    bar_id: data.bars[1].id,
    user_id: null,
    author_name: "Anon",
    photo_url: null,
    crowd_level: "Lively",
    music: "DJ / Dance",
    caption: "this bar sucks lol (spam test post)",
    flag_count: 2,
    hidden: false,
    created_at: isoAgo(75, now),
  });

  const created = new Date(now).toISOString();
  const base = { phone: "740-555-0100", saved_bar_ids: [] as string[], agreed_terms_at: created, created_at: created, password: "demo1234" };
  const users: DemoUser[] = [
    { ...base, id: DEMO_ACCOUNTS.user, full_name: "Demo Student", email: "student@demo.app", preferences: ["Cheap Drinks", "Live Music"], saved_bar_ids: [data.bars[6].id], role: "user", assigned_bar_id: null },
    { ...base, id: DEMO_ACCOUNTS.venue, full_name: "Pub Manager", email: "venue@demo.app", preferences: [], role: "venue_admin", assigned_bar_id: data.bars[0].id },
    { ...base, id: DEMO_ACCOUNTS.admin, full_name: "Platform Admin", email: "admin@demo.app", preferences: [], role: "super_admin", assigned_bar_id: null },
    { ...base, id: "demo-user-0000-0000-000000000004", full_name: "Riley Bouncer", email: "riley@demo.app", phone: "740-555-0144", preferences: ["Dance / DJ"], role: "user", assigned_bar_id: null },
  ];
  return { seededAt: now, data, users, currentUserId: DEMO_ACCOUNTS.user };
}

/** Keep demo data feeling "live": if the saved state is old, slide every timestamp forward. */
function shiftForward(s: DemoState, now = Date.now()) {
  const delta = now - s.seededAt;
  if (delta < SHIFT_AFTER_MS) return s;
  const shift = (iso: string) => new Date(new Date(iso).getTime() + delta).toISOString();
  const d = s.data;
  d.bars.forEach((b) => {
    if (b.staff_updated_at) b.staff_updated_at = shift(b.staff_updated_at);
  });
  d.events.forEach((e) => (e.starts_at = shift(e.starts_at)));
  d.waitReports.forEach((r) => (r.created_at = shift(r.created_at)));
  d.vibeChecks.forEach((v) => (v.created_at = shift(v.created_at)));
  s.seededAt = now;
  return s;
}

/** Local, in-browser implementation used when Supabase is not configured (or Demo Mode is toggled on). */
export class DemoStore implements DataStore {
  readonly mode = "demo" as const;
  private s: DemoState;
  private listeners = new Set<() => void>();

  constructor() {
    this.s = this.read();
  }

  private read(): DemoState {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
      if (raw) return shiftForward(JSON.parse(raw) as DemoState);
    } catch {
      /* ignore corrupt/blocked storage */
    }
    return buildInitial();
  }

  private save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      // Quota exceeded (likely photos): drop photo data from older posts and retry once.
      try {
        this.s.data.vibeChecks.slice(5).forEach((v) => {
          if (v.photo_url?.startsWith("data:")) v.photo_url = null;
        });
        window.localStorage.setItem(KEY, JSON.stringify(this.s));
      } catch {
        /* keep in memory only */
      }
    }
  }

  private me(): DemoUser | null {
    return this.s.users.find((u) => u.id === this.s.currentUserId) ?? null;
  }
  private requireMe() {
    const me = this.me();
    if (!me) throw new Error("Please log in first.");
    return me;
  }
  private emit() {
    this.save();
    this.listeners.forEach((l) => l());
  }

  reset() {
    this.s = buildInitial();
    this.emit();
  }

  /** Demo-only: sign in as one of the preset accounts. */
  switchAccount(id: string) {
    this.s.currentUserId = id;
    this.emit();
  }

  async load(): Promise<AppData> {
    return structuredClone(this.s.data);
  }

  async getProfile(): Promise<Profile | null> {
    const me = this.me();
    return me ? stripPassword(me) : null;
  }

  async signUp(i: Parameters<DataStore["signUp"]>[0]) {
    const email = i.email.trim().toLowerCase();
    if (this.s.users.some((u) => u.email === email)) throw new Error("An account with that email already exists.");
    const now = new Date().toISOString();
    const u: DemoUser = {
      id: rid(),
      full_name: i.fullName.trim(),
      email,
      phone: i.phone.trim(),
      preferences: i.preferences,
      saved_bar_ids: [],
      role: "user",
      assigned_bar_id: null,
      agreed_terms_at: i.agreedTerms ? now : null,
      created_at: now,
      password: i.password,
    };
    this.s.users.push(u);
    this.s.currentUserId = u.id;
    this.emit();
  }

  async signIn(email: string, password: string) {
    const u = this.s.users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || u.password !== password) throw new Error("Invalid email or password. (Demo accounts use password demo1234.)");
    this.s.currentUserId = u.id;
    this.emit();
  }

  async signOut() {
    this.s.currentUserId = null;
    this.emit();
  }

  async deleteAccount() {
    const me = this.requireMe();
    this.s.users = this.s.users.filter((u) => u.id !== me.id);
    this.s.data.vibeChecks = this.s.data.vibeChecks.filter((v) => v.user_id !== me.id);
    this.s.data.waitReports = this.s.data.waitReports.filter((r) => r.user_id !== me.id);
    this.s.currentUserId = null;
    this.emit();
  }

  async updateMyProfile(patch: Parameters<DataStore["updateMyProfile"]>[0]) {
    Object.assign(this.requireMe(), patch);
    this.emit();
  }

  onAuthChange(cb: () => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  async addWaitReport(barId: string, bucket: number, isConfirmation = false) {
    const me = this.requireMe();
    const r: WaitReport = { id: rid(), bar_id: barId, user_id: me.id, bucket, is_confirmation: isConfirmation, created_at: new Date().toISOString() };
    this.s.data.waitReports.push(r);
    this.emit();
  }

  async postVibe(v: Parameters<DataStore["postVibe"]>[0]) {
    const me = this.requireMe();
    // Demo photos live in localStorage, so squeeze them harder than the 500 KB cloud limit.
    const photo_url = v.photo ? await blobToDataUrl(await compressImage(v.photo, 200 * 1024)) : null;
    this.s.data.vibeChecks.unshift({
      id: rid(),
      bar_id: v.bar_id,
      user_id: me.id,
      author_name: me.full_name.split(" ")[0] || "Someone",
      photo_url,
      crowd_level: v.crowd_level,
      music: v.music,
      caption: v.caption.slice(0, 140),
      flag_count: 0,
      hidden: false,
      created_at: new Date().toISOString(),
    });
    this.emit();
  }

  async flagVibe(id: string) {
    this.requireMe();
    const v = this.s.data.vibeChecks.find((x) => x.id === id);
    if (v) {
      v.flag_count++;
      if (v.flag_count >= 3) v.hidden = true;
    }
    this.emit();
  }

  async updateStaffStatus(barId: string, u: Parameters<DataStore["updateStaffStatus"]>[1]) {
    const b = this.s.data.bars.find((x) => x.id === barId);
    if (!b) throw new Error("Bar not found");
    Object.assign(b, u, { staff_updated_at: new Date().toISOString() });
    this.emit();
  }

  private upsert<T extends { id: string }>(list: T[], item: Omit<T, "id"> & { id?: string }) {
    if (item.id) {
      const i = list.findIndex((x) => x.id === item.id);
      if (i >= 0) list[i] = { ...list[i], ...item } as T;
    } else list.push({ ...item, id: rid() } as T);
    this.emit();
  }
  private remove<T extends { id: string }>(list: T[], id: string) {
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list.splice(i, 1);
    this.emit();
  }

  async saveDeal(d: Omit<Deal, "id"> & { id?: string }) {
    this.upsert(this.s.data.deals, d);
  }
  async deleteDeal(id: string) {
    this.remove(this.s.data.deals, id);
  }
  async saveEvent(e: Omit<BarEvent, "id"> & { id?: string }) {
    this.upsert(this.s.data.events, e);
  }
  async deleteEvent(id: string) {
    this.remove(this.s.data.events, id);
  }
  async saveMenuItem(m: Omit<MenuItem, "id"> & { id?: string }) {
    this.upsert(this.s.data.menuItems, m);
  }
  async deleteMenuItem(id: string) {
    this.remove(this.s.data.menuItems, id);
  }
  async uploadMenuPhoto(barId: string, file: Blob) {
    const b = this.s.data.bars.find((x) => x.id === barId);
    if (!b) throw new Error("Bar not found");
    b.menu_photo_url = await blobToDataUrl(await compressImage(file, 300 * 1024));
    this.emit();
  }

  async saveBar(b: Partial<Bar> & { name: string }) {
    if (b.id) {
      const cur = this.s.data.bars.find((x) => x.id === b.id);
      if (cur) Object.assign(cur, b);
    } else {
      this.s.data.bars.push({
        id: rid(),
        slug: b.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.random().toString(36).slice(2, 6),
        name: b.name,
        address: b.address ?? "",
        description: b.description ?? "",
        tags: b.tags ?? [],
        music: b.music ?? "",
        price_level: b.price_level ?? "$",
        hours: b.hours ?? [null, null, null, null, null, null, null],
        image_url: null,
        menu_photo_url: null,
        staff_wait_bucket: null,
        capacity_status: null,
        cover_charge: null,
        staff_updated_at: null,
      });
    }
    this.emit();
  }

  async deleteBar(id: string) {
    const d = this.s.data;
    d.bars = d.bars.filter((b) => b.id !== id);
    d.deals = d.deals.filter((x) => x.bar_id !== id);
    d.events = d.events.filter((x) => x.bar_id !== id);
    d.menuItems = d.menuItems.filter((x) => x.bar_id !== id);
    d.waitReports = d.waitReports.filter((x) => x.bar_id !== id);
    d.vibeChecks = d.vibeChecks.filter((x) => x.bar_id !== id);
    this.s.users.forEach((u) => {
      if (u.assigned_bar_id === id) u.assigned_bar_id = null;
    });
    this.emit();
  }

  async listProfiles(): Promise<Profile[]> {
    return this.s.users.map(stripPassword);
  }

  async setRole(userId: string, role: Role, barId: string | null) {
    const u = this.s.users.find((x) => x.id === userId);
    if (!u) throw new Error("User not found");
    u.role = role;
    u.assigned_bar_id = role === "venue_admin" ? barId : null;
    this.emit();
  }

  async deleteVibe(id: string) {
    this.remove(this.s.data.vibeChecks, id);
  }
  async setVibeHidden(id: string, hidden: boolean) {
    const v = this.s.data.vibeChecks.find((x) => x.id === id);
    if (v) {
      v.hidden = hidden;
      if (!hidden) v.flag_count = 0;
    }
    this.emit();
  }
}
