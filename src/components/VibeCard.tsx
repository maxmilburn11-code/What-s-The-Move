"use client";
import Image from "next/image";
import Link from "next/link";
import { Flag, Mic2, Music, Radio, Trash2, Tv, Users, Volume2 } from "lucide-react";
import { useState } from "react";
import { CROWD_STYLE } from "@/lib/constants";
import { freshness } from "@/lib/metrics";
import { relTime } from "@/lib/time";
import type { MusicVibe, VibeCheck } from "@/lib/types";
import { useApp } from "./AppProvider";
import { Badge, Modal, cn } from "./ui";

const MUSIC_ICON: Record<MusicVibe, typeof Music> = {
  "DJ / Dance": Radio,
  "Live Band": Mic2,
  "TouchTunes / Jukebox": Volume2,
  "Chill / Talking": Users,
  Sports: Tv,
};

const FALLBACK_BG: Record<VibeCheck["crowd_level"], string> = {
  Dead: "from-slate-700/60 via-slate-800 to-ink-900",
  "Warming Up": "from-cyan-500/40 via-sky-900/60 to-ink-900",
  Lively: "from-amber-400/50 via-orange-900/50 to-ink-900",
  Packed: "from-rose-500/50 via-fuchsia-900/50 to-ink-900",
};

const FLAG_REASONS = ["Inappropriate photo", "Harassment or hate", "Spam / fake report", "Not at this bar", "Other"];

export function VibePhoto({ vibe, className }: { vibe: Pick<VibeCheck, "photo_url" | "crowd_level" | "music" | "caption">; className?: string }) {
  const Icon = MUSIC_ICON[vibe.music] ?? Music;
  if (vibe.photo_url) {
    return (
      <div className={cn("relative aspect-[4/3] w-full overflow-hidden bg-ink-900", className)}>
        <Image
          src={vibe.photo_url}
          alt={vibe.caption || `Vibe check: ${vibe.crowd_level}`}
          fill
          sizes="(max-width: 448px) 100vw, 448px"
          className="object-cover"
          unoptimized={vibe.photo_url.startsWith("data:") || vibe.photo_url.startsWith("blob:")}
        />
      </div>
    );
  }
  // Fallback "vibe card" used when a post has no photo.
  return (
    <div className={cn("relative flex aspect-[16/9] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br", FALLBACK_BG[vibe.crowd_level], className)}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.12),transparent_50%)]" />
      <Icon size={38} className="relative text-white/80" strokeWidth={1.75} />
      <div className="relative mt-2 font-display text-2xl font-bold tracking-tight text-white">{vibe.crowd_level}</div>
      <div className="relative text-xs font-medium text-white/70">{vibe.music}</div>
    </div>
  );
}

export function VibeCard({ vibe, barName, showBar = true }: { vibe: VibeCheck; barName?: string; showBar?: boolean }) {
  const { now, profile, store, run, toast } = useApp();
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagged, setFlagged] = useState(false);
  const fresh = freshness(vibe, now);
  const isAdmin = profile?.role === "super_admin";
  const mine = !!profile && vibe.user_id === profile.id;

  return (
    <article className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          {showBar && barName && (
            <Link href={`/bars/${vibe.bar_id}`} className="block truncate font-display font-bold text-white hover:text-amber-200">
              {barName}
            </Link>
          )}
          <div className="text-xs text-slate-400">
            {vibe.author_name} · {relTime(vibe.created_at, now)}
          </div>
        </div>
        {fresh === "Live" ? (
          <Badge className="bg-rose-500/15 text-rose-300 ring-rose-400/30">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" /> Live
          </Badge>
        ) : fresh === "Earlier Tonight" ? (
          <Badge className="bg-white/5 text-slate-400 ring-white/10">Earlier Tonight</Badge>
        ) : null}
      </div>
      <VibePhoto vibe={vibe} />
      <div className="px-3.5 py-3">
        <div className="flex flex-wrap gap-1.5">
          <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-semibold", CROWD_STYLE[vibe.crowd_level])}>{vibe.crowd_level}</span>
          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-300">{vibe.music}</span>
          {vibe.hidden && <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">Hidden</span>}
        </div>
        {vibe.caption && <p className="mt-2 text-[15px] leading-snug text-slate-100">{vibe.caption}</p>}
        <div className="mt-2.5 flex items-center justify-end gap-1">
          {!mine && (
            <button
              onClick={() => (profile ? setFlagOpen(true) : toast("Log in to report posts", "error"))}
              disabled={flagged}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-white/5 hover:text-slate-300 disabled:opacity-60"
            >
              <Flag size={12} /> {flagged ? "Reported" : "Report"}
            </button>
          )}
          {(isAdmin || mine) && (
            <button
              onClick={() => run(() => store.deleteVibe(vibe.id), "Post deleted")}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 size={12} /> Delete
            </button>
          )}
        </div>
      </div>

      <Modal open={flagOpen} onClose={() => setFlagOpen(false)} title="Report this Vibe Check">
        <p className="mb-3 text-sm text-slate-400">Posts with 3+ reports are hidden automatically until an admin reviews them.</p>
        <div className="space-y-2">
          {FLAG_REASONS.map((r) => (
            <button
              key={r}
              className="btn-ghost w-full justify-start"
              onClick={async () => {
                setFlagOpen(false);
                const ok = await run(() => store.flagVibe(vibe.id, r), "Thanks, our team will review it.");
                if (ok) setFlagged(true);
              }}
            >
              <Flag size={14} /> {r}
            </button>
          ))}
        </div>
      </Modal>
    </article>
  );
}
