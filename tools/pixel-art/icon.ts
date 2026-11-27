// The app and tray use the same front-facing robot as the office.
import { ROBOT } from "./character-robot.ts";
import { characterGrid } from "./characters.ts";
import { Grid } from "./grid.ts";
import { B, TRANSPARENT } from "./palette.ts";
import { encodePng } from "./png.ts";

/** Sizes inside icon.ico (Windows picks one per DPI; 16 is the tray at 100 %). */
export const ICO_SIZES = [16, 24, 32, 48, 64, 256] as const;
/** Center the robot on a transparent square. Use whole pixels for upscaling. */
export function appIcon(size: number): Grid {
  const { light, base, shadow } = B.belly;
  const sprite = characterGrid({
    ...ROBOT,
    colors: { ...ROBOT.colors, T: light, L: light, B: base, S: shadow },
  }, "sw");
  let left = sprite.width, top = sprite.height, right = 0, bottom = 0;
  for (let y = 0; y < sprite.height; y++) {
    for (let x = 0; x < sprite.width; x++) {
      if (sprite.get(x, y) === TRANSPARENT) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  const width = right - left + 1;
  const height = bottom - top + 1;
  const fit = size / Math.max(width, height);
  const scale = Math.floor(fit) || fit;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const ox = Math.floor((size - w) / 2);
  const oy = Math.floor((size - h) / 2);
  const g = new Grid(size, size);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = left + Math.floor((x + 0.5) * width / w);
      const sy = top + Math.floor((y + 0.5) * height / h);
      g.set(ox + x, oy + y, sprite.get(sx, sy));
    }
  }
  return g;
}

/** An .ico file whose entries are PNG images (supported since Windows Vista). */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const head = 6 + images.length * 16;
  const out = new Uint8Array(head + images.reduce((n, i) => n + i.png.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true); // type: icon
  v.setUint16(4, images.length, true);
  let offset = head;
  images.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    out[e] = out[e + 1] = size >= 256 ? 0 : size; // 0 means 256
    v.setUint16(e + 4, 1, true); // color planes
    v.setUint16(e + 6, 32, true); // bits per pixel
    v.setUint32(e + 8, png.length, true);
    v.setUint32(e + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return out;
}

export function appIco(): Uint8Array {
  return encodeIco(
    ICO_SIZES.map((size) => {
      const g = appIcon(size);
      return { size, png: encodePng(g.width, g.height, g.toRgba()) };
    }),
  );
}
