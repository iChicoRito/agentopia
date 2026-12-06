import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "cn";
import { Button } from "../../../src/components/ui/button";
import effects from "../../../src/assets/sprites/effects.json";
import effectSheet from "../../../src/assets/sprites/effects.png";
import indicators from "../../../src/assets/sprites/indicators.json";
import indicatorSheet from "../../../src/assets/sprites/indicators.png";
// The animations below, cut from the app's sprite sheets by website/scripts/agent-sprites.mjs: one 32 px row per
// animation and character, in the order of agent-sprites.json.
import layout from "../assets/agent-sprites.json";
import sheet from "../assets/agent-sprites.png";

const SCALE = 3;
const CELL = layout.cell * SCALE;
const ROWS = layout.states.length * layout.characters.length;

type Fx = "smoke" | "darkSmoke" | "pop" | "sparks";

/**
 * Each state in the app's own words (src/ui/labels.ts) with its animation and the mark the app draws above the head
 * (src/office/bubbles.ts). `fx` is a burst from the app's effects sheet, played as the state starts; the office does
 * not draw these around agents (the builder uses them), they are here to show the change.
 */
const STATES: { group: string; label: string; anim: string; mark?: string; fx?: Fx }[] = [
  { group: "Moving", label: "Walking", anim: "walk" },
  { group: "Moving", label: "Arriving", anim: "spawn", fx: "smoke" },
  { group: "Working", label: "Writing code", anim: "coding" },
  { group: "Working", label: "Reading files", anim: "reading" },
  { group: "Working", label: "Planning", anim: "planning" },
  { group: "Working", label: "Running tests", anim: "testing" },
  { group: "Talking", label: "Messaging an agent", anim: "collaborating", mark: "bubble_talk" },
  { group: "Talking", label: "Handing off work", anim: "delegating", mark: "bubble_handoff", fx: "pop" },
  { group: "Waiting", label: "Waiting", anim: "waiting", mark: "waiting" },
  { group: "Waiting", label: "Waiting on helpers", anim: "waiting", mark: "bubble_ask" },
  { group: "Waiting", label: "Needs your approval", anim: "permission", mark: "permission" },
  { group: "Finished", label: "Hit an error", anim: "error", mark: "error", fx: "darkSmoke" },
  { group: "Finished", label: "Done", anim: "completed", mark: "completed", fx: "sparks" },
  { group: "Finished", label: "Idle", anim: "resting" },
];
const GROUPS = [...new Set(STATES.map((s) => s.group))];

const CAST = [
  { name: "Claude", id: "claude" },
  { name: "Codex", id: "codex" },
  { name: "Gemini", id: "gemini" },
  { name: "DeepSeek", id: "deepseek" },
  { name: "Other AIs", id: "robot" },
];
const HELPERS = layout.characters.slice(5);

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs `tick` every `ms` while `el` is on screen. */
function useOnScreenInterval(el: React.RefObject<HTMLElement | null>, ms: number, tick: () => void, on = true) {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    const node = el.current;
    if (!node || !on || reduced()) return;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (e.isIntersecting) timer = window.setInterval(() => latest.current(), ms);
    });
    io.observe(node);
    return () => {
      io.disconnect();
      clearInterval(timer);
    };
  }, [el, ms, on]);
}

function Sprite({ character, anim }: { character: string; anim: string }) {
  const i = layout.states.findIndex((s) => s.name === anim);
  const s = layout.states[i];
  const row = i * layout.characters.length + layout.characters.indexOf(character);
  const style = {
    width: CELL,
    height: CELL,
    backgroundImage: `url(${sheet})`,
    backgroundSize: `${CELL * 8}px ${CELL * ROWS}px`,
    backgroundPositionY: -row * CELL,
    "--x0": "0px",
    "--cell": `${CELL}px`,
    "--frames": s.frames,
    "--ms": s.ms,
  } as CSSProperties;
  return <span className="sprite block" style={style} />;
}

type Sheet = { meta: { size: { w: number; h: number }; frameTags: { name: string; from: number; to: number }[] }; frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; duration: number }> };

/** One tagged animation from one of the app's small sheets: looping (a mark) or once (an effect, then gone). */
function Strip({ data, image, tag, once, onDone, className }: { data: Sheet; image: string; tag: string; once?: boolean; onDone?: () => void; className: string }) {
  const t = data.meta.frameTags.find((x) => x.name === tag)!;
  const { frame: f, duration } = Object.values(data.frames)[t.from];
  const style = {
    width: f.w * SCALE,
    height: f.h * SCALE,
    backgroundImage: `url(${image})`,
    backgroundSize: `${data.meta.size.w * SCALE}px ${data.meta.size.h * SCALE}px`,
    backgroundPositionY: -f.y * SCALE,
    "--x0": `${-f.x * SCALE}px`,
    "--cell": `${f.w * SCALE}px`,
    "--frames": t.to - t.from + 1,
    "--ms": duration,
  } as CSSProperties;
  return <span aria-hidden className={cn(once ? "sprite-once" : "sprite", "pointer-events-none absolute block", className)} style={style} onAnimationEnd={onDone} />;
}

/** Smoke rises from the feet; bursts sit over the body. */
const FX_PLACE: Record<Fx, string> = {
  smoke: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/3",
  darkSmoke: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/3",
  pop: "top-1/2 left-1/2 -translate-x-1/2 -translate-y-2/3",
  sparks: "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
};

function Actor({ name, character, state, mark }: { name: string; character: string; state: number; mark?: string }) {
  const { anim, fx: stateFx } = STATES[state];
  const [fx, setFx] = useState<{ name: Fx; id: number } | null>(null);

  // A state with an effect plays it as it starts.
  useEffect(() => {
    if (stateFx && !reduced()) setFx((f) => ({ name: stateFx, id: (f?.id ?? 0) + 1 }));
  }, [state, stateFx]);

  const poke = () => {
    if (!reduced()) setFx((f) => ({ name: "sparks", id: (f?.id ?? 0) + 1 }));
  };

  return (
    <li className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={poke}
        aria-label={`Poke ${name}`}
        data-poke
        className="relative mt-10 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {mark && <Strip key={mark} data={indicators} image={indicatorSheet} tag={mark} className="-top-9 left-1/2 -translate-x-1/2" />}
        <Sprite key={`${character}-${anim}`} character={character} anim={anim} />
        {fx && <Strip key={fx.id} data={effects} image={effectSheet} tag={fx.name} once onDone={() => setFx(null)} className={FX_PLACE[fx.name]} />}
      </button>
      <span className="text-sm font-medium">{name}</span>
    </li>
  );
}

/** Every agent acting out one state at a time. It plays through them until a visitor picks one or tabs into the buttons. */
export function AgentShowcase() {
  const stage = useRef<HTMLDivElement>(null);
  const [state, setState] = useState(2);
  const [auto, setAuto] = useState(true);
  const [helper, setHelper] = useState(0);

  useOnScreenInterval(stage, 2800, () => setState((s) => (s + 1) % STATES.length), auto);
  // The helper robots take turns, a new one every half second.
  useOnScreenInterval(stage, 500, () => setHelper((h) => (h + 1) % HELPERS.length));

  const current = STATES[state];
  // A helper that finishes reports back with a "done" bubble instead of the tick (src/office/bubbles.ts).
  const helperMark = current.anim === "completed" ? "bubble_done" : current.mark;

  return (
    <div ref={stage} className="grid overflow-hidden rounded-xl border bg-card md:grid-cols-[13rem_minmax(0,1fr)]">
      {/* The controls: a sidebar on wide screens, one row to swipe on phones. */}
      <div role="group" aria-label="Show the agents" onFocus={() => setAuto(false)} className="flex gap-1 overflow-x-auto border-b p-2 md:flex-col md:gap-4 md:overflow-visible md:border-r md:border-b-0 md:p-3">
        {GROUPS.map((g) => (
          <div key={g} className="flex shrink-0 gap-1 md:flex-col">
            <p className="hidden px-2 pb-1 text-xs font-medium text-muted-foreground md:block">{g}</p>
            {STATES.map((s, i) =>
              s.group !== g ? null : (
                <Button
                  key={s.label}
                  type="button"
                  size="sm"
                  variant={i === state ? "secondary" : "ghost"}
                  aria-pressed={i === state}
                  onClick={() => {
                    setAuto(false);
                    setState(i);
                  }}
                  className="shrink-0 justify-start md:w-full"
                >
                  {s.label}
                </Button>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-col justify-center px-4 pt-8 pb-10">
        <p className="text-center text-lg font-medium">{current.label}</p>
        <ul className="mx-auto mt-6 grid w-full max-w-xl grid-cols-3 gap-y-8">
          {CAST.map((c) => (
            <Actor key={c.id} name={c.name} character={c.id} state={state} mark={current.mark} />
          ))}
          <Actor name="Helpers" character={HELPERS[helper]} state={state} mark={helperMark} />
        </ul>
        <p className="mt-8 text-center text-xs text-muted-foreground">Click an agent to poke it.</p>
      </div>
    </div>
  );
}
