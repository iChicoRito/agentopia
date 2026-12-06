import hqRaw from "../../assets/office/scenes/hq.tmj?raw";
import libraryRaw from "../../assets/office/scenes/library.tmj?raw";
import loungeRaw from "../../assets/office/scenes/lounge.tmj?raw";
import { fromTmj } from "../../sandbox/format";
import { drawList } from "../../sandbox/picture";
import { pictureOf } from "../../sandbox/pictureImage";
import { clearSceneCache, setScenePainter, type SceneKit, type ScenePainter } from "./kit/agentopia-logo.js";

/** One room drawn once, at art scale, as packed 0xAABBGGRR pixels; cornerX/Y is tile (0,0) inside it. */
export interface RoomPlate {
  pixels: Uint32Array;
  width: number;
  height: number;
  cornerX: number;
  cornerY: number;
}

/** Whole scene pixels per plate pixel, as ruled. */
export const plateScale = (height: number): number => (height >= 200 ? 2 : 1);

const PLATE_BRIGHTNESS = 0.8; // Logo contrast (user ruling): the room shows at 80% behind the letters.

/** RGB × brightness once, alpha untouched; called when a painter is made, never per paint. */
function dim(pixels: Uint32Array): Uint32Array {
  const out = new Uint32Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) {
    const v = pixels[i];
    const r = Math.round((v & 255) * PLATE_BRIGHTNESS);
    const g = Math.round(((v >>> 8) & 255) * PLATE_BRIGHTNESS);
    const b = Math.round(((v >>> 16) & 255) * PLATE_BRIGHTNESS);
    out[i] = (((v >>> 24) << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  return out;
}

/** The synchronous scene painter for one plate. */
export function makeRoomPainter(plate: RoomPlate, dark: string): ScenePainter {
  const pixels = dim(plate.pixels);
  return (K: SceneKit) => {
    K.vg(["#121214", "#16161a", "#1a1a20"], 0, K.H);
    const s = plateScale(K.H);
    const bx = Math.round(K.W / 2);
    const by = Math.round(K.H * 0.5);
    const { width, height, cornerX, cornerY } = plate;
    for (let py = 0; py < height; py++) {
      const y0 = by + (py - cornerY) * s;
      if (y0 + s <= 0 || y0 >= K.H) continue;
      for (let px = 0; px < width; px++) {
        const p = pixels[py * width + px];
        if ((p >>> 24) < 128) continue;
        // The cutoff is a copy rule: sprite edges arrive fully opaque in the scene.
        const opaque = (p | 0xff000000) >>> 0;
        const x0 = bx + (px - cornerX) * s;
        if (x0 + s <= 0 || x0 >= K.W) continue;
        for (let j = 0; j < s; j++) {
          const y = y0 + j;
          if (y < 0 || y >= K.H) continue;
          for (let i = 0; i < s; i++) {
            const x = x0 + i;
            if (x >= 0 && x < K.W) K.buf[y * K.W + x] = opaque;
          }
        }
      }
    }
    K.calm(0.55, 0.47, 0.38, dark);
  };
}

const ROOMS: readonly { theme: string; raw: string; dark: string }[] = [
  { theme: "hq", raw: hqRaw, dark: "#0c0e22" },
  { theme: "library", raw: libraryRaw, dark: "#0c120c" },
  { theme: "lounge", raw: loungeRaw, dark: "#0a1615" },
];

let loading: Promise<void> | null = null;
let resolveWhen: () => void = () => {};
/** Resolves after the plates are installed and both scene caches are cleared (at once without a DOM). */
export const whenRoomPlates = new Promise<void>((resolve) => (resolveWhen = resolve));
if (typeof document === "undefined") resolveWhen();

/** Draws each room once, installs the three painters and clears their cached scenes. Idempotent. */
export function loadRoomPlates(): Promise<void> {
  return (loading ??= install());
}

async function install(): Promise<void> {
  if (typeof document === "undefined") return resolveWhen();
  const installed: string[] = [];
  try {
    for (const room of ROOMS) {
      try {
        const parsed = fromTmj(room.raw);
        if ("errors" in parsed) throw new Error(parsed.errors.join("; "));
        const pic = drawList(parsed.doc);
        const art = await pictureOf(pic);
        const data = art.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, art.width, art.height);
        const plate: RoomPlate = {
          pixels: new Uint32Array(data.data.buffer, data.data.byteOffset, data.data.byteLength / 4),
          width: art.width,
          height: art.height,
          cornerX: -pic.bounds.x,
          cornerY: -pic.bounds.y,
        };
        setScenePainter(room.theme, makeRoomPainter(plate, room.dark));
        installed.push(room.theme);
      } catch (e) {
        console.error(`room plate ${room.theme} failed`, e);
      }
    }
    if (installed.length) clearSceneCache(installed);
  } finally {
    resolveWhen();
  }
}
