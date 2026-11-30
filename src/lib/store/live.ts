"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { compressImage } from "@/lib/image";
import type { AppData, Bar, BarEvent, DataStore, Deal, MenuItem, Profile, Role, VibeCheck, WaitReport } from "@/lib/types";

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Supabase-backed implementation. Row Level Security enforces every permission server-side. */
export class LiveStore implements DataStore {
  readonly mode = "live" as const;
  private sb: SupabaseClient;

  constructor() {
    this.sb = getBrowserSupabase();
  }

  private async uid(): Promise<string> {
    const { data } = await this.sb.auth.getUser();
    if (!data.user) throw new Error("Please log in first.");
    return data.user.id;
  }

  async load(): Promise<AppData> {
    const since6h = new Date(Date.now() - 6 * 3600_000).toISOString();
    const since48h = new Date(Date.now() - 48 * 3600_000).toISOString();
    const since12h = new Date(Date.now() - 12 * 3600_000).toISOString();
    const [bars, deals, events, menu, waits, vibes, flagged] = await Promise.all([
      this.sb.from("bars").select("*").order("name"),
      this.sb.from("deals").select("*"),
      this.sb.from("events").select("*").gte("starts_at", since12h).order("starts_at"),
      this.sb.from("menu_items").select("*").order("sort_order"),
      this.sb.from("wait_reports").select("*").gte("created_at", since6h),
      this.sb.from("vibe_checks").select("*").gte("created_at", since48h).order("created_at", { ascending: false }).limit(300),
      this.sb.from("vibe_checks").select("*").gt("flag_count", 0).order("created_at", { ascending: false }).limit(100),
    ]);
    const vibeRows = [...(check(vibes) as VibeCheck[])];
    const seen = new Set(vibeRows.map((v) => v.id));
    for (const v of (flagged.data ?? []) as VibeCheck[]) if (!seen.has(v.id)) vibeRows.push(v);
    return {
      bars: check(bars) as Bar[],
      deals: check(deals) as Deal[],
      events: check(events) as BarEvent[],
      menuItems: (check(menu) as MenuItem[]).map((m) => ({ ...m, price: m.price === null ? null : Number(m.price) })),
      waitReports: check(waits) as WaitReport[],
      vibeChecks: vibeRows,
    };
  }

  async getProfile(): Promise<Profile | null> {
    const { data } = await this.sb.auth.getUser();
    const user = data.user;
    if (!user) return null;
    const res = await this.sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (res.data) return res.data as Profile;
    // Safety net: if the signup trigger was missing, create the profile now.
    const meta = user.user_metadata ?? {};
    const created = await this.sb
      .from("profiles")
      .upsert({
        id: user.id,
        email: user.email,
        full_name: meta.full_name ?? "",
        phone: meta.phone ?? null,
        preferences: Array.isArray(meta.preferences) ? meta.preferences : [],
        agreed_terms_at: meta.agreed_terms ? new Date().toISOString() : null,
      })
      .select("*")
      .single();
    return check(created) as Profile;
  }

  async signUp(i: Parameters<DataStore["signUp"]>[0]) {
    const res = await this.sb.auth.signUp({
      email: i.email.trim(),
      password: i.password,
      options: { data: { full_name: i.fullName.trim(), phone: i.phone.trim(), preferences: i.preferences, agreed_terms: i.agreedTerms } },
    });
    if (res.error) throw new Error(res.error.message);
    if (!res.data.session) {
      throw new Error(
        "Account created, but Supabase requires email confirmation. Check your inbox, or disable “Confirm email” in Supabase → Authentication → Providers → Email for instant signups.",
      );
    }
    // Safe upsert in case the database trigger is not installed. Role is never sent from the client.
    await this.sb.from("profiles").upsert({
      id: res.data.user!.id,
      email: i.email.trim(),
      full_name: i.fullName.trim(),
      phone: i.phone.trim(),
      preferences: i.preferences,
      agreed_terms_at: new Date().toISOString(),
    });
  }

  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
  }

  async signOut() {
    await this.sb.auth.signOut();
  }

  async deleteAccount() {
    const uid = await this.uid();
    // Remove this user's uploaded photos first (storage files can't be deleted from SQL).
    const bucket = this.sb.storage.from("vibe-checks");
    const { data: files } = await bucket.list(uid, { limit: 1000 });
    if (files?.length) await bucket.remove(files.map((f) => `${uid}/${f.name}`));
    const { error } = await this.sb.rpc("delete_my_account");
    if (error) {
      if (/delete_my_account/.test(error.message) || error.code === "PGRST202")
        throw new Error("Account deletion isn't set up in the database yet. Re-run supabase/schema.sql in the Supabase SQL Editor, then try again.");
      throw new Error(error.message);
    }
    await this.sb.auth.signOut({ scope: "local" });
  }

  async updateMyProfile(patch: Parameters<DataStore["updateMyProfile"]>[0]) {
    const id = await this.uid();
    check(await this.sb.from("profiles").update(patch).eq("id", id));
  }

  onAuthChange(cb: () => void) {
    const { data } = this.sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") cb();
    });
    return () => data.subscription.unsubscribe();
  }

  async addWaitReport(barId: string, bucket: number, isConfirmation = false) {
    const user_id = await this.uid();
    check(await this.sb.from("wait_reports").insert({ bar_id: barId, bucket, is_confirmation: isConfirmation, user_id }));
  }

  async postVibe(v: Parameters<DataStore["postVibe"]>[0]) {
    const user_id = await this.uid();
    let photo_url: string | null = null;
    if (v.photo) {
      const blob = await compressImage(v.photo);
      const path = `${user_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      check(await this.sb.storage.from("vibe-checks").upload(path, blob, { contentType: "image/jpeg", upsert: false }));
      photo_url = this.sb.storage.from("vibe-checks").getPublicUrl(path).data.publicUrl;
    }
    check(
      await this.sb.from("vibe_checks").insert({
        bar_id: v.bar_id,
        user_id,
        photo_url,
        crowd_level: v.crowd_level,
        music: v.music,
        caption: v.caption.slice(0, 140),
      }),
    );
  }

  async flagVibe(id: string, reason: string) {
    const user_id = await this.uid();
    const res = await this.sb.from("vibe_flags").insert({ vibe_check_id: id, user_id, reason });
    if (res.error && res.error.code !== "23505") throw new Error(res.error.message);
    if (res.error) throw new Error("You already reported this post.");
  }

  async updateStaffStatus(barId: string, u: Parameters<DataStore["updateStaffStatus"]>[1]) {
    const staff_updated_by = await this.uid();
    const res = await this.sb
      .from("bars")
      .update({ ...u, staff_updated_at: new Date().toISOString(), staff_updated_by })
      .eq("id", barId)
      .select("id");
    if (!check(res)?.length) throw new Error("You don't have permission to update this bar.");
  }

  private async save(table: string, row: { id?: string } & Record<string, unknown>) {
    const { id, ...rest } = row;
    const res = id ? await this.sb.from(table).update(rest).eq("id", id).select("id") : await this.sb.from(table).insert(rest).select("id");
    if (!check(res)?.length) throw new Error("Save was blocked. Check that your account manages this bar.");
  }
  private async del(table: string, id: string) {
    const res = await this.sb.from(table).delete().eq("id", id).select("id");
    if (!check(res)?.length) throw new Error("Delete was blocked by permissions.");
  }

  saveDeal(d: Omit<Deal, "id"> & { id?: string }) {
    return this.save("deals", d);
  }
  deleteDeal(id: string) {
    return this.del("deals", id);
  }
  saveEvent(e: Omit<BarEvent, "id"> & { id?: string }) {
    return this.save("events", e);
  }
  deleteEvent(id: string) {
    return this.del("events", id);
  }
  saveMenuItem(m: Omit<MenuItem, "id"> & { id?: string }) {
    return this.save("menu_items", m);
  }
  deleteMenuItem(id: string) {
    return this.del("menu_items", id);
  }

  async uploadMenuPhoto(barId: string, file: Blob) {
    const blob = await compressImage(file);
    const path = `${barId}/menu-${Date.now()}.jpg`;
    check(await this.sb.storage.from("menus").upload(path, blob, { contentType: "image/jpeg", upsert: true }));
    const url = this.sb.storage.from("menus").getPublicUrl(path).data.publicUrl;
    check(await this.sb.from("bars").update({ menu_photo_url: url }).eq("id", barId));
  }

  async saveBar(b: Partial<Bar> & { name: string }) {
    const { id, ...rest } = b;
    if (id) {
      await this.save("bars", { id, ...rest });
    } else {
      await this.save("bars", { ...rest, slug: `${slugify(b.name)}-${Math.random().toString(36).slice(2, 6)}` });
    }
  }
  deleteBar(id: string) {
    return this.del("bars", id);
  }

  async listProfiles(): Promise<Profile[]> {
    return check(await this.sb.from("profiles").select("*").order("created_at", { ascending: false })) as Profile[];
  }

  async setRole(userId: string, role: Role, barId: string | null) {
    const res = await this.sb
      .from("profiles")
      .update({ role, assigned_bar_id: role === "venue_admin" ? barId : null })
      .eq("id", userId)
      .select("id");
    if (!check(res)?.length) throw new Error("Only super admins can change roles.");
  }

  deleteVibe(id: string) {
    return this.del("vibe_checks", id);
  }
  async setVibeHidden(id: string, hidden: boolean) {
    check(await this.sb.from("vibe_checks").update(hidden ? { hidden } : { hidden, flag_count: 0 }).eq("id", id));
  }
}
