import { Img } from "remotion";
import { sampleAnimation } from "../../office/animations.ts";
import type { CharacterSheet } from "../../office/types.ts";

/** A character's spawn animation, then its idle, standing on (x, y). */
export function Portrait({ sheet, age, x, y, scale }: {
  sheet: CharacterSheet;
  age: number;
  x: number;
  y: number;
  scale: number;
}) {
  // The app pivot aligns sprite feet across the 24px Claude and 32px sheets.
  const elapsed = age * (1000 / 30);
  const spawn = sheet.frames[sheet.mirrorEast ? "spawn_front" : "spawn_sw"];
  const spawnDuration = spawn?.reduce((total, frame) => total + frame.duration, 0) ?? 0;
  const spawning = elapsed < spawnDuration;
  const { frame } = sampleAnimation(sheet, spawning ? "spawn" : "idle", "sw",
    spawning ? elapsed : elapsed - spawnDuration);
  return <Img src={frame.url} style={{
    position: "absolute", left: x - sheet.pivot.x * scale, top: y - sheet.pivot.y * scale,
    width: frame.w * scale, height: frame.h * scale, imageRendering: "pixelated",
  }} />;
}
