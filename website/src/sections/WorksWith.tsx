// Brand logos from Lobe Icons (lobehub.com/icons, MIT), as the one-colour SVGs of @lobehub/icons-static-svg.
import antigravity from "@lobehub/icons-static-svg/icons/antigravity.svg";
import claudecode from "@lobehub/icons-static-svg/icons/claudecode.svg";
import codex from "@lobehub/icons-static-svg/icons/codex.svg";
import commandcode from "@lobehub/icons-static-svg/icons/commandcode.svg";
import deepseek from "@lobehub/icons-static-svg/icons/deepseek.svg";
import gemini from "@lobehub/icons-static-svg/icons/geminicli.svg";
import hermes from "@lobehub/icons-static-svg/icons/hermesagent.svg";
import opencode from "@lobehub/icons-static-svg/icons/opencode.svg";
import pi from "@lobehub/icons-static-svg/icons/pi.svg";

/** The apps Agentopia watches (src-tauri/src/adapters/), with short names for people who have never coded. */
const APPS = [
  { name: "Claude Code", src: claudecode },
  { name: "Codex", src: codex },
  { name: "OpenCode", src: opencode },
  { name: "Gemini", src: gemini },
  { name: "Antigravity", src: antigravity },
  { name: "DeepSeek", src: deepseek },
  { name: "Command Code", src: commandcode },
  { name: "Hermes Agent", src: hermes },
  { name: "Pi", src: pi },
];

export function WorksWith() {
  return (
    <section id="works-with" aria-labelledby="works-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div>
          <h2 id="works-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Works with the AI apps you already use</h2>
          <p className="mt-4 max-w-[44ch] text-muted-foreground">Agentopia finds them by itself. It also works with OMP.</p>
          <p className="mt-6 max-w-[44ch] text-xs text-muted-foreground">
            Product names and logos belong to their owners. Agentopia is not made by or linked to them.
          </p>
        </div>
        {/* A logo wall: hairlines come from the 1 px gaps over the border colour. */}
        <ul className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
          {APPS.map((a) => (
            <li key={a.name} className="flex flex-col items-start gap-4 bg-background p-4 transition-colors hover:bg-card sm:p-5">
              {/* The SVGs draw in black (currentColor); invert turns them white on the dark page. */}
              <img src={a.src} width={28} height={28} alt="" loading="lazy" className="size-7 dark:invert" />
              <span className="text-sm font-medium">{a.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
