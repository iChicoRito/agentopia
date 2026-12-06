// Regenerate-only: rasterizes the LobeHub model and harness logos in Remotion's Chromium,
// then writes 24x24 art + 1 px outline grids, data.ts and 26/104/208 px PNGs.
// Inputs: node_modules/@lobehub/icons-static-svg/icons/{claude-color,codex-color,gemini-color,deepseek-color}.svg.
// Run from trailer/ after the trailer scaffold: node scripts/rasterize-logos.mjs
// No new dependency: @remotion/renderer is pinned with Remotion.
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {deflateSync, crc32} from "node:zlib";
import {openBrowser} from "@remotion/renderer";

const ROOT = new URL("../../", import.meta.url);
const ICONS = new URL("node_modules/@lobehub/icons-static-svg/icons/", ROOT);
const OUT_DATA = new URL("../src/logos/data.ts", import.meta.url);
const OUT_PNG = new URL("../public/logos/", import.meta.url);

const ART = 24;
const EXPORT = ART + 2; // 1 px outline on every side
const SS = 8; // 192x192 supersample
const OUTLINE = "#11162A";
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

const BRANDS = [
  {brand: "claude", file: "claude-color.svg", mode: "svg", palette: ["#D97757"]},
  {brand: "codex", file: "codex-color.svg", mode: "svg", palette: ["#FFFFFF", "#3941FF", "#7A9DFF", "#B1A7FF"]},
  {brand: "gemini", file: "gemini-color.svg", mode: "svg", palette: ["#3186FF", "#F94543", "#FABC12", "#08B962"]},
  {brand: "deepseek", file: "deepseek-color.svg", mode: "svg", palette: ["#4D6BFE"]},
  // Harness and app logos for the pixel-art concept GUIs (prompt-24). Single-colour icons are dark, for light tiles.
  {brand: "claudecode", file: "claudecode-color.svg", mode: "svg", palette: ["#D97757"]},
  {brand: "geminicli", file: "geminicli-color.svg", mode: "svg", palette: ["#207CFE", "#B381DD", "#EE4D5D", "#1E1E2E"]},
  {brand: "opencode", file: "opencode.svg", mode: "svg", palette: ["#211E1E"]},
  {brand: "openai", file: "openai.svg", mode: "svg", palette: ["#211E1E"]},
  {brand: "antigravity", file: "antigravity-color.svg", mode: "svg", palette: ["#3186FF", "#00B95C", "#FC413D", "#FBBC04", "#FFEE48"]},
  {brand: "commandcode", file: "commandcode.svg", mode: "svg", palette: ["#211E1E"]},
  {brand: "hermesagent", file: "hermesagent.svg", mode: "svg", palette: ["#211E1E"]},
];

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** RGBA 8-bit PNG, no interlace, filter 0 on every row. */
function encodePng(width, height, rgba) {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const parts = [signature, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, {level: 9})), chunk("IEND", new Uint8Array())];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function gridToRgba(rows, palette) {
  const size = rows.length;
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ch = rows[y][x];
      if (ch === ".") continue;
      const [r, g, b] = hexToRgb(palette[ALPHABET.indexOf(ch)]);
      const o = (y * size + x) * 4;
      rgba[o] = r;
      rgba[o + 1] = g;
      rgba[o + 2] = b;
      rgba[o + 3] = 255;
    }
  }
  return rgba;
}

function scaleRgba(rgba, size, k) {
  const out = new Uint8Array(size * k * size * k * 4);
  for (let y = 0; y < size * k; y++) {
    for (let x = 0; x < size * k; x++) {
      const src = (Math.floor(y / k) * size + Math.floor(x / k)) * 4;
      const dst = (y * size * k + x) * 4;
      out[dst] = rgba[src];
      out[dst + 1] = rgba[src + 1];
      out[dst + 2] = rgba[src + 2];
      out[dst + 3] = rgba[src + 3];
    }
  }
  return out;
}

function outline(artRows, paletteWithOutline) {
  const rows = Array.from({length: EXPORT}, () => Array(EXPORT).fill("."));
  for (let y = 0; y < ART; y++) for (let x = 0; x < ART; x++) rows[y + 1][x + 1] = artRows[y][x];
  const art = rows.map((row) => row.slice());
  const outlineIndex = paletteWithOutline.length - 1;
  const outlineChar = ALPHABET[outlineIndex];
  for (let y = 0; y < EXPORT; y++) {
    for (let x = 0; x < EXPORT; x++) {
      if (art[y][x] !== ".") continue;
      const neighbours = [
        art[y - 1]?.[x],
        art[y + 1]?.[x],
        art[y]?.[x - 1],
        art[y]?.[x + 1],
      ];
      if (neighbours.some((value) => value && value !== ".")) rows[y][x] = outlineChar;
    }
  }
  return rows.map((row) => row.join(""));
}

async function rasterize(page, brand) {
  const svg = readFileSync(new URL(brand.file, ICONS), "utf8");
  return page.evaluate(
    async ({svg, art, ss, palette, mode}) => {
      const blob = new Blob([svg], {type: "image/svg+xml"});
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = art * ss;
      canvas.height = art * ss;
      const ctx = canvas.getContext("2d", {willReadFrequently: true});
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const {data} = ctx.getImageData(0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);

      const parse = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
      const stops = palette.map(parse);
      const nearest = (r, g, b) => {
        let best = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < stops.length; i++) {
          const [pr, pg, pb] = stops[i];
          const distance = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
          }
        }
        return best;
      };
      const rows = [];
      for (let cy = 0; cy < art; cy++) {
        let row = "";
        for (let cx = 0; cx < art; cx++) {
          const votes = new Array(stops.length).fill(0);
          let opaque = 0;
          for (let sy = 0; sy < ss; sy++) {
            for (let sx = 0; sx < ss; sx++) {
              const px = cx * ss + sx;
              const py = cy * ss + sy;
              const o = (py * canvas.width + px) * 4;
              if (data[o + 3] < 32) continue;
              opaque++;
              let r = data[o];
              let g = data[o + 1];
              let b = data[o + 2];
              if (mode === "yGradient") {
                const t = stops.length === 1 ? 0 : py / (canvas.height - 1);
                const scaled = t * (stops.length - 1);
                const index = Math.min(stops.length - 2, Math.floor(scaled));
                const k = scaled - index;
                const a = stops[index];
                const z = stops[index + 1] ?? a;
                r = a[0] + (z[0] - a[0]) * k;
                g = a[1] + (z[1] - a[1]) * k;
                b = a[2] + (z[2] - a[2]) * k;
              }
              votes[nearest(r, g, b)]++;
            }
          }
          const coverage = opaque / (ss * ss);
          if (coverage < 0.22) {
            row += ".";
          } else {
            let best = 0;
            for (let i = 1; i < votes.length; i++) if (votes[i] > votes[best]) best = i;
            row += "0123456789abcdefghijklmnopqrstuvwxyz"[best];
          }
        }
        rows.push(row);
      }
      return rows;
    },
    {svg, art: ART, ss: SS, palette: brand.palette, mode: brand.mode},
  );
}

const browser = await openBrowser("chrome", {logLevel: "error"});
const page = await browser.newPage({
  context: () => null,
  logLevel: "error",
  indent: false,
  pageIndex: 0,
  onBrowserLog: null,
  onLog: () => {},
});

mkdirSync(OUT_PNG, {recursive: true});
const generated = {};
for (const brand of BRANDS) {
  const artRows = await rasterize(page, brand);
  const palette = [...brand.palette, OUTLINE];
  const rows = outline(artRows, palette);
  const rgba = gridToRgba(rows, palette);
  for (const k of [1, 4, 8]) {
    writeFileSync(new URL(`${brand.brand}-${EXPORT * k}.png`, OUT_PNG), encodePng(EXPORT * k, EXPORT * k, scaleRgba(rgba, EXPORT, k)));
  }
  generated[brand.brand] = {palette, rows};
  console.log(`${brand.brand}: ${rows.length}x${rows[0].length}, ${rows.filter((row) => row !== ".").length} rows`);
}
await browser.close({silent: true});

const source = `// Generated by scripts/rasterize-logos.mjs. Do not hand-edit; fix the rasterizer or patch a cell.\n// 24x24 art + 1 px outline (26x26). Source: @lobehub/icons-static-svg 1.106.0 (MIT).\n\nexport const LOGO_ART_SIZE = ${ART};\nexport const LOGO_EXPORT_SIZE = ${EXPORT};\nexport const LOGO_OUTLINE = ${JSON.stringify(OUTLINE)};\n\nexport interface LogoGrid {\n  readonly palette: readonly string[];\n  readonly rows: readonly string[];\n}\n\nexport const LOGO_GRIDS: Record<string, LogoGrid> = ${JSON.stringify(generated, null, 2)};\n`;
writeFileSync(OUT_DATA, source);
console.log("wrote", fileURLToPath(OUT_DATA));
