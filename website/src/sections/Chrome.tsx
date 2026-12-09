// The page's top bar and footer.
import { cn } from "cn";
import { buttonVariants } from "../../../src/components/ui/button";
import title from "../assets/title.png";
import { mainDownload, type Release, type Visitor } from "../release";

const LINKS = [
  { href: "#trailer", label: "Trailer" },
  { href: "#what", label: "What it is" },
  { href: "#how", label: "How it works" },
  { href: "#builder", label: "Builder" },
  { href: "#faq", label: "FAQ" },
];

function Mark() {
  return (
    <a href="#top" className="shrink-0">
      <img src={title} alt="Agentopia" width={824} height={204} className="h-9 w-auto" />
    </a>
  );
}

export function Nav({ release, visitor }: { release: Release; visitor: Visitor }) {
  const main = mainDownload(release, visitor);
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-sm">
      <nav aria-label="Main" className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-6">
        <Mark />
        <ul className="ml-4 hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <a href={main.href} className={cn(buttonVariants(), "ml-auto")}>
          {main.label}
        </a>
      </nav>
    </header>
  );
}

export function Footer({ release, visitor }: { release: Release; visitor: Visitor }) {
  const main = mainDownload(release, visitor);
  const links = [
    { href: main.href, label: "Download" },
    { href: "#builder", label: "Try the builder" },
  ];
  return (
    <footer className="border-t bg-background py-12">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <Mark />
          <p className="mt-3 text-muted-foreground">Agentopia, your AI agent office.</p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 md:justify-end">
          {links.map((l) => (
            <li key={l.label}>
              <a href={l.href} className="text-sm text-muted-foreground hover:text-foreground">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground md:col-span-2">
          The builder demo runs only in your browser. Nothing you build is saved or sent. © 2026 Agentopia.
        </p>
      </div>
    </footer>
  );
}
