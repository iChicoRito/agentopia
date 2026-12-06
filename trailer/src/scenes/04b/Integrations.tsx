// Scene 04b, main cut (prompt-24): the app's Integrations page as a pixel-art concept GUI, never the real screen.
// The page pops in over a moving circuit pattern; the four coding-app cards land one per beat and their Follow
// switches turn on with a spark, counting up their live agents; then the page scrolls to the desktop apps and more
// tools. Copy follows the app's Integrations page and logos use the trailer's pixel versions.
import {AbsoluteFill} from "remotion";
import type {Background} from "../../../../src/office/backgrounds";
import {PixelBurst} from "../../effects/pixelVfx.tsx";
import {PatternBackdrop} from "../../office/PatternBackdrop.tsx";
import {Chip, chipWidth, GUI, LetterTile, LogoTile, Panel, PopIn, Text, Toggle} from "../gui/Gui.tsx";
import {INTEGRATION_BEATS} from "./script.ts";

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
const WINDOW = {x: 40, y: 24, width: 880, height: 492} as const;
const CARD = {width: 408, height: 136, xs: [24, 448], ys: [90, 236]} as const;
const MORE_TOP = 424;
const TILE = {columns: 4, width: 199, height: 48, gapX: 11, gapY: 8} as const;
const SCROLL = 200;


const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const NEUTRAL = {edge: "#3a4256", fill: "transparent", ink: "#a9b0be"};
const GREEN = {edge: "#2d6b45", fill: "#12301f", ink: "#7ee2a1"};

/** `beats` are the scene's beat frames; half beats sit halfway to the next beat. */
export function Integrations({frame, beats}: {frame: number; beats: readonly number[]}) {
  const at = (n: number) => {
    const whole = Math.floor(n);
    const from = beats[whole] ?? beats.at(-1)!;
    const to = beats[whole + 1] ?? from + 14;
    return Math.round(from + (to - from) * (n - whole));
  };
  const flips = INTEGRATION_BEATS.follow.map(at);
  const following = flips.map((flip) => frame >= flip);
  const live = HARNESSES.reduce((sum, h, i) => sum + (following[i] ? Math.min(h.live, Math.floor((frame - flips[i]) / 3) + 1) : 0), 0);
  const followed = following.filter(Boolean).length;
  const [scrollFrom, scrollTo] = INTEGRATION_BEATS.scroll.map(at);
  const scroll = Math.round(SCROLL * easeInOut(Math.max(0, Math.min(1, (frame - scrollFrom) / Math.max(1, scrollTo - scrollFrom)))));
  const subtitle = `4 of 4 coding apps found on this computer · ${followed} ${followed === 1 ? "app" : "apps"} followed · ${live} live ${live === 1 ? "agent" : "agents"}`;

  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <PatternBackdrop background={BACKDROP} frame={frame} />
      <PopIn frame={frame} at={at(INTEGRATION_BEATS.window)} x={WINDOW.x} y={WINDOW.y} width={WINDOW.width} height={WINDOW.height}>
        <Panel x={0} y={0} width={WINDOW.width} height={WINDOW.height} style={{boxShadow: "0 6px 0 #05070d"}}>
          <div style={{position: "absolute", left: 0, top: -scroll, width: WINDOW.width, height: WINDOW.height + SCROLL}}>
            <Text text="Integrations" x={24} y={18} scale={3} />
            <Text text={subtitle} x={24} y={52} color={GUI.muted} />
            <Text text="On this computer" x={24} y={74} color={GUI.faint} />
            {HARNESSES.map((harness, index) => {
              const x = CARD.xs[index % 2];
              const y = CARD.ys[Math.floor(index / 2)];
              const on = following[index];
              const count = on ? Math.min(harness.live, Math.floor((frame - flips[index]) / 3) + 1) : 0;
              return (
                <PopIn key={harness.name} frame={frame} at={at(INTEGRATION_BEATS.cards[index])} x={x} y={y} width={CARD.width} height={CARD.height}>
                  <div style={{position: "absolute", inset: 0, background: GUI.row, border: `1px solid ${on ? "#2d6b45" : GUI.panelEdge}`, borderRadius: 6}} />
                  <LogoTile x={14} y={14} logo={harness.logo} size={56} />
                  <Text text={harness.name} x={82} y={16} scale={2} />
                  <Chip x={82} y={40} label={on ? "Following" : "Paused"} {...(on ? GREEN : NEUTRAL)} />
                  <Chip x={82 + chipWidth(on ? "Following" : "Paused", false) + 4} y={40} label="CLI" {...NEUTRAL} />
                  <Text text="Follow" x={CARD.width - 84} y={19} color={GUI.muted} />
                  <Toggle x={CARD.width - 40} y={17} on={on} />
                  <Text text="Reads its files: sessions, transcripts and running programs" x={14} y={80} color={GUI.muted} />
                  {[["Running", on ? "Yes" : "-"], ["Live agents", String(count)], ["Last event", on ? harness.last : "-"]].map(([label, value], col) => (
                    <div key={label}>
                      <Text text={label} x={14 + col * 126} y={100} color={GUI.faint} />
                      <Text text={value} x={14 + col * 126} y={113} color={on ? GUI.text : GUI.muted} />
                    </div>
                  ))}
                </PopIn>
              );
            })}
            <PopIn frame={frame} at={scrollFrom} x={24} y={392} width={500} height={28}>
              <Text text="Desktop apps and more tools" x={0} y={0} scale={2} />
              <Text text="Installation and process presence. Agents appear in the card named beside them." x={0} y={19} color={GUI.muted} />
            </PopIn>
            {MORE.map((app, index) => {
              const x = 24 + (index % TILE.columns) * (TILE.width + TILE.gapX);
              const y = MORE_TOP + 10 + Math.floor(index / TILE.columns) * (TILE.height + TILE.gapY);
              return (
                <PopIn key={app.name} frame={frame} at={at(INTEGRATION_BEATS.more) + index * 2} x={x} y={y} width={TILE.width} height={TILE.height}>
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
      </PopIn>
      {flips.map((flip, index) => (
        <PixelBurst key={`follow-${index}`} at={flip} count={14} seed={`04b-follow-${index}`}
          x={WINDOW.x + CARD.xs[index % 2] + CARD.width - 28} y={WINDOW.y + CARD.ys[Math.floor(index / 2)] + 23} />
      ))}
      {INTEGRATION_BEATS.cards.map((beat, index) => (
        <PixelBurst key={`card-${index}`} at={at(beat)} count={18} seed={`04b-card-${index}`}
          x={WINDOW.x + CARD.xs[index % 2] + 42} y={WINDOW.y + CARD.ys[Math.floor(index / 2)] + 42} />
      ))}
    </AbsoluteFill>
  );
}
