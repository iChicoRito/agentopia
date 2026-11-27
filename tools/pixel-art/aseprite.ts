import { Grid } from "./grid.ts";
import { encodePng } from "./png.ts";

export type Tag = { name: string; from: number; to: number; direction: "forward" | "pingpong" };
type Rect = { x: number; y: number; w: number; h: number };
export type AsepriteJson = {
  frames: Record<string, { frame: Rect; duration: number; sourceSize: { w: number; h: number } }>;
  meta: { app: string; image: string; format: "RGBA8888"; size: { w: number; h: number }; scale: "1"; frameTags: Tag[] };
};

/**
 * Packs frames left to right into one strip (or, with `columns`, into rows of that many frames, so big sheets stay
 * within GPU texture limits), with Aseprite-style JSON (hash frames + frameTags).
 */
export function sheet(image: string, frames: { name: string; grid: Grid; ms?: number }[], tags: Tag[], frameMs = 100, columns?: number): { png: Uint8Array; json: AsepriteJson } {
  const fw = Math.max(...frames.map((f) => f.grid.width));
  const fh = Math.max(...frames.map((f) => f.grid.height));
  const cols = columns ?? frames.length;
  const w = columns ? cols * fw : frames.reduce((n, f) => n + f.grid.width, 0);
  const h = columns ? Math.ceil(frames.length / cols) * fh : fh;
  const strip = new Grid(w, h);
  const json: AsepriteJson = { frames: {}, meta: { app: "tools/pixel-art", image, format: "RGBA8888", size: { w, h }, scale: "1", frameTags: tags } };
  let x = 0;
  frames.forEach((f, i) => {
    if (json.frames[f.name]) throw new Error(`duplicate frame ${f.name}`);
    const fx = columns ? (i % cols) * fw : x;
    const fy = columns ? Math.floor(i / cols) * fh : 0;
    strip.blit(f.grid, fx, fy);
    json.frames[f.name] = { frame: { x: fx, y: fy, w: f.grid.width, h: f.grid.height }, duration: f.ms ?? frameMs, sourceSize: { w: f.grid.width, h: f.grid.height } };
    x += f.grid.width;
  });
  for (const t of tags) if (t.from < 0 || t.to >= frames.length || t.from > t.to) throw new Error(`bad tag ${t.name}`);
  return { png: encodePng(w, h, strip.toRgba()), json };
}
