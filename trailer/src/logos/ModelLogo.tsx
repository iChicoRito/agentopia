import type { CSSProperties } from "react";
import { Img, staticFile } from "remotion";

export type ModelBrand = "claude" | "codex" | "gemini" | "deepseek" | "more";

export const MODEL_BRANDS: readonly ModelBrand[] = ["claude", "codex", "gemini", "deepseek", "more"];

const NAMES: Record<ModelBrand, string> = {
  claude: "Claude",
  codex: "Codex",
  gemini: "Gemini",
  deepseek: "DeepSeek",
  more: "More",
};

export interface ModelLogoProps {
  brand: ModelBrand;
  /** Integer scale of the 26x26 export; default 4 (104 px). */
  scale?: number;
  style?: CSSProperties;
}

/** The "+ more" tile is a palette plus glyph, not a brand mark. */
function MoreTile({ scale }: { scale: number }) {
  const size = 26 * scale;
  return (
    <div
      aria-label="+ more"
      style={{
        position: "relative",
        width: size,
        height: size,
        background: "#1f2742",
        border: `${Math.max(1, scale)}px solid #11162a`,
        boxSizing: "border-box",
      }}
    >
      <div style={{ position: "absolute", left: 11 * scale, top: 5 * scale, width: 4 * scale, height: 16 * scale, background: "#ffd34d" }} />
      <div style={{ position: "absolute", left: 5 * scale, top: 11 * scale, width: 16 * scale, height: 4 * scale, background: "#ffd34d" }} />
    </div>
  );
}

export function ModelLogo({ brand, scale = 4, style }: ModelLogoProps) {
  const size = 26 * scale;
  if (brand === "more") {
    return (
      <div style={{ width: size, height: size, imageRendering: "pixelated", ...style }}>
        <MoreTile scale={scale} />
      </div>
    );
  }
  return (
    <div aria-label={NAMES[brand]} role="img" style={{ width: size, height: size, ...style }}>
      <Img
        src={staticFile(`logos/${brand}-26.png`)}
        style={{
          display: "block",
          width: size,
          height: size,
          imageRendering: "pixelated",
        }}
      />
    </div>
  );
}

export function modelName(brand: ModelBrand): string {
  return NAMES[brand];
}
