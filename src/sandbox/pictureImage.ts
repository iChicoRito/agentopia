import tilesUrl from "../assets/office/tiles.png";
import { drawList } from "./picture";

/** The atlas, decoded once for every picture. */
let atlas: Promise<HTMLImageElement> | null = null;
export const loadAtlas = () =>
  (atlas ??= (async () => {
    const img = new Image();
    img.src = tilesUrl;
    await img.decode();
    return img;
  })());

export type Picture = ReturnType<typeof drawList>;

/** Each picture drawn once at art scale, keyed by its draw list; a caller that re-renders reuses it. */
const pictures = new WeakMap<Picture, Promise<HTMLCanvasElement>>();
export function pictureOf(pic: Picture): Promise<HTMLCanvasElement> {
  let p = pictures.get(pic);
  if (!p) {
    p = loadAtlas().then((img) => {
      const art = document.createElement("canvas");
      art.width = pic.bounds.w;
      art.height = pic.bounds.h;
      const ctx = art.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      for (const d of pic.draws) ctx.drawImage(img, d.sx, d.sy, d.w, d.h, d.x, d.y, d.w, d.h);
      return art;
    });
    pictures.set(pic, p);
  }
  return p;
}
