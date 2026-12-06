// A clearly marked stand-in for a screen recording that has not arrived yet.
// `npm run check:final` refuses a final export until every recording exists.
import {PixelText} from "../../effects/PixelText";

export function PlaceholderCard({
  shot,
  note,
  frame,
  compact = false,
}: {
  shot: string;
  note?: string;
  frame: number;
  compact?: boolean;
}) {
  const blink = Math.floor(frame / 55) % 2 === 0;
  return (
    <div
      data-placeholder={shot}
      style={{
        position: "absolute",
        inset: 0,
        background: "#0b1020",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 8,
          border: `${compact ? 1 : 2}px solid ${blink ? "#d97757" : "#7a3f2d"}`,
        }}
      />
      <PixelText text={`PLACEHOLDER: ${shot}`} scale={compact ? 2 : 3} color="#ffd9b0" />
      {note ? <PixelText text={note} scale={1} color="#8b93a7" /> : null}
    </div>
  );
}
