import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "cn";
import { CloudOff, Hourglass, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../../../src/components/ui/alert";
import { Badge } from "../../../src/components/ui/badge";
import { buttonVariants } from "../../../src/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "../../../src/components/ui/empty";
import icons from "../assets/agent-icons.webp";
import { formatSize, LATEST_URL, PLATFORMS, type Release, type Visitor } from "../release";

/** The note for unsigned installers: what Windows SmartScreen shows the first time, and the way past it. */
function SmartScreenNote() {
  return (
    <Alert role="note">
      <ShieldAlert aria-hidden />
      <AlertTitle>Windows may warn you the first time</AlertTitle>
      <AlertDescription className="text-pretty">
        Agentopia is new and not signed yet, so Windows may show “Windows protected your PC”. Click <strong className="text-foreground">More info</strong>, then{" "}
        <strong className="text-foreground">Run anyway</strong>.
      </AlertDescription>
    </Alert>
  );
}

/** No file to show: a calm panel, with the installer link when there may be one. */
function Notice({ icon: Icon, title, text, href, action }: { icon: typeof Hourglass; title: string; text: string; href?: string; action?: string }) {
  return (
    <Empty className="rounded-xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden />
        </EmptyMedia>
        <p className="text-lg font-medium">{title}</p>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {href && (
        <EmptyContent>
          <a href={href} className={buttonVariants()}>
            {action}
          </a>
        </EmptyContent>
      )}
    </Empty>
  );
}

/** The Agentopia "A" in all 65 themes, one every half second, golden first. Loads when the section nears the screen. */
const ICON_COUNT = 65;
const ICON_SIZE = 138;
function IconLoop() {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "400px" });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  const style = {
    width: ICON_SIZE,
    height: ICON_SIZE,
    backgroundImage: near ? `url(${icons})` : undefined,
    backgroundSize: `${ICON_SIZE * ICON_COUNT}px ${ICON_SIZE}px`,
    "--x0": "0px",
    "--cell": `${ICON_SIZE}px`,
    "--frames": ICON_COUNT,
    "--ms": 500,
  } as CSSProperties;
  return <span ref={ref} aria-hidden className="sprite mx-auto mb-6 block rounded-3xl" style={style} />;
}

export function Download({ release, visitor }: { release: Release; visitor: Visitor }) {
  return (
    <section id="download" aria-labelledby="download-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <div className="text-center">
          <IconLoop />
          <h2 id="download-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Download Agentopia</h2>
          <p className="mt-3 text-muted-foreground" aria-live="polite">
            {release.state === "ready" ? `Version ${release.version} · Free` : release.state === "loading" ? "Checking for the newest version…" : "Free"}
          </p>
        </div>

        <div className="mx-auto mt-10 grid max-w-4xl gap-4">
          {release.state === "none" && (
            <Notice icon={Hourglass} title="The first version is on its way" text="Come back soon to download it." />
          )}

          {release.state === "offline" && (
            <Notice
              icon={CloudOff}
              title="The newest version could not be checked"
              text="You can still download it for Windows."
              href={LATEST_URL}
              action="Download for Windows"
            />
          )}

          {(release.state === "ready" || release.state === "loading") && (
            <ul className="grid gap-4 sm:grid-cols-3">
              {PLATFORMS.map((p) => {
                const file = release.state === "ready" ? release.downloads[p.id] : undefined;
                const mine = visitor === p.id;
                return (
                  <li key={p.id} className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5", mine && "ring-2 ring-foreground/30")}>
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {p.label}
                        {mine && <Badge variant="secondary">Your computer</Badge>}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {release.state === "loading" ? "Checking…" : file ? `${p.id === "windows" ? "Windows 11 · " : ""}${formatSize(file.size)}` : "Not available yet"}
                      </p>
                    </div>
                    {file && (
                      <a
                        href={file.url}
                        className={cn(buttonVariants({ variant: mine ? "default" : "outline" }), "mt-auto w-full")}
                        aria-label={`Download Agentopia ${release.state === "ready" ? release.version : ""} for ${p.label}`}
                      >
                        Download
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {(release.state === "offline" || (release.state === "ready" && release.downloads.windows)) && <SmartScreenNote />}
        </div>
      </div>
    </section>
  );
}
