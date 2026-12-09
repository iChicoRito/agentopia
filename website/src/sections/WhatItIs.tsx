import { Bell, HardDrive, MessageSquareText } from "lucide-react";
import { AgentShowcase } from "./AgentShowcase";

const FACTS = [
  { icon: MessageSquareText, title: "Plain words", text: "See what each agent is doing, like “Writing code” or “Needs your approval”." },
  { icon: Bell, title: "A nudge when it matters", text: "Get a notice when an agent needs your approval, hits an error or finishes." },
  { icon: HardDrive, title: "Stays on your computer", text: "No account. Your agents' activity stays on this computer." },
];

export function WhatItIs() {
  return (
    <section id="what" aria-labelledby="what-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-end lg:gap-16">
          <h2 id="what-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Your AI agents, as little office workers</h2>
          <p className="max-w-[60ch] text-muted-foreground">
            AI agents are AI helpers that do tasks on your computer, like Claude Code or Codex. Agentopia finds the ones you use and gives
            each one a little worker in your office. When an agent writes, reads or waits for you, you see it.
          </p>
        </div>

        <div className="mt-12">
          <AgentShowcase />
          <p className="mt-4 max-w-[70ch] text-sm text-muted-foreground">
            Claude, Codex, Gemini and DeepSeek each have their own worker, and other AIs get a robot. When an agent hands part of a job to
            a helper, a small robot walks in too. There are 12 helper robots, one for each kind of task.
          </p>
        </div>

        <dl className="mt-16 grid gap-10 border-t pt-10 md:grid-cols-3 md:gap-8">
          {FACTS.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <dt className="flex items-center gap-2.5 font-medium">
                <Icon aria-hidden className="size-4 text-muted-foreground" />
                {title}
              </dt>
              <dd className="mt-2 text-sm text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
