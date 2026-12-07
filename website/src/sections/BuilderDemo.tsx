import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "../../../src/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "../../../src/components/ui/card";
import { mainDownload, type Release, type Visitor } from "../release";

/** Phones and touch-only tablets: the builder needs a mouse (right-click, wheel zoom) and a wide screen. */
const SMALL = "(max-width: 767px), (hover: none) and (pointer: coarse)";
/** The message the demo page listens for (website/src/builder/main.tsx). */
export const RESET_MESSAGE = "agentopia:reset";

/**
 * The app's real Office Builder, running in website/builder.html inside an iframe. The iframe gets its address only
 * when the section comes near the screen, so the builder's art (about 5 MB) loads only for visitors who scroll here.
 */
export function BuilderDemo({ release, visitor }: { release: Release; visitor: Visitor }) {
  const section = useRef<HTMLElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [small, setSmall] = useState(() => matchMedia(SMALL).matches);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mq = matchMedia(SMALL);
    const onChange = () => setSmall(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!el || near || small) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near, small]);

  const reset = () => frame.current?.contentWindow?.postMessage(RESET_MESSAGE, location.origin);
  const main = mainDownload(release, visitor);

  return (
    <section ref={section} id="builder" aria-labelledby="builder-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <h2 id="builder-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Try the Office Builder</h2>
        <p className="mt-4 max-w-[60ch] text-muted-foreground">
          This is the real builder from the app. Lay floors, paint walls and place desks, plants and arcade machines.
        </p>

        <Card className="mt-10 gap-0 py-0">
          <CardHeader className="border-b py-3">
            <CardTitle>Office Builder</CardTitle>
            <CardDescription>Demo, nothing is saved</CardDescription>
            {!small && (
              <CardAction>
                <Button type="button" variant="outline" disabled={!ready} onClick={reset}>
                  <RotateCcw aria-hidden />
                  Reset
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="px-0">
            {small ? (
              <>
                <img src="/builder-preview.webp" width={1280} height={720} loading="lazy" decoding="async" alt="The Office Builder: a wooden loft with plants, chairs and a cafe table, a tool bar, and a panel of furniture to place." className="block h-auto w-full" />
                <p className="border-t px-4 py-4 text-sm text-muted-foreground">The Office Builder needs a mouse and a bigger screen. Open this page on a computer to try it.</p>
              </>
            ) : (
              <div className="relative h-[min(46rem,78vh)] min-h-[32rem]">
                {!ready && <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Loading the builder…</p>}
                {near && (
                  <iframe
                    ref={frame}
                    src="/builder.html"
                    title="Office Builder demo"
                    onLoad={() => setReady(true)}
                    className={cn("absolute inset-0 size-full border-0", !ready && "opacity-0")}
                  />
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="mt-10 flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-lg font-medium">Download the app to save your office and bring your agents in.</p>
          <a href={main.href} className={cn(buttonVariants(), "h-10 shrink-0 px-4")}>
            {main.label}
          </a>
        </div>
      </div>
    </section>
  );
}
