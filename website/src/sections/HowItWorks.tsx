const STEPS = [
  { title: "Install it", text: "Download Agentopia and install it on your Windows computer. No account needed." },
  { title: "Use your AI agents", text: "Keep working with Claude Code, Codex or another supported app. Agentopia finds them by itself." },
  { title: "Watch your office", text: "Each agent walks in, goes to its room and shows what it is doing." },
];

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div>
          <h2 id="how-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Up and running in three steps</h2>
          <p className="mt-4 max-w-[44ch] text-muted-foreground">Keep using your AI apps the way you do now. Agentopia watches from the side.</p>
        </div>
        <div className="relative">
          {/* The line that joins the steps. */}
          <span aria-hidden className="absolute top-4 bottom-4 left-4 w-px -translate-x-1/2 bg-border" />
          <ol className="relative grid gap-10">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-5">
              <span aria-hidden className="grid size-8 place-items-center rounded-full border bg-background text-sm font-medium tabular-nums">
                {i + 1}
              </span>
              <div className="pt-1">
                <h3 className="font-medium">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.text}</p>
              </div>
            </li>
          ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
