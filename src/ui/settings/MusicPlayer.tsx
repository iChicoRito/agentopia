import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Square } from "lucide-react";
import { cn } from "cn";
import { Button } from "../../components/ui/button";
import { TRACKS, useMusic } from "../../music/player";
import { playUi } from "../../sound/ui";
import { useSoundVolume } from "../../sound/volume";
import { SectionCard } from "../Page";
import { formatMusicTime } from "./format";
import { RangeRow, SwitchRow } from "./rows";
import { groupTracks } from "./tracks";

const LOOP_LABELS = { off: "Repeat off", all: "Repeat all", one: "Repeat one" } as const;

/** The player: every track, the transport, loop and shuffle, and the seek bar. */
export function MusicPlayer() {
  const current = useMusic((s) => s.current);
  const playing = useMusic((s) => s.playing);
  const loop = useMusic((s) => s.loop);
  const shuffle = useMusic((s) => s.shuffle);
  const position = useMusic((s) => s.position);
  const duration = useMusic((s) => s.duration);
  const chooseById = useMusic((s) => s.chooseById);
  const toggle = useMusic((s) => s.toggle);
  const stop = useMusic((s) => s.stop);
  const next = useMusic((s) => s.next);
  const prev = useMusic((s) => s.prev);
  const seek = useMusic((s) => s.seek);
  const cycleLoop = useMusic((s) => s.cycleLoop);
  const setShuffle = useMusic((s) => s.setShuffle);

  const seekable = current !== null && duration > 0;
  const groups = groupTracks(TRACKS);

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <h4 className="flex items-baseline gap-1.5 px-0.5 text-xs font-medium text-muted-foreground">
          Tracks
          <span className="tabular-nums">{TRACKS.length}</span>
        </h4>
        <div role="group" aria-label="Tracks" className="max-h-72 overflow-y-auto overscroll-contain rounded-lg border border-border">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`track-group-${group.id}`}>
              <h5
                id={`track-group-${group.id}`}
                className="sticky top-0 z-10 flex items-baseline gap-1.5 border-b border-border bg-card/95 px-2.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur"
              >
                {group.label}
                <span className="tabular-nums">{group.tracks.length}</span>
              </h5>
              <ul className="grid gap-0.5 p-1">
                {group.tracks.map((track) => {
                  const on = current !== null && TRACKS[current]?.id === track.id;
                  return (
                    <li key={track.id}>
                      <button
                        type="button"
                        aria-current={on ? "true" : undefined}
                        onClick={() => {
                          playUi("click");
                          chooseById(track.id);
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          on ? "border-brand bg-brand/7 font-semibold text-foreground ring-1 ring-brand" : "border-transparent text-foreground hover:border-border hover:bg-muted/60",
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">{track.title}</span>
                        {on && <span className="shrink-0 text-xs font-normal text-primary">{playing ? "Playing" : "Paused"}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-center gap-4">
        <div role="group" aria-label="Playback" className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous track" onClick={prev}>
            <SkipBack aria-hidden />
          </Button>
          <Button type="button" size="icon-sm" aria-label={playing ? "Pause" : "Play"} aria-pressed={playing} onClick={toggle}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Stop" onClick={() => stop()}>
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
    </div>
  );
}

/** The Audio tab: autoplay, the player, music volume, and the independent sound volume. */
export function AudioSettings() {
  const autoplay = useMusic((s) => s.autoplay);
  const setAutoplay = useMusic((s) => s.setAutoplay);
  const volume = useMusic((s) => s.volume);
  const setVolume = useMusic((s) => s.setVolume);
  const soundVolume = useSoundVolume((s) => s.volume);
  const setSoundVolume = useSoundVolume((s) => s.setVolume);

  return (
    <div className="grid gap-4">
      <SectionCard title="Music" description="Music plays across Agentopia; its volume is separate from interface sounds. Choosing an appearance theme starts that theme's track.">
        <SwitchRow
          checked={autoplay}
          onChange={setAutoplay}
          label="Start music automatically"
          hint="After START, plays a random track from the library."
        />
        <div className="px-4 py-3">
          <MusicPlayer />
        </div>
        <RangeRow
          id="music-volume"
          label="Music volume"
          value={volume}
          min={0}
          max={1}
          step={0.01}
          display={`${Math.round(volume * 100)}%`}
          onChange={setVolume}
        />
      </SectionCard>
      <SectionCard title="Sound" description="Clicks, toggles and other interface sounds, separate from the music.">
        <RangeRow
          id="sound-volume"
          label="Sound volume"
          value={soundVolume}
          min={0}
          max={1}
          step={0.01}
          display={`${Math.round(soundVolume * 100)}%`}
          onChange={setSoundVolume}
        />
      </SectionCard>
      <p className="text-xs leading-snug text-muted-foreground">Music plays at half volume outside Home and My Office.</p>
    </div>
  );
}
