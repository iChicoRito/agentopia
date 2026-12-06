import { AbsoluteFill } from "remotion";
import { PixelText } from "../effects/PixelText";
import { MODEL_BRANDS, ModelLogo, modelName } from "./ModelLogo";

const BRAND_COLOURS: Record<string, string> = {
  claude: "#D97757",
  codex: "#3941FF",
  gemini: "#3186FF",
  deepseek: "#4D6BFE",
  more: "#FFD34D",
};

const X = [20, 140, 260, 380, 500];

/** Review sheet: the lineup at 4x and 1x, plus the "+ more" tile. */
export default function LogoSheet() {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0c0816", color: "#fff" }}>
      <div style={{ position: "absolute", left: 20, top: 12 }}>
        <PixelText text="PIXEL MODEL LOGOS" scale={2} color="#ffd34d" />
      </div>
      <div style={{ position: "absolute", left: 20, top: 32 }}>
        <PixelText text="24x24 art + 1 px dark outline; 8x PNGs are in public/logos" scale={1} color="#a8b0c8" />
      </div>

      <div style={{ position: "absolute", left: 20, top: 52 }}>
        <PixelText text="4x" scale={1} color="#a8b0c8" />
      </div>
      {MODEL_BRANDS.map((brand, index) => (
        <div key={`four-${brand}`} style={{ position: "absolute", left: X[index], top: 66 }}>
          <ModelLogo brand={brand} scale={4} />
          <div style={{ marginTop: 4 }}>
            <PixelText text={modelName(brand).toUpperCase()} scale={1} color="#ffffff" />
          </div>
          <div style={{ marginTop: 4, width: 64, height: 4, backgroundColor: BRAND_COLOURS[brand] }} />
        </div>
      ))}

      <div style={{ position: "absolute", left: 20, top: 208 }}>
        <PixelText text="1x" scale={1} color="#a8b0c8" />
      </div>
      {MODEL_BRANDS.map((brand, index) => (
        <div key={`one-${brand}`} style={{ position: "absolute", left: X[index], top: 222 }}>
          <ModelLogo brand={brand} scale={1} />
        </div>
      ))}

      <div style={{ position: "absolute", left: 20, top: 264 }}>
        <PixelText text="EXPORTS: CLAUDE / CODEX / GEMINI / DEEPSEEK / MORE AT 26, 104 AND 208 PX" scale={1} color="#6f7890" />
      </div>
    </AbsoluteFill>
  );
}
