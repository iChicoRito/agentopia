export function Trailer() {
  return (
    <section id="trailer" aria-labelledby="trailer-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <h2 id="trailer-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">See Agentopia in action</h2>
        <p className="mt-4 max-w-[60ch] text-muted-foreground">A minute and a half: the agents, the offices and the builder.</p>
        {/* Nothing downloads until Play is pressed (preload none); the poster is the only file the page loads. */}
        <video
          controls
          playsInline
          preload="none"
          poster="/trailer-poster.webp"
          width={1600}
          height={900}
          className="mt-10 aspect-video w-full rounded-xl border bg-card"
        >
          <source src="/trailer.mp4" type="video/mp4" />
          Your browser cannot play this video.
        </video>
      </div>
    </section>
  );
}
