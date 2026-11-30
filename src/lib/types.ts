export type Role = "user" | "venue_admin" | "super_admin";
export type Capacity = "Chill" | "Busy" | "Packed" | "At Capacity";
export type DealCategory = "Drink Special" | "Food Special" | "Promo/Cover Deal";
export type EventCategory = "Live Music" | "Trivia" | "Pool / Dart Tournament" | "DJ Set" | "Watch Party";
export type CrowdLevel = "Dead" | "Warming Up" | "Lively" | "Packed";
export type MusicVibe = "DJ / Dance" | "Live Band" | "TouchTunes / Jukebox" | "Chill / Talking" | "Sports";

/** [open "HH:MM", close "HH:MM"] in Athens local time; close earlier than open means after midnight. */
export type DayHours = [string, string] | null;

export interface Bar {
  id: string;
  slug: string;
  name: string;
  address: string;
  description: string;
  tags: string[];
  music: string;
  price_level: string;
  hours: DayHours[]; // index 0 = Sunday
  image_url: string | null;
  menu_photo_url: string | null;
  staff_wait_bucket: number | null;
  capacity_status: Capacity | null;
  cover_charge: string | null;
  staff_updated_at: string | null;
  created_at?: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  preferences: string[];
  saved_bar_ids: string[];
  role: Role;
  assigned_bar_id: string | null;
  agreed_terms_at: string | null;
  created_at?: string;
}

export interface WaitReport {
  id: string;
  bar_id: string;
  user_id: string | null;
  bucket: number;
  is_confirmation: boolean;
  created_at: string;
}

export interface Deal {
  id: string;
  bar_id: string;
  title: string;
  category: DealCategory;
  days: number[];
  time_label: string;
  one_off_date: string | null; // YYYY-MM-DD
  price: string;
  details: string;
}

export interface BarEvent {
  id: string;
  bar_id: string;
  title: string;
  category: EventCategory;
  starts_at: string;
  cover: string;
  description: string;
}

export interface MenuItem {
  id: string;
  bar_id: string;
  category: string;
  name: string;
  price: number | null;
  description: string;
  sort_order: number;
}

export interface VibeCheck {
  id: string;
  bar_id: string;
  user_id: string | null;
  author_name: string;
  photo_url: string | null;
  crowd_level: CrowdLevel;
  music: MusicVibe;
  caption: string;
  flag_count: number;
  hidden: boolean;
  created_at: string;
}

export interface AppData {
  bars: Bar[];
  deals: Deal[];
  events: BarEvent[];
  menuItems: MenuItem[];
  waitReports: WaitReport[]; // last ~6 hours
  vibeChecks: VibeCheck[]; // last ~24 hours (+ flagged for admins)
}

export interface SignUpInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  preferences: string[];
  agreedTerms: boolean;
}

export interface StaffUpdate {
  staff_wait_bucket: number;
  capacity_status: Capacity;
  cover_charge: string;
}

export interface NewVibe {
  bar_id: string;
  photo: Blob | null;
  crowd_level: CrowdLevel;
  music: MusicVibe;
  caption: string;
}

export interface DataStore {
  readonly mode: "demo" | "live";
  load(): Promise<AppData>;
  // auth
  getProfile(): Promise<Profile | null>;
  signUp(input: SignUpInput): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Permanently delete the signed-in user's account, profile, posts and reports. */
  deleteAccount(): Promise<void>;
  updateMyProfile(patch: Partial<Pick<Profile, "full_name" | "phone" | "preferences" | "saved_bar_ids">>): Promise<void>;
  onAuthChange(cb: () => void): () => void;
  // user actions
  addWaitReport(barId: string, bucket: number, isConfirmation?: boolean): Promise<void>;
  postVibe(v: NewVibe): Promise<void>;
  flagVibe(id: string, reason: string): Promise<void>;
  // manager actions
  updateStaffStatus(barId: string, u: StaffUpdate): Promise<void>;
  saveDeal(d: Omit<Deal, "id"> & { id?: string }): Promise<void>;
  deleteDeal(id: string): Promise<void>;
  saveEvent(e: Omit<BarEvent, "id"> & { id?: string }): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  saveMenuItem(m: Omit<MenuItem, "id"> & { id?: string }): Promise<void>;
  deleteMenuItem(id: string): Promise<void>;
  uploadMenuPhoto(barId: string, file: Blob): Promise<void>;
  // super admin
  saveBar(b: Partial<Bar> & { name: string }): Promise<void>;
  deleteBar(id: string): Promise<void>;
  listProfiles(): Promise<Profile[]>;
  setRole(userId: string, role: Role, barId: string | null): Promise<void>;
  deleteVibe(id: string): Promise<void>;
  setVibeHidden(id: string, hidden: boolean): Promise<void>;
}
