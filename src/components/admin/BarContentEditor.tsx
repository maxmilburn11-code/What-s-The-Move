"use client";
import { CalendarDays, ImagePlus, Loader2, Pencil, Plus, Tag, Trash2, Utensils } from "lucide-react";
import { useRef, useState } from "react";
import { DAY_SHORT, DEAL_CATEGORIES, EVENT_CATEGORIES } from "@/lib/constants";
import { athensLocalToIso, isoToAthensLocal, nightOf } from "@/lib/time";
import type { Bar, BarEvent, Deal, DealCategory, EventCategory, MenuItem } from "@/lib/types";
import { useApp } from "../AppProvider";
import { DealItem, EventItem, MenuList } from "../Listings";
import { Chip, Empty, Field, Modal, Tabs, cn } from "../ui";

type Tab = "deals" | "events" | "menu";

/** Add / edit / delete a bar's deals, events and menu. Used by Venue Admins and Super Admins. */
export function BarContentEditor({ bar }: { bar: Bar }) {
  const { data, now, store, run } = useApp();
  const [tab, setTab] = useState<Tab>("deals");
  const [dealEdit, setDealEdit] = useState<Partial<Deal> | null>(null);
  const [eventEdit, setEventEdit] = useState<Partial<BarEvent> | null>(null);
  const [menuEdit, setMenuEdit] = useState<Partial<MenuItem> | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const deals = data.deals.filter((d) => d.bar_id === bar.id);
  const events = data.events.filter((e) => e.bar_id === bar.id).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const menu = data.menuItems.filter((m) => m.bar_id === bar.id);
  const tonight = nightOf(new Date(now)).date;

  const confirmDelete = (what: string, fn: () => Promise<void>) => {
    if (window.confirm(`Delete this ${what}?`)) run(fn, `${what[0].toUpperCase()}${what.slice(1)} deleted`);
  };

  const smallBtn = "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold";

  return (
    <div className="card p-4">
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "deals", label: "Deals", count: deals.length },
          { id: "events", label: "Events", count: events.length },
          { id: "menu", label: "Menu", count: menu.length },
        ]}
      />
      <div className="pt-4">
        {tab === "deals" && (
          <div className="space-y-2">
            <button className="btn-primary w-full" onClick={() => setDealEdit({ bar_id: bar.id, category: "Drink Special", days: [4, 5, 6], time_label: "", price: "", details: "", one_off_date: null, title: "" })}>
              <Plus size={16} /> Add deal
            </button>
            {deals.length === 0 && <Empty icon={<Tag size={24} />} title="No deals yet" />}
            {deals.map((d) => (
              <DealItem
                key={d.id}
                deal={d}
                tonightDate={tonight}
                actions={
                  <>
                    <button className={cn(smallBtn, "bg-white/5 text-slate-200")} onClick={() => setDealEdit(d)}>
                      <Pencil size={12} /> Edit
                    </button>
                    <button className={cn(smallBtn, "bg-rose-500/10 text-rose-300")} onClick={() => confirmDelete("deal", () => store.deleteDeal(d.id))}>
                      <Trash2 size={12} /> Delete
                    </button>
                  </>
                }
              />
            ))}
          </div>
        )}

        {tab === "events" && (
          <div className="space-y-2">
            <button
              className="btn-primary w-full"
              onClick={() => setEventEdit({ bar_id: bar.id, category: "Live Music", title: "", cover: "Free", description: "", starts_at: athensLocalToIso(`${tonight}T21:00`) })}
            >
              <Plus size={16} /> Add event
            </button>
            {events.length === 0 && <Empty icon={<CalendarDays size={24} />} title="No upcoming events" />}
            {events.map((e) => (
              <EventItem
                key={e.id}
                event={e}
                now={now}
                actions={
                  <>
                    <button className={cn(smallBtn, "bg-white/5 text-slate-200")} onClick={() => setEventEdit(e)}>
                      <Pencil size={12} /> Edit
                    </button>
                    <button className={cn(smallBtn, "bg-rose-500/10 text-rose-300")} onClick={() => confirmDelete("event", () => store.deleteEvent(e.id))}>
                      <Trash2 size={12} /> Delete
                    </button>
                  </>
                }
              />
            ))}
          </div>
        )}

        {tab === "menu" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-primary" onClick={() => setMenuEdit({ bar_id: bar.id, category: "Food", name: "", price: null, description: "", sort_order: menu.length })}>
                <Plus size={16} /> Add item
              </button>
              <button className="btn-ghost" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} Menu photo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setUploading(true);
                  await run(() => store.uploadMenuPhoto(bar.id, f), "Menu photo uploaded");
                  setUploading(false);
                }}
              />
            </div>
            {menu.length === 0 && !bar.menu_photo_url ? (
              <Empty icon={<Utensils size={24} />} title="No menu items yet" />
            ) : (
              <MenuList
                items={menu}
                photoUrl={bar.menu_photo_url}
                renderActions={(m) => (
                  <>
                    <button className={cn(smallBtn, "bg-white/5 text-slate-200")} onClick={() => setMenuEdit(m)}>
                      <Pencil size={12} /> Edit
                    </button>
                    <button className={cn(smallBtn, "bg-rose-500/10 text-rose-300")} onClick={() => confirmDelete("menu item", () => store.deleteMenuItem(m.id))}>
                      <Trash2 size={12} /> Delete
                    </button>
                  </>
                )}
              />
            )}
          </div>
        )}
      </div>

      {dealEdit && <DealForm initial={dealEdit} onClose={() => setDealEdit(null)} />}
      {eventEdit && <EventForm initial={eventEdit} onClose={() => setEventEdit(null)} />}
      {menuEdit && <MenuForm initial={menuEdit} onClose={() => setMenuEdit(null)} />}
    </div>
  );
}

function SaveBar({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex gap-2 pt-2">
      <button type="button" onClick={onCancel} className="btn-ghost flex-1">
        Cancel
      </button>
      <button disabled={busy} className="btn-primary flex-1">
        {busy && <Loader2 size={16} className="animate-spin" />} Save
      </button>
    </div>
  );
}

function DealForm({ initial, onClose }: { initial: Partial<Deal>; onClose: () => void }) {
  const { store, run, now } = useApp();
  const [d, setD] = useState<Partial<Deal>>(initial);
  const [tonightOnly, setTonightOnly] = useState(!!initial.one_off_date);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Deal>(k: K, v: Deal[K]) => setD((x) => ({ ...x, [k]: v }));
  const days = d.days ?? [];

  return (
    <Modal open onClose={onClose} title={initial.id ? "Edit deal" : "New deal"}>
      <form
        className="space-y-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!tonightOnly && days.length === 0) return alert("Pick at least one day, or choose Tonight Only.");
          setBusy(true);
          const ok = await run(
            () =>
              store.saveDeal({
                id: d.id,
                bar_id: d.bar_id!,
                title: d.title!.trim(),
                category: d.category as DealCategory,
                days: tonightOnly ? [] : [...days].sort(),
                one_off_date: tonightOnly ? nightOf(new Date(now)).date : null,
                time_label: d.time_label ?? "",
                price: d.price ?? "",
                details: d.details ?? "",
              }),
            "Deal saved",
          );
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Title">
          <input required className="input" value={d.title ?? ""} onChange={(e) => set("title", e.target.value)} placeholder="$3 Wells" />
        </Field>
        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-1.5">
            {DEAL_CATEGORIES.map((c) => (
              <Chip key={c} size="sm" active={d.category === c} onClick={() => set("category", c)}>
                {c}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Schedule</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            <Chip size="sm" tone="cyan" active={tonightOnly} onClick={() => setTonightOnly(!tonightOnly)}>
              Tonight Only
            </Chip>
            <Chip size="sm" tone="cyan" active={!tonightOnly && days.length === 7} onClick={() => (setTonightOnly(false), set("days", [0, 1, 2, 3, 4, 5, 6]))}>
              Daily
            </Chip>
          </div>
          {!tonightOnly && (
            <div className="grid grid-cols-7 gap-1">
              {DAY_SHORT.map((name, i) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => set("days", days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
                  className={cn("rounded-lg py-2 text-xs font-semibold ring-1", days.includes(i) ? "bg-amber-400 text-ink-950 ring-amber-300" : "bg-white/5 text-slate-300 ring-white/10")}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Time">
            <input className="input" value={d.time_label ?? ""} onChange={(e) => set("time_label", e.target.value)} placeholder="4–7 PM" />
          </Field>
          <Field label="Price">
            <input className="input" value={d.price ?? ""} onChange={(e) => set("price", e.target.value)} placeholder="$3" />
          </Field>
        </div>
        <Field label="Details">
          <textarea rows={2} className="input resize-none" value={d.details ?? ""} onChange={(e) => set("details", e.target.value)} />
        </Field>
        <SaveBar busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function EventForm({ initial, onClose }: { initial: Partial<BarEvent>; onClose: () => void }) {
  const { store, run } = useApp();
  const [ev, setEv] = useState<Partial<BarEvent>>(initial);
  const [local, setLocal] = useState(initial.starts_at ? isoToAthensLocal(initial.starts_at) : "");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof BarEvent>(k: K, v: BarEvent[K]) => setEv((x) => ({ ...x, [k]: v }));
  return (
    <Modal open onClose={onClose} title={initial.id ? "Edit event" : "New event"}>
      <form
        className="space-y-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await run(
            () =>
              store.saveEvent({
                id: ev.id,
                bar_id: ev.bar_id!,
                title: ev.title!.trim(),
                category: ev.category as EventCategory,
                starts_at: athensLocalToIso(local),
                cover: ev.cover || "Free",
                description: ev.description ?? "",
              }),
            "Event saved",
          );
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Title">
          <input required className="input" value={ev.title ?? ""} onChange={(e) => set("title", e.target.value)} placeholder="Trivia Night" />
        </Field>
        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_CATEGORIES.map((c) => (
              <Chip key={c} size="sm" active={ev.category === c} onClick={() => set("category", c)}>
                {c}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Date & time (Athens)">
            <input required type="datetime-local" className="input" value={local} onChange={(e) => setLocal(e.target.value)} />
          </Field>
          <Field label="Cover">
            <input className="input" value={ev.cover ?? ""} onChange={(e) => set("cover", e.target.value)} placeholder="Free / $5" />
          </Field>
        </div>
        <Field label="Description">
          <textarea rows={2} className="input resize-none" value={ev.description ?? ""} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <SaveBar busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function MenuForm({ initial, onClose }: { initial: Partial<MenuItem>; onClose: () => void }) {
  const { store, run, data } = useApp();
  const [m, setM] = useState<Partial<MenuItem>>(initial);
  const [price, setPrice] = useState(initial.price === null || initial.price === undefined ? "" : String(initial.price));
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof MenuItem>(k: K, v: MenuItem[K]) => setM((x) => ({ ...x, [k]: v }));
  const cats = Array.from(new Set(["Food", "Drinks", ...data.menuItems.filter((x) => x.bar_id === initial.bar_id).map((x) => x.category)]));
  return (
    <Modal open onClose={onClose} title={initial.id ? "Edit menu item" : "New menu item"}>
      <form
        className="space-y-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const p = price.trim() === "" ? null : Number(price.replace(/[^0-9.]/g, ""));
          const ok = await run(
            () =>
              store.saveMenuItem({
                id: m.id,
                bar_id: m.bar_id!,
                category: (m.category || "Food").trim(),
                name: m.name!.trim(),
                price: p !== null && Number.isFinite(p) ? p : null,
                description: m.description ?? "",
                sort_order: m.sort_order ?? 0,
              }),
            "Menu item saved",
          );
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Name">
          <input required className="input" value={m.name ?? ""} onChange={(e) => set("name", e.target.value)} placeholder="Loaded Fries" />
        </Field>
        <div>
          <span className="label">Category</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {cats.map((c) => (
              <Chip key={c} size="sm" active={m.category === c} onClick={() => set("category", c)}>
                {c}
              </Chip>
            ))}
          </div>
          <input className="input" value={m.category ?? ""} onChange={(e) => set("category", e.target.value)} placeholder="Or type a new category" />
        </div>
        <Field label="Price ($)">
          <input inputMode="decimal" className="input" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="8.50" />
        </Field>
        <Field label="Description">
          <textarea rows={2} className="input resize-none" value={m.description ?? ""} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <SaveBar busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}
