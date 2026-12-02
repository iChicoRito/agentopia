import { cn } from "cn";
import type { Track } from "../../music/player";
import { Artwork } from "./Artwork";
import { AUDIO_FOCUS } from "./focus";
import { formatMusicTime } from "./format";
import { trackSubtitle } from "./tracks";

/**
 * The Audio card's now-playing block: artwork with the title and one muted context line, then a
 * full-width seek row with the times flanking the track. The primary Play/Pause lives in the
 * transport row in MusicPlayer. The title and context line share a polite live region; the ticking
 * time stays outside it.
 */
export function NowPlayingHero({ track, playing, position, duration, onSeek, className }: {
  track: Track | null;
  playing: boolean;
  position: number;
  duration: number;
  onSeek(seconds: number): void;
  className?: string;
}) {
  const seekable = track !== null && duration > 0;
  const positionText = formatMusicTime(position);
  const durationText = formatMusicTime(duration);
  const meta = track
    ? `${trackSubtitle(track)} · ${playing ? "Playing" : "Paused"}`
    : "Choose a track below or press Play";

  return (
    <div className={cn("flex flex-col gap-3 px-4 py-4", className)}>
      <div className="flex w-full flex-col items-center justify-center gap-3 text-center">
        <Artwork theme={track?.theme ?? null} size={112} animate className="rounded-sm" />
        <div aria-live="polite" aria-atomic="true" className="w-full max-w-56 text-center">
          <h4 className="mx-auto max-w-full truncate text-base font-semibold text-foreground">{track ? track.title : "Nothing playing"}</h4>
          <p className="mx-auto mt-1 max-w-full truncate text-[13px] font-medium text-muted-foreground">{meta}</p>
        </div>
      </div>
      <div className="flex w-full min-w-0 items-center gap-2">
        <span className="w-9 shrink-0 text-right text-[11px] font-medium text-muted-foreground tabular-nums">{positionText}</span>
        <input
          type="range"
          min={0}
          max={seekable ? duration : 0}
          step={0.1}
          value={seekable ? Math.min(position, duration) : 0}
          disabled={!seekable}
          aria-label="Seek"
          aria-valuetext={`${positionText} of ${durationText}`}
          onChange={(e) => onSeek(Number(e.target.value))}
          className={cn("h-4 min-w-0 flex-1 accent-primary outline-none disabled:opacity-50", AUDIO_FOCUS)}
        />
        <span className="w-9 shrink-0 text-left text-[11px] font-medium text-muted-foreground tabular-nums">{durationText}</span>
      </div>
    </div>
  );
}
