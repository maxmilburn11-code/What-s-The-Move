"use client";
import { Camera, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Chip, Empty, PageHeader } from "@/components/ui";
import { VibeCard } from "@/components/VibeCard";
import { CROWD_LEVELS, MUSIC_VIBES } from "@/lib/constants";
import { freshness } from "@/lib/metrics";

export default function FeedPage() {
  const { data, now, ready, quickPost } = useApp();
  const [liveOnly, setLiveOnly] = useState(false);
  const [crowd, setCrowd] = useState<string | null>(null);
  const [music, setMusic] = useState<string | null>(null);
  const barName = useMemo(() => Object.fromEntries(data.bars.map((b) => [b.id, b.name])), [data.bars]);

  const vibes = useMemo(
    () =>
      data.vibeChecks
        .filter((v) => !v.hidden && barName[v.bar_id])
        .filter((v) => (liveOnly ? freshness(v, now) === "Live" : freshness(v, now) !== "Older" || now - new Date(v.created_at).getTime() < 24 * 3600_000))
        .filter((v) => (!crowd || v.crowd_level === crowd) && (!music || v.music === music))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [data.vibeChecks, barName, liveOnly, crowd, music, now],
  );
  const liveCount = data.vibeChecks.filter((v) => !v.hidden && freshness(v, now) === "Live").length;

  return (
    <>
      <PageHeader
        title="Vibe Feed"
        subtitle={`${liveCount} live check${liveCount === 1 ? "" : "s"} across Athens`}
        right={
          <button onClick={() => quickPost.show()} className="btn-cyan px-3 py-2 text-xs">
            <Plus size={14} /> Post
          </button>
        }
      />
      <div className="sticky top-0 z-30 -mx-4 space-y-2 bg-ink-950/90 px-4 pt-1 pb-3 backdrop-blur-xl">
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
          <Chip size="sm" active={liveOnly} onClick={() => setLiveOnly(!liveOnly)} tone="cyan">
            🔴 Live only
          </Chip>
          {CROWD_LEVELS.map((c) => (
            <Chip key={c} size="sm" active={crowd === c} onClick={() => setCrowd(crowd === c ? null : c)}>
              {c}
            </Chip>
          ))}
        </div>
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
          {MUSIC_VIBES.map((m) => (
            <Chip key={m} size="sm" active={music === m} onClick={() => setMusic(music === m ? null : m)}>
              {m}
            </Chip>
          ))}
        </div>
      </div>
      {!ready ? (
        <div className="card h-72 animate-pulse" />
      ) : vibes.length === 0 ? (
        <Empty icon={<Camera size={30} />} title="No Vibe Checks match">
          Out tonight? Post the first one.
        </Empty>
      ) : (
        <div className="space-y-4">
          {vibes.map((v) => (
            <VibeCard key={v.id} vibe={v} barName={barName[v.bar_id]} />
          ))}
        </div>
      )}
    </>
  );
}
