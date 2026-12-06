// Frame selection for the split character sheets. Pure: the same frame comes out for the same input.
import type { Anim, CharacterFrame, CharacterSheet, Facing } from "./types.ts";

export type TaggedFrame = { frame: CharacterFrame; tag: string; flip: boolean };

/** Sheet tag for an animation seen from a direction, mirroring src/office/characters/sprites.ts. */
export function tagFor(
  sheet: CharacterSheet,
  anim: Anim,
  facing: Facing,
): { tag: string; flip: boolean } {
  const front = facing === "sw" || facing === "se";
  if (sheet.mirrorEast) {
    const a = anim === "exit" ? (front ? "walk_front" : "walk_back") : anim;
    return {
      tag: a.startsWith("walk_") ? a : `${a}_${front ? "front" : "back"}`,
      flip: facing === "se" || facing === "ne",
    };
  }
  return { tag: `${anim}_${facing}`, flip: false };
}

function framesFor(sheet: CharacterSheet, tag: string, facing: Facing): CharacterFrame[] {
  const exact = sheet.frames[tag];
  if (exact?.length) return exact;
  // A missing tag (for example an older sheet) falls back to idle in the same view.
  const idleTag = sheet.mirrorEast
    ? `idle_${facing === "sw" || facing === "se" ? "front" : "back"}`
    : `idle_${facing}`;
  return sheet.frames[idleTag] ?? sheet.frames[Object.keys(sheet.frames)[0]] ?? [];
}

/** Time-based frame for a looping animation (not `walk`, which is beat-locked by the caller). */
export function sampleAnimation(
  sheet: CharacterSheet,
  anim: Anim,
  facing: Facing,
  elapsedMs: number,
): TaggedFrame {
  const { tag, flip } = tagFor(sheet, anim, facing);
  const frames = framesFor(sheet, tag, facing);
  if (!frames.length) throw new Error(`character sheet has no frames for ${anim}/${facing}`);
  const once = anim === "spawn" || anim === "exit";
  let index = 0;
  let left = Math.max(0, elapsedMs);
  for (let i = 0; i < frames.length; i++) {
    index = i;
    if (left < frames[i].duration) break;
    left -= frames[i].duration;
    if (i === frames.length - 1 && !once) index = 0;
  }
  return { frame: frames[index], tag, flip };
}

/** One walk frame per half-beat step: the caller passes the completed half-beat count. */
export function sampleWalk(sheet: CharacterSheet, facing: Facing, stepIndex: number): TaggedFrame {
  const { tag, flip } = tagFor(sheet, "walk", facing);
  const frames = framesFor(sheet, tag, facing);
  if (!frames.length) throw new Error(`character sheet has no walk frames for ${facing}`);
  const index = ((stepIndex % frames.length) + frames.length) % frames.length;
  return { frame: frames[index], tag, flip };
}
