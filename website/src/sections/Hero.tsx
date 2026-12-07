import { cn } from "cn";
import { buttonVariants } from "../../../src/components/ui/button";
import screenshot from "../assets/app-garage-startup.webp";
import { mainDownload, type Release, type Visitor } from "../release";

export function Hero({ release, visitor }: { release: Release; visitor: Visitor }) {
  const main = mainDownload(release, visitor);
  const facts = ["Free", "Windows 11", release.state === "ready" && release.version ? `Version ${release.version}` : release.state === "none" ? "First version coming soon" : null].filter(Boolean);

  return (
    <section className="px-6 pt-16 pb-20 sm:pt-24 sm:pb-28">
      <div className="mx-auto flex max-w-6xl flex-col items-center text-center">
        <p className="text-sm font-medium text-muted-foreground">Agentopia · Your AI agent office</p>
        <h1 className="mt-4 max-w-[22ch] text-4xl leading-tight font-semibold tracking-tight sm:text-5xl lg:text-6xl">
          Watch your AI agents work in an office you design.
        </h1>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <a href={main.href} className={cn(buttonVariants(), "h-11 px-5 text-base")}>
            {main.label}
          </a>
          <a href="#builder" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5 text-base")}>
            Try the Office Builder
          </a>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">{facts.join(" · ")}</p>
        <img
          src={screenshot}
          width={1600}
          height={900}
          decoding="async"
          alt="The Agentopia window: a list of seven agents and what each is doing, next to an office where their workers sit at desks and on a sofa."
          className="mt-14 h-auto w-full rounded-xl ring-1 ring-foreground/10"
        />
      </div>
    </section>
  );
}
