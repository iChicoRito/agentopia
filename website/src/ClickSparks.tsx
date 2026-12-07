import { useEffect } from "react";
import effects from "../../src/assets/sprites/effects.json";
import sheet from "../../src/assets/sprites/effects.png";

const SCALE = 3;
const tag = effects.meta.frameTags.find((t) => t.name === "sparks")!;
const { frame: f, duration } = Object.values(effects.frames)[tag.from];
const W = f.w * SCALE;
const H = f.h * SCALE;

/** The app's sparks burst wherever a visitor clicks, the same one an agent gets when poked. Plain DOM, no re-render. */
export function ClickSparks() {
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const onDown = (e: PointerEvent) => {
      // An agent plays its own poke burst (AgentShowcase).
      if (e.button !== 0 || motion.matches || (e.target as Element).closest?.("[data-poke]")) return;
      const s = document.createElement("span");
      s.setAttribute("aria-hidden", "true");
      s.className = "sprite-once pointer-events-none fixed z-[100] block";
      Object.assign(s.style, {
        left: `${e.clientX - W / 2}px`,
        top: `${e.clientY - H / 2}px`,
        width: `${W}px`,
        height: `${H}px`,
        backgroundImage: `url(${sheet})`,
        backgroundSize: `${effects.meta.size.w * SCALE}px ${effects.meta.size.h * SCALE}px`,
        backgroundPositionY: `${-f.y * SCALE}px`,
      });
      s.style.setProperty("--x0", `${-f.x * SCALE}px`);
      s.style.setProperty("--cell", `${W}px`);
      s.style.setProperty("--frames", String(tag.to - tag.from + 1));
      s.style.setProperty("--ms", String(duration));
      s.addEventListener("animationend", () => s.remove());
      document.body.append(s);
    };
    addEventListener("pointerdown", onDown, { passive: true });
    return () => removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
