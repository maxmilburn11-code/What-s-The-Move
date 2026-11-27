"use client";
import Link from "next/link";
import { ArrowLeft, Camera, Clock, ImagePlus, Loader2, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CAPTION_MAX, CROWD_LEVELS, MUSIC_VIBES, WAIT_BUCKETS, waitColor } from "@/lib/constants";
import { isOpenNow } from "@/lib/time";
import type { CrowdLevel, MusicVibe } from "@/lib/types";
import { useApp } from "./AppProvider";
import { Chip, Modal, cn } from "./ui";
import { VibePhoto } from "./VibeCard";

type Mode = "wait" | "vibe";

/** "+ Post": pick a bar (tap 1), then tap a wait bucket (tap 2) or fill a Vibe Check. */
export function QuickPostModal() {
  const { quickPost, data, profile, now } = useApp();
  const [barId, setBarId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("wait");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (quickPost.open) {
      setBarId(quickPost.barId);
      setQ("");
    }
  }, [quickPost.open, quickPost.barId]);

  const bars = useMemo(() => {
    const d = new Date(now);
    const n = q.trim().toLowerCase();
    return data.bars
      .filter((b) => !n || b.name.toLowerCase().includes(n))
      .map((b) => ({ b, open: isOpenNow(b.hours, d) }))
      .sort((a, b) => Number(b.open) - Number(a.open) || a.b.name.localeCompare(b.b.name));
  }, [data.bars, q, now]);

  const bar = data.bars.find((b) => b.id === barId) ?? null;

  return (
    <Modal open={quickPost.open} onClose={quickPost.hide} title={bar ? bar.name : "What's it like out there?"}>
      {!profile ? (
        <div className="text-center">
          <p className="mb-4 text-sm text-slate-300">Log in to post wait times and Vibe Checks. It takes 20 seconds.</p>
          <div className="flex gap-2">
            <Link href="/login" onClick={quickPost.hide} className="btn-ghost flex-1">
              Log in
            </Link>
            <Link href="/signup" onClick={quickPost.hide} className="btn-primary flex-1">
              Sign up
            </Link>
          </div>
        </div>
      ) : !bar ? (
        <>
          <div className="relative mb-3">
            <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Which bar are you at?" className="input pl-9" />
          </div>
          <div className="grid max-h-[55dvh] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
            {bars.map(({ b, open }) => (
              <button key={b.id} onClick={() => setBarId(b.id)} className="card flex flex-col items-start px-3 py-2.5 text-left hover:ring-amber-400/40 active:scale-[0.98]">
                <span className="line-clamp-1 text-sm font-semibold text-white">{b.name}</span>
                <span className={cn("text-[11px]", open ? "text-emerald-400" : "text-slate-500")}>{open ? "Open now" : "Closed"}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          {!quickPost.barId && (
            <button onClick={() => setBarId(null)} className="-mt-2 mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white">
              <ArrowLeft size={14} /> Change bar
            </button>
          )}
          <div className="mb-4 grid grid-cols-2 rounded-xl bg-white/5 p-1 ring-1 ring-white/10">
            {(
              [
                ["wait", "Wait Time", Clock],
                ["vibe", "Vibe Check", Camera],
              ] as const
            ).map(([m, label, Icon]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cn("flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition", mode === m ? "bg-amber-400 text-ink-950" : "text-slate-300")}
              >
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
          {mode === "wait" ? <WaitPicker barId={bar.id} /> : <VibeForm barId={bar.id} />}
        </>
      )}
    </Modal>
  );
}

function WaitPicker({ barId }: { barId: string }) {
  const { store, run, quickPost } = useApp();
  const [busy, setBusy] = useState<number | null>(null);
  return (
    <div>
      <p className="mb-3 text-sm text-slate-400">How long is the line right now? One tap to submit.</p>
      <div className="space-y-2">
        {WAIT_BUCKETS.map((b) => (
          <button
            key={b.index}
            disabled={busy !== null}
            onClick={async () => {
              setBusy(b.index);
              const ok = await run(() => store.addWaitReport(barId, b.index), "Wait time posted. Thanks!");
              setBusy(null);
              if (ok) quickPost.hide();
            }}
            className="card flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:ring-amber-400/40 active:scale-[0.99]"
          >
            <span className={cn("font-display text-lg font-bold", waitColor(b.index))}>{b.label}</span>
            {busy === b.index ? <Loader2 size={18} className="animate-spin text-slate-400" /> : <span className="text-xs text-slate-500">~{b.minutes} min</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function VibeForm({ barId }: { barId: string }) {
  const { store, run, quickPost } = useApp();
  const [crowd, setCrowd] = useState<CrowdLevel>("Lively");
  const [music, setMusic] = useState<MusicVibe>("DJ / Dance");
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setFile(f);
    e.target.value = "";
  };

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await run(() => store.postVibe({ bar_id: barId, photo: file, crowd_level: crowd, music, caption: caption.trim() }), "Vibe Check posted!");
        setBusy(false);
        if (ok) quickPost.hide();
      }}
      className="space-y-4"
    >
      <div className="overflow-hidden rounded-2xl ring-1 ring-white/10">
        {preview ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Selected photo preview" className="aspect-[4/3] w-full object-cover" />
            <button type="button" onClick={() => setFile(null)} className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white" aria-label="Remove photo">
              <X size={16} />
            </button>
          </div>
        ) : (
          <VibePhoto vibe={{ photo_url: null, crowd_level: crowd, music, caption }} />
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => cameraRef.current?.click()} className="btn-ghost">
          <Camera size={16} /> Take photo
        </button>
        <button type="button" onClick={() => pickRef.current?.click()} className="btn-ghost">
          <ImagePlus size={16} /> Upload
        </button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
        <input ref={pickRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
      </div>
      <p className="-mt-2 text-[11px] text-slate-500">Photo optional. We compress it to under 500 KB before upload. No photo? We&apos;ll post a vibe card.</p>

      <div>
        <span className="label">Crowd level</span>
        <div className="flex flex-wrap gap-1.5">
          {CROWD_LEVELS.map((c) => (
            <Chip key={c} active={crowd === c} onClick={() => setCrowd(c)} size="sm">
              {c}
            </Chip>
          ))}
        </div>
      </div>
      <div>
        <span className="label">Music / vibe</span>
        <div className="flex flex-wrap gap-1.5">
          {MUSIC_VIBES.map((m) => (
            <Chip key={m} active={music === m} onClick={() => setMusic(m)} size="sm" tone="cyan">
              {m}
            </Chip>
          ))}
        </div>
      </div>
      <div>
        <span className="label">Caption</span>
        <textarea value={caption} onChange={(e) => setCaption(e.target.value.slice(0, CAPTION_MAX))} rows={2} placeholder="Line's moving fast, DJ is 🔥" className="input resize-none" />
        <div className={cn("mt-1 text-right text-[11px]", caption.length >= CAPTION_MAX ? "text-amber-300" : "text-slate-500")}>
          {caption.length}/{CAPTION_MAX}
        </div>
      </div>
      <button disabled={busy} className="btn-primary w-full py-3">
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />} Post Vibe Check
      </button>
    </form>
  );
}
