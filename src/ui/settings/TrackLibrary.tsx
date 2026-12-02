import { memo, useState } from "react";
import { Play } from "lucide-react";
import { cn } from "cn";
import { TRACKS } from "../../music/player";
import { playUi } from "../../sound/ui";
import { Artwork } from "./Artwork";
import { AUDIO_FOCUS } from "./focus";
import { filterTracks, groupTracks, trackSubtitle } from "./tracks";

/** The row's focus ring uses a 4 px offset so it fits inside the list's 8 px side inset. */
const ROW_FOCUS = "focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background";

/** Three bars that pulse softly: the current row's playing indicator. Still under reduced motion. */
function PlayingBars() {
  return (
    <span aria-hidden className="absolute right-1 bottom-1 flex items-end gap-1 rounded-sm bg-foreground/55 px-1 py-1">
      <span className="h-0.5 w-0.5 animate-pulse bg-background motion-reduce:animate-none" style={{ animationDelay: "0ms" }} />
      <span className="h-1.5 w-0.5 animate-pulse bg-background motion-reduce:animate-none" style={{ animationDelay: "180ms" }} />
      <span className="h-1 w-0.5 animate-pulse bg-background motion-reduce:animate-none" style={{ animationDelay: "360ms" }} />
    </span>
  );
}

/**
 * The visible 55-track library: a sticky filter row over a bounded, focusable scroll region. Rows
 * keep the Office / Title screen / Themes grouping and order, show a 40 px artwork tile and play on
 * click. Only the current row's tile animates while the track is playing (at most one live canvas);
 * every other row uses the cached static frame. All state here is local; no store key is added.
 */
export const TrackLibrary = memo(function TrackLibrary({ currentId, playing, onChoose }: {
  currentId: string | null;
  playing: boolean;
  onChoose(id: string): void;
}) {
  const [query, setQuery] = useState("");
  const filtered = filterTracks(TRACKS, query);
  const groups = groupTracks(filtered).filter((group) => group.tracks.length > 0);

  return (
    <div className="py-3">
      <div
        role="region"
        aria-label="Track library"
        tabIndex={0}
        className={cn("h-96 overflow-y-auto overscroll-contain outline-none", AUDIO_FOCUS)}
      >
        <div className="sticky top-0 z-20 flex items-center gap-3 bg-card/95 px-3 py-1 backdrop-blur">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tracks"
            aria-label="Filter tracks"
            className={cn("h-9 min-w-0 flex-1 rounded-sm bg-muted/60 px-3 text-sm font-medium outline-none placeholder:text-muted-foreground", AUDIO_FOCUS)}
          />
          <p aria-live="polite" className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
            {filtered.length} of {TRACKS.length}
          </p>
        </div>
        {groups.length === 0 ? (
          <p className="px-3 py-4 text-sm font-medium text-muted-foreground">No tracks match</p>
        ) : groups.map((group, index) => (
          <section
            key={group.id}
            aria-labelledby={`track-group-${group.id}`}
            className={index > 0 ? "border-t border-border" : undefined}
          >
            <h5
              id={`track-group-${group.id}`}
              className="sticky top-11 z-10 flex h-8 items-center gap-2 bg-card/95 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase backdrop-blur"
            >
              {group.label}
              <span className="tabular-nums">{group.tracks.length}</span>
            </h5>
            <ul className="px-2">
              {group.tracks.map((track) => {
                const on = currentId === track.id;
                return (
                  <li key={track.id}>
                    <button
                      type="button"
                      aria-current={on ? "true" : undefined}
                      onClick={() => {
                        playUi("click");
                        onChoose(track.id);
                      }}
                      className={cn(
                        "group flex h-14 w-full items-center gap-2 rounded-sm px-1 text-left outline-none transition-colors",
                        ROW_FOCUS,
                        on ? "bg-muted/70" : "hover:bg-muted/50",
                      )}
                    >
                      <span className="relative size-10 shrink-0">
                        <Artwork theme={track.theme} size={40} animate={on && playing} className="rounded-sm" />
                        {on && playing && <PlayingBars />}
                        <span className="absolute inset-0 z-10 grid place-items-center rounded-sm bg-foreground/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                          <Play aria-hidden className="size-3.5 text-background" />
                        </span>
                      </span>
                      <span className="grid min-w-0 flex-1 gap-1">
                        <span className={cn("truncate text-sm font-medium", on ? "text-primary" : "text-foreground")}>{track.title}</span>
                        <span className="truncate text-xs font-medium text-muted-foreground">{trackSubtitle(track)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
});
