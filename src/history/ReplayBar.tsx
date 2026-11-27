import { Button } from "../components/ui/button";
import { useEffect, useRef, useState } from "react";
import { useReplayAgents } from "../store/agents";
import { advance, dueUntil, SPEEDS, type ReplayFrame, type Speed } from "./player";
import { HistoryIcon, PauseIcon, PlayIcon, StopIcon } from "../ui/icons";

const TICK_MS = 100;

/** Plays a replay into the replay store (never the live one) and shows its controls, clearly labelled. */
export function ReplayBar({ title, frames, truncated, onStop }: { title: string; frames: ReplayFrame[]; truncated: boolean; onStop(): void }) {
  const [speed, setSpeed] = useState<Speed>(4);
  const [playing, setPlaying] = useState(frames.length > 0);
  const [clock, setClock] = useState(frames[0]?.tMs ?? 0);
  const pos = useRef({ idx: 0, clock: (frames[0]?.tMs ?? 0) - 1, last: 0 });
  const finished = pos.current.idx >= frames.length;

  useEffect(() => {
    if (!playing) return;
    pos.current.last = performance.now();
    const timer = setInterval(() => {
      const p = pos.current;
      const now = performance.now();
      p.clock = advance(p.clock, now - p.last, speed, frames[p.idx]?.tMs);
      p.last = now;
      const until = dueUntil(frames, p.idx, p.clock);
      const store = useReplayAgents.getState();
      for (let i = p.idx; i < until; i++) {
        store.applyDelta({ seq: i + 1, agents: frames[i].agents, removed: frames[i].removed });
        if (frames[i].events.length) store.appendEvents(frames[i].events);
      }
      p.idx = until;
      setClock(p.clock);
      if (until >= frames.length) setPlaying(false);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, speed, frames]);

  return (
    <section aria-label="Replay" className="absolute top-3 right-12 left-3 w-fit max-w-[calc(100%-3.75rem)] rounded-lg border border-attention bg-surface-raised text-xs shadow-md shadow-black/20">
      <div className="flex flex-wrap items-center gap-x-2 rounded-t-[inherit] border-b border-attention bg-attention-panel px-2.5 py-1.5">
        <HistoryIcon aria-hidden className="size-3.5 text-attention" />
        <span className="text-sm font-semibold text-attention">Replay</span>
        <time className="text-foreground tabular-nums">{new Date(clock).toLocaleTimeString()}</time>
        {truncated && <span className="text-muted-foreground">First 10,000 events</span>}
        <span className="line-clamp-2 basis-full wrap-anywhere text-foreground" title={title}>{title}</span>
      </div>
      <div className="flex flex-wrap gap-1.5 p-1.5">
        <div className="flex gap-1" role="group" aria-label="Replay speed">
          {SPEEDS.map((s) => (
            <Button variant={speed === s ? "default" : "outline"} size="sm" key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} className="min-w-7 px-1">
              {s}×
            </Button>
          ))}
        </div>
        <div className="flex gap-1">
          <Button variant="outline" size="sm" type="button" disabled={finished} onClick={() => setPlaying((v) => !v)}>
            {!finished && (playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />)}
            {finished ? "Finished" : playing ? "Pause" : "Play"}
          </Button>
          <Button variant="outline" size="sm" type="button" onClick={onStop}>
            <StopIcon aria-hidden />
            Stop replay
          </Button>
        </div>
      </div>
    </section>
  );
}
