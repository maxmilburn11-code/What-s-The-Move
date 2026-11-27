"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { DAY_NAMES, MUSIC_VIBES, PREFERENCES } from "@/lib/constants";
import type { Bar, DayHours } from "@/lib/types";
import { useApp } from "../AppProvider";
import { Chip, Field, Modal } from "../ui";

const EMPTY_HOURS: DayHours[] = [null, null, null, null, null, null, null];

export function BarForm({ initial, onClose }: { initial: Partial<Bar> | null; onClose: () => void }) {
  const { store, run } = useApp();
  const [b, setB] = useState<Partial<Bar>>(initial ?? { price_level: "$", tags: [], hours: EMPTY_HOURS, music: "" });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Bar>(k: K, v: Bar[K]) => setB((x) => ({ ...x, [k]: v }));
  const hours = b.hours ?? EMPTY_HOURS;
  const setHours = (i: number, v: DayHours) => set("hours", hours.map((h, j) => (j === i ? v : h)));
  const tags = b.tags ?? [];

  return (
    <Modal open onClose={onClose} title={initial?.id ? `Edit ${initial.name}` : "Add a bar / restaurant"} wide>
      <form
        className="space-y-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await run(
            () =>
              store.saveBar({
                id: b.id,
                name: b.name!.trim(),
                address: b.address ?? "",
                description: b.description ?? "",
                tags,
                music: b.music ?? "",
                price_level: b.price_level ?? "$",
                hours,
              }),
            initial?.id ? "Bar updated" : "Bar added",
          );
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Name">
          <input required className="input" value={b.name ?? ""} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Address">
          <input className="input" value={b.address ?? ""} onChange={(e) => set("address", e.target.value)} placeholder="12 N Court St, Athens, OH 45701" />
        </Field>
        <Field label="Description">
          <textarea rows={2} className="input resize-none" value={b.description ?? ""} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div>
          <span className="label">Tags (used for “Matches My Preferences”)</span>
          <div className="flex flex-wrap gap-1.5">
            {PREFERENCES.map((p) => (
              <Chip key={p} size="sm" tone="cyan" active={tags.includes(p)} onClick={() => set("tags", tags.includes(p) ? tags.filter((x) => x !== p) : [...tags, p])}>
                {p}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Usual music">
            <select className="input" value={b.music ?? ""} onChange={(e) => set("music", e.target.value)}>
              <option value="">—</option>
              {MUSIC_VIBES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="Price level">
            <select className="input" value={b.price_level ?? "$"} onChange={(e) => set("price_level", e.target.value)}>
              {["$", "$$", "$$$"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <div>
          <span className="label">Hours (Athens time, close after midnight is fine)</span>
          <div className="space-y-1.5">
            {DAY_NAMES.map((name, i) => {
              const h = hours[i];
              return (
                <div key={name} className="flex items-center gap-2 text-sm">
                  <span className="w-12 shrink-0 text-slate-400">{name.slice(0, 3)}</span>
                  <label className="flex shrink-0 items-center gap-1 text-xs text-slate-400">
                    <input type="checkbox" checked={!!h} onChange={(e) => setHours(i, e.target.checked ? ["16:00", "02:30"] : null)} className="accent-amber-400" /> Open
                  </label>
                  {h ? (
                    <>
                      <input type="time" className="input py-1.5 text-sm" value={h[0]} onChange={(e) => setHours(i, [e.target.value, h[1]])} />
                      <span className="text-slate-500">–</span>
                      <input type="time" className="input py-1.5 text-sm" value={h[1]} onChange={(e) => setHours(i, [h[0], e.target.value])} />
                    </>
                  ) : (
                    <span className="text-xs text-slate-500">Closed</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost flex-1">
            Cancel
          </button>
          <button disabled={busy} className="btn-primary flex-1">
            {busy && <Loader2 size={16} className="animate-spin" />} Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
