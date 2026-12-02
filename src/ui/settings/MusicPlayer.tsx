import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Square, Volume1, Volume2 } from "lucide-react";
import { cn } from "cn";
import { Button } from "../../components/ui/button";
import { TRACKS, useMusic } from "../../music/player";
import { useSoundVolume } from "../../sound/volume";
import { SectionCard } from "../Page";
import { AUDIO_FOCUS } from "./focus";
import { NowPlayingHero } from "./NowPlayingHero";
import { RangeRow, SwitchRow } from "./rows";
import { TrackLibrary } from "./TrackLibrary";

const LOOP_LABELS = { off: "Repeat off", all: "Repeat all", one: "Repeat one" } as const;

/** The Audio tab: one Music card with the player and library side by side, then the levels. */
export function AudioSettings() {
  const current = useMusic((s) => s.current);
  const playing = useMusic((s) => s.playing);
  const loop = useMusic((s) => s.loop);
  const shuffle = useMusic((s) => s.shuffle);
  const position = useMusic((s) => s.position);
  const duration = useMusic((s) => s.duration);
  const autoplay = useMusic((s) => s.autoplay);
  const volume = useMusic((s) => s.volume);
  const toggle = useMusic((s) => s.toggle);
  const stop = useMusic((s) => s.stop);
  const next = useMusic((s) => s.next);
  const prev = useMusic((s) => s.prev);
  const seek = useMusic((s) => s.seek);
  const cycleLoop = useMusic((s) => s.cycleLoop);
  const setShuffle = useMusic((s) => s.setShuffle);
  const chooseById = useMusic((s) => s.chooseById);
  const setAutoplay = useMusic((s) => s.setAutoplay);
  const setVolume = useMusic((s) => s.setVolume);
  const soundVolume = useSoundVolume((s) => s.volume);
  const setSoundVolume = useSoundVolume((s) => s.setVolume);

  const track = current !== null ? TRACKS[current] ?? null : null;

  return (
    <div className="grid gap-4">
      <SectionCard
        title="Music"
        description={<span className="font-medium">Music plays across Agentopia; its volume is separate from interface sounds. Choosing an appearance theme starts that theme's track.</span>}
        className="rounded-lg [&>div:first-child]:py-3"
      >
        <div className="grid gap-4 px-4 py-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-stretch">
          <div className="flex min-w-0 flex-col items-center justify-center gap-3 text-center">
            <NowPlayingHero
              track={track}
              playing={playing}
              position={position}
              duration={duration}
              onSeek={seek}
              className="w-full px-0 py-0"
            />
            <div role="group" aria-label="Playback" className="flex w-full items-center justify-center gap-1">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous track" onClick={prev} className={cn(AUDIO_FOCUS, "rounded-lg")}>
                <SkipBack aria-hidden className="size-4" />
              </Button>
              <Button
                type="button"
                size="icon-lg"
                aria-label="Play or pause"
                aria-pressed={playing}
                onClick={toggle}
                className={AUDIO_FOCUS}
              >
                {playing ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Stop" onClick={() => stop()} className={cn(AUDIO_FOCUS, "rounded-lg")}>
                <Square aria-hidden className="size-4" />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Next track" onClick={next} className={cn(AUDIO_FOCUS, "rounded-lg")}>
                <SkipForward aria-hidden className="size-4" />
              </Button>
              <span className="ml-2 flex items-center gap-1">
                <Button
                  type="button"
                  variant={loop === "off" ? "ghost" : "secondary"}
                  size="icon-sm"
                  aria-label={LOOP_LABELS[loop]}
                  onClick={cycleLoop}
                  className={cn(AUDIO_FOCUS, "rounded-lg")}
                >
                  {loop === "one" ? <Repeat1 aria-hidden className="size-4" /> : <Repeat aria-hidden className="size-4" />}
                </Button>
                <Button
                  type="button"
                  variant={shuffle ? "secondary" : "ghost"}
                  size="icon-sm"
                  aria-label="Shuffle"
                  aria-pressed={shuffle}
                  onClick={() => setShuffle(!shuffle)}
                  className={cn(AUDIO_FOCUS, "rounded-lg")}
                >
                  <Shuffle aria-hidden className="size-4" />
                </Button>
              </span>
            </div>
            <div className="w-full border-t border-border">
              <SwitchRow
                checked={autoplay}
                onChange={setAutoplay}
                label="Start music automatically"
                hint={autoplay
                  ? "After START, replays your saved pick, or a random Office track if none is saved."
                  : "Music starts only when you choose it."}
                switchClassName={AUDIO_FOCUS}
                centered
                hintClassName="text-xs font-medium"
              />
            </div>
          </div>
          <div className="flex min-w-0 flex-col">
            <h4 className="flex items-baseline gap-2 px-3 text-sm font-semibold text-foreground">
              Library
              <span className="text-xs font-medium text-muted-foreground tabular-nums">{TRACKS.length}</span>
            </h4>
            <TrackLibrary currentId={track?.id ?? null} playing={playing} onChoose={chooseById} />
          </div>
        </div>
      </SectionCard>
      <SectionCard
        title="Levels"
        description={<span className="font-medium">Music and interface sounds have independent levels.</span>}
        className="rounded-lg [&>div:first-child]:py-3"
      >
        <RangeRow
          id="music-volume"
          label="Music volume"
          icon={Volume2}
          value={volume}
          min={0}
          max={1}
          step={0.01}
          display={`${Math.round(volume * 100)}%`}
          onChange={setVolume}
          valueClassName="font-medium"
        />
        <RangeRow
          id="sound-volume"
          label="Sound volume"
          icon={Volume1}
          value={soundVolume}
          min={0}
          max={1}
          step={0.01}
          display={`${Math.round(soundVolume * 100)}%`}
          onChange={setSoundVolume}
          valueClassName="font-medium"
        />
        <p className="px-4 py-3 text-xs font-medium leading-snug text-muted-foreground">Music plays at half volume outside Home and My Office.</p>
      </SectionCard>
    </div>
  );
}
