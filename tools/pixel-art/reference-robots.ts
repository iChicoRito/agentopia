import { sheet, type Tag } from "./aseprite.ts";
import { CFRAME } from "./characters.ts";
import { Grid } from "./grid.ts";
import { ANIMS, paper, type Pose } from "./mascot.ts";
import { PALETTE, TRANSPARENT } from "./palette.ts";
import { REFERENCE_ROBOT_ART } from "./reference-robot-art.ts";

const FACINGS = ["s", "se", "e", "ne", "n", "nw", "w", "sw"] as const;
type Facing = typeof FACINGS[number];
export const LEG_ROWS = 2;
type View = { grid: Grid; feet: [number, number] };
export type RobotName = keyof typeof REFERENCE_ROBOT_ART;

function poseRobot({ grid: base, feet }: View, facing: Facing, pose: Pose): Grid {
  const g = new Grid(CFRAME.w, CFRAME.h);
  // The robots have no arms. The mascot's gestures become shifts and hops.
  const left = pose.armL ?? 0;
  const right = pose.armR ?? 0;
  const dx = pose.dx ?? Math.sign(right - left);
  const hop = pose.eyes === "closed" ? left === 0 && right === 0 : left > 0 && right > 0;
  const dy = pose.dy ?? (hop ? -1 : 0);
  const reveal = pose.reveal === undefined ? 0 : CFRAME.ay - pose.reveal;
  base.px.forEach((color, at) => {
    if (color === TRANSPARENT) return;
    const x = at % base.width;
    const y = Math.floor(at / base.width);
    const side = x <= CFRAME.ax ? 0 : 1;
    const lift = pose.lift?.[side] ?? 0;
    if (y >= reveal && y <= feet[side] - lift) g.set(x + dx, y + dy, color);
  });
  if (pose.prop === "paper" && facing.startsWith("s")) {
    paper(g, (facing === "se" ? 13 : 4) + dx, CFRAME.ay - 9 + dy);
  }
  return g;
}

function viewsOf(name: RobotName): View[] {
  const art = REFERENCE_ROBOT_ART[name];
  if (art.views.length !== FACINGS.length) throw new Error(`Expected eight views for ${name}`);
  const colors = art.colors.map((color) => PALETTE.indexOf(color));
  return art.views.map((rows): View => {
    const grid = new Grid(CFRAME.w, CFRAME.h);
    const feet: [number, number] = [-1, -1];
    rows.forEach((row, y) => Array.from(row).forEach((pixel, x) => {
      if (pixel === ".") return;
      const color = colors[parseInt(pixel, 16)];
      const rowY = CFRAME.ay - rows.length + y;
      grid.set(x, rowY, color);
      feet[x <= CFRAME.ax ? 0 : 1] = rowY;
    }));
    return { grid, feet };
  });
}

/** One static frame in one of the four app facings, for previews that draw a single pose (tools/pixel-art/stage.ts). */
export function referenceRobotFrame(name: RobotName, facing: "sw" | "se" | "ne" | "nw", pose: Pose = {}): Grid {
  const views = viewsOf(name);
  return poseRobot(views[FACINGS.indexOf(facing)], facing, pose);
}

/** Export the reference designs with the same metadata and animation timings as the other mascots. */
export function referenceRobotSheets() {
  return Object.entries(REFERENCE_ROBOT_ART).map(([name, art]) => {
    const views = viewsOf(name as RobotName);
    const frames: { name: string; grid: Grid; ms: number }[] = [];
    const tags: Tag[] = [];
    for (const anim of ANIMS) {
      FACINGS.forEach((facing, view) => {
        const tag = `${anim.name}_${facing}`;
        const from = frames.length;
        anim.poses.forEach((pose, frame) => frames.push({
          name: `${tag}_${frame}`,
          grid: poseRobot(views[view], facing, pose),
          ms: anim.ms,
        }));
        tags.push({ name: tag, from, to: frames.length - 1, direction: "forward" });
      });
    }
    const { png, json } = sheet(`${name}.png`, frames, tags, 100, 16);
    return {
      name,
      png,
      json: {
        ...json,
        meta: {
          ...json.meta,
          pivot: { x: CFRAME.ax, y: CFRAME.ay },
          legRows: LEG_ROWS,
          hover: 0,
          top: Math.max(...art.views.map((rows) => rows.length)),
          baseRamp: null,
        },
      },
    };
  });
}
