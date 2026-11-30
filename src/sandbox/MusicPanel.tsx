import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Square, Volume2 } from "lucide-react";
import { cn } from "cn";
import { Button } from "../components/ui/button";
import { TRACKS, useMusic } from "../music/player";
import { playSandbox } from "../sound/sandbox";

/** m:ss for a position or duration in seconds; anything unusable reads 0:00. */
export function formatMusicTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const LOOP_LABELS = { off: "Repeat off", all: "Repeat all", one: "Repeat one" } as const;

/** The Music tab: the five tracks, transport, loop and shuffle, the seek bar and the user's base volume. */
export function MusicPanel() {
  const current = useMusic((s) => s.current);
  const playing = useMusic((s) => s.playing);
  const loop = useMusic((s) => s.loop);
  const shuffle = useMusic((s) => s.shuffle);
  const volume = useMusic((s) => s.volume);
  const position = useMusic((s) => s.position);
  const duration = useMusic((s) => s.duration);
  const choose = useMusic((s) => s.choose);
  const toggle = useMusic((s) => s.toggle);
  const stop = useMusic((s) => s.stop);
  const next = useMusic((s) => s.next);
  const prev = useMusic((s) => s.prev);
  const seek = useMusic((s) => s.seek);
  const cycleLoop = useMusic((s) => s.cycleLoop);
  const setShuffle = useMusic((s) => s.setShuffle);
  const setVolume = useMusic((s) => s.setVolume);

  const seekable = current !== null && duration > 0;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <h4 className="flex items-baseline gap-1.5 px-0.5 text-xs font-medium text-muted-foreground">
          Tracks
          <span className="tabular-nums">{TRACKS.length}</span>
        </h4>
        <ul className="grid gap-1">
          {TRACKS.map((t, i) => {
            const on = current === i;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={() => {
                    playSandbox("tool-switch");
                    choose(i);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    on ? "border-brand bg-brand/7 font-semibold text-foreground ring-1 ring-brand" : "border-transparent text-foreground hover:border-border hover:bg-muted/60",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  {on && <span className="shrink-0 text-xs font-normal text-primary">{playing ? "Playing" : "Paused"}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex items-center justify-center gap-4">
        <div role="group" aria-label="Playback" className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous track" onClick={prev}>
            <SkipBack aria-hidden />
          </Button>
          <Button type="button" size="icon-sm" aria-label={playing ? "Pause" : "Play"} aria-pressed={playing} onClick={toggle}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Stop" onClick={stop}>
            <Square aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Next track" onClick={next}>
            <SkipForward aria-hidden />
          </Button>
        </div>
        <div role="group" aria-label="Playback options" className="flex items-center gap-1">
          <Button
            type="button"
            variant={loop === "off" ? "ghost" : "secondary"}
            size="icon-sm"
            aria-label={LOOP_LABELS[loop]}
            aria-pressed={loop !== "off"}
            onClick={cycleLoop}
          >
            {loop === "one" ? <Repeat1 aria-hidden /> : <Repeat aria-hidden />}
          </Button>
          <Button
            type="button"
            variant={shuffle ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label={shuffle ? "Shuffle on" : "Shuffle off"}
            aria-pressed={shuffle}
            onClick={() => setShuffle(!shuffle)}
          >
            <Shuffle aria-hidden />
          </Button>
        </div>
      </div>

      <div className="grid gap-1">
        <input
          type="range"
          min={0}
          max={seekable ? duration : 0}
          step={0.1}
          value={seekable ? Math.min(position, duration) : 0}
          disabled={!seekable}
          aria-label="Seek"
          onChange={(e) => seek(Number(e.target.value))}
          className="w-full accent-primary disabled:opacity-50"
        />
        <div className="flex justify-between px-0.5 text-xs text-muted-foreground tabular-nums">
          <span>{formatMusicTime(position)}</span>
          <span>{formatMusicTime(duration)}</span>
        </div>
      </div>

      <label className="grid gap-1">
        <span className="flex items-center justify-between px-0.5 text-xs font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Volume2 aria-hidden className="size-3.5" />
            Volume
          </span>
          <span className="tabular-nums">{Math.round(volume * 100)}%</span>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          aria-label="Volume"
          onChange={(e) => setVolume(Number(e.target.value))}
          className="w-full accent-primary"
        />
      </label>

      <p className="text-xs leading-snug text-muted-foreground">Plays across Agentopia; half volume outside My Office and Home.</p>
    </div>
  );
}
