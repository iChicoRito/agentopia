// Vertical scene 04b — Integrations. The app's Integrations page as the same pixel-art concept GUI
// as the 16:9 cut, rebuilt for 540x960: a full-width 540x860 window over the moving circuit pattern,
// four harness cards in one column, then the page scrolls to the desktop-app catalogue in two
// columns. Cues, copy, Follow/scroll timing and the PopIn choreography are the landscape ones.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import type {Background} from "../../../../src/office/backgrounds";
import {PixelBurst} from "../../effects/pixelVfx.tsx";
import {PatternBackdrop} from "../../office/PatternBackdrop.tsx";
import {Chip, chipWidth, GUI, LetterTile, LogoTile, Panel, PopIn, Text, Toggle} from "../../scenes/gui/Gui.tsx";
import {INTEGRATION_BEATS} from "../../scenes/04b/script.ts";
import {getBeatMap} from "../../timing/index.ts";
import type {SceneProps} from "../../types.ts";
import {VERTICAL_W} from "../design.ts";

const HARNESSES = [
  {name: "Claude Code", logo: "claudecode", live: 3, last: "now"},
  {name: "Codex", logo: "codex", live: 2, last: "2s ago"},
  {name: "OpenCode", logo: "opencode", live: 1, last: "5s ago"},
  {name: "Gemini CLI", logo: "geminicli", live: 1, last: "1s ago"},
] as const;

/** Desktop apps and more tools (src-tauri catalog): its kind, and the card its agents appear in. */
const MORE = [
  {name: "Claude Desktop", logo: "claude", kind: "Desktop", card: "Claude Code"},
  {name: "ChatGPT Desktop", logo: "openai", kind: "Desktop", card: "Codex"},
  {name: "OpenCode Desktop", logo: "opencode", kind: "Desktop", card: "OpenCode"},
  {name: "Antigravity", logo: "antigravity", kind: "Desktop", card: "Other tools"},
  {name: "Antigravity CLI", logo: "antigravity", kind: "CLI", card: "Other tools"},
  {name: "DeepSeek Harness Desktop", logo: "deepseek", kind: "Desktop", card: "Other tools"},
  {name: "DeepSeek Harness CLI", logo: "deepseek", kind: "CLI", card: "Other tools"},
  {name: "DeepSeek TUI (dsh-tui)", logo: "deepseek", kind: "TUI", card: "Other tools"},
  {name: "Command Code", logo: "commandcode", kind: "CLI", card: "Other tools"},
  {name: "Command Code Desktop", logo: "commandcode", kind: "Desktop", card: null},
  {name: "Pi", kind: "CLI", card: "Other tools"},
  {name: "OMP", kind: "CLI", card: "Other tools"},
  {name: "Hermes Agent", logo: "hermesagent", kind: "CLI", card: "Other tools"},
  {name: "Hermes Desktop", logo: "hermesagent", kind: "Desktop", card: "Other tools"},
] as const;

const BACKDROP: Background = {pattern: "circuit", tint: "night", motion: "slow"} as Background;
/** The page is exactly the frame width; the circuit shows above and below it, and the page ends at SAFE.bottom. */
const WINDOW = {x: 0, y: 50, width: VERTICAL_W, height: 750} as const;
/** 4 cards at 150 + 12 gap end at 728: the whole fourth card shows before the page scrolls. */
const CARD = {width: 500, height: 150, x: 20, top: 92, gap: 12} as const;
const CARD_TOPS = [0, 1, 2, 3].map((row) => CARD.top + row * (CARD.height + CARD.gap));
/** Desktop-app tiles: two columns of 246 x 52, as in the landscape catalogue. */
const TILE = {columns: 2, width: 246, height: 52, gapX: 8, gapY: 8, left: 20} as const;
const MORE_TOP = 842;
/** With the window at y=50 this puts the section title at screen y=326 and the catalogue at 372..784. */
const SCROLL = 520;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const NEUTRAL = {edge: "#3a4256", fill: "transparent", ink: "#a9b0be"};
const GREEN = {edge: "#2d6b45", fill: "#12301f", ink: "#7ee2a1"};

/** `beats` are the scene's beat frames; half beats sit halfway to the next beat. */
export default function VerticalIntegrations({startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const map = getBeatMap("main");
  const beats = map.beats
    .filter((beat) => beat.frame >= startFrame && beat.frame < startFrame + durationInFrames)
    .map((beat) => beat.frame - startFrame);
  const at = (n: number) => {
    const whole = Math.floor(n);
    const from = beats[whole] ?? beats.at(-1)!;
    const to = beats[whole + 1] ?? from + 14;
    return Math.round(from + (to - from) * (n - whole));
  };
  const flips = INTEGRATION_BEATS.follow.map(at);
  const following = flips.map((flip) => frame >= flip);
  const live = HARNESSES.reduce(
    (sum, harness, index) => sum + (following[index] ? Math.min(harness.live, Math.floor((frame - flips[index]) / 3) + 1) : 0),
    0,
  );
  const followed = following.filter(Boolean).length;
  const [scrollFrom, scrollTo] = INTEGRATION_BEATS.scroll.map(at);
  const scroll = Math.round(
    SCROLL * easeInOut(Math.max(0, Math.min(1, (frame - scrollFrom) / Math.max(1, scrollTo - scrollFrom)))),
  );
  const subtitle = `${followed} ${followed === 1 ? "app" : "apps"} followed · ${live} live ${live === 1 ? "agent" : "agents"}`;

  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <PatternBackdrop background={BACKDROP} frame={frame} />
      <PopIn frame={frame} at={at(INTEGRATION_BEATS.window)} x={WINDOW.x} y={WINDOW.y}
        width={WINDOW.width} height={WINDOW.height}>
        <Panel x={0} y={0} width={WINDOW.width} height={WINDOW.height} style={{boxShadow: "0 6px 0 #05070d"}}>
          <div style={{position: "absolute", left: 0, top: -scroll, width: WINDOW.width, height: WINDOW.height + SCROLL}}>
            <Text text="Integrations" x={20} y={18} scale={3} />
            <Text text="4 of 4 coding apps found on this computer" x={20} y={52} color={GUI.muted} />
            <Text text={subtitle} x={20} y={64} color={GUI.muted} />
            <Text text="On this computer" x={20} y={74} color={GUI.faint} />
            {HARNESSES.map((harness, index) => {
              const top = CARD_TOPS[index];
              const on = following[index];
              const count = on ? Math.min(harness.live, Math.floor((frame - flips[index]) / 3) + 1) : 0;
              return (
                <PopIn key={harness.name} frame={frame} at={at(INTEGRATION_BEATS.cards[index])}
                  x={CARD.x} y={top} width={CARD.width} height={CARD.height}>
                  <div style={{
                    position: "absolute", inset: 0, background: GUI.row,
                    border: `1px solid ${on ? "#2d6b45" : GUI.panelEdge}`, borderRadius: 6,
                  }} />
                  <LogoTile x={14} y={14} logo={harness.logo} size={56} />
                  <Text text={harness.name} x={82} y={16} scale={2} />
                  <Chip x={82} y={40} label={on ? "Following" : "Paused"} {...(on ? GREEN : NEUTRAL)} />
                  <Chip x={82 + chipWidth(on ? "Following" : "Paused", false) + 4} y={40} label="CLI" {...NEUTRAL} />
                  <Text text="Follow" x={CARD.width - 84} y={19} color={GUI.muted} />
                  <Toggle x={CARD.width - 40} y={17} on={on} />
                  <Text text="Reads its files: sessions, transcripts and running programs" x={14} y={88} color={GUI.muted} />
                  {[["Running", on ? "Yes" : "-"], ["Live agents", String(count)], ["Last event", on ? harness.last : "-"]].map(
                    ([label, value], col) => (
                      <div key={label}>
                        <Text text={label} x={14 + col * 160} y={112} color={GUI.faint} />
                        <Text text={value} x={14 + col * 160} y={126} color={on ? GUI.text : GUI.muted} />
                      </div>
                    ),
                  )}
                </PopIn>
              );
            })}
            <PopIn frame={frame} at={scrollFrom} x={20} y={796} width={500} height={30}>
              <Text text="Desktop apps and more tools" x={0} y={0} scale={2} />
              <Text text="Installation and process presence. Agents appear in the card named beside them." x={0} y={19} color={GUI.muted} />
            </PopIn>
            {MORE.map((app, index) => {
              const x = TILE.left + (index % TILE.columns) * (TILE.width + TILE.gapX);
              const y = MORE_TOP + Math.floor(index / TILE.columns) * (TILE.height + TILE.gapY);
              return (
                <PopIn key={app.name} frame={frame} at={at(INTEGRATION_BEATS.more) + index * 2}
                  x={x} y={y} width={TILE.width} height={TILE.height}>
                  <div style={{position: "absolute", inset: 0, background: GUI.row, border: `1px solid ${GUI.panelEdge}`, borderRadius: 5}} />
                  {"logo" in app ? <LogoTile x={9} y={9} logo={app.logo} /> : <LetterTile x={9} y={9} letter={app.name[0]} />}
                  <Text text={app.name} x={48} y={10} />
                  <Chip x={48} y={26} label={app.kind} {...NEUTRAL} />
                  <Text text={app.card ? `→ ${app.card}` : "Presence only"} x={53 + chipWidth(app.kind, false)} y={28} color={GUI.muted} />
                </PopIn>
              );
            })}
          </div>
        </Panel>
        {/* The follow sparks and card bursts stay inside the window instead of spilling onto the circuit. */}
        <div style={{position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none"}}>
          {flips.map((flip, index) => (
            <PixelBurst key={`follow-${index}`} at={flip} count={14} seed={`04b-follow-${index}`}
              x={CARD.x + CARD.width - 28} y={CARD_TOPS[index] + 23} />
          ))}
          {INTEGRATION_BEATS.cards.map((beat, index) => (
            <PixelBurst key={`card-${index}`} at={at(beat)} count={18} seed={`04b-card-${index}`}
              x={CARD.x + 42} y={CARD_TOPS[index] + 42} />
          ))}
        </div>
      </PopIn>
    </AbsoluteFill>
  );
}
