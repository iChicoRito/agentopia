import { useEffect, useRef, useState } from "react";
import { backgroundCSS } from "./logoCore";

const FADE_MS = 450;

/** The theme's gradient behind the Settings preview, crossfading between two layers like the original demo. */
export function ThemeBackdrop({ theme }: { theme: string }) {
  const [base, setBase] = useState(theme);
  const [over, setOver] = useState<string | null>(null);
  const overRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (theme === base) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBase(theme);
      setOver(null);
      return;
    }
    setOver(theme);
  }, [theme, base]);

  useEffect(() => {
    const el = overRef.current;
    if (!over || !el) return;
    const anim = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: "ease", fill: "forwards" });
    anim.onfinish = () => {
      setBase(over);
      setOver(null);
    };
    return () => anim.cancel();
  }, [over]);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute inset-0" style={{ background: backgroundCSS(base) }} />
      {over && <div ref={overRef} className="absolute inset-0 opacity-0" style={{ background: backgroundCSS(over) }} />}
    </div>
  );
}
