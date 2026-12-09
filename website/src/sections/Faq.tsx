import type { ReactNode } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../../../src/components/ui/accordion";

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: "Is it free?",
    a: (
      <p>
        Yes. Agentopia is free, and its code is open for anyone to read.
      </p>
    ),
  },
  {
    q: "Which computers does it run on?",
    a: <p>Windows 11. There is no Mac or Linux version yet.</p>,
  },
  {
    q: "Is it safe to install?",
    a: (
      <>
        <p>
          Agentopia only reads the activity records your AI apps already save on your computer. It changes their settings only if you ask
          it to, after showing you the exact change. It needs no account and works without an internet connection. The only time it
          goes online is to check GitHub for a newer version, and an update downloads only when you click it. Its code is open for anyone
          to check.
        </p>
        <p>
          The app is not signed yet, so Windows may show a warning the first time. The steps to get past it are next to the{" "}
          <a href="#download">download button</a>.
        </p>
      </>
    ),
  },
];

/** The first answer starts open. */
const OPEN = [QUESTIONS[0].q];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div>
          <h2 id="faq-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Questions</h2>
          <p className="mt-4 max-w-[44ch] text-muted-foreground">What people ask before they install.</p>
        </div>
        <Accordion defaultValue={OPEN} className="rounded-xl border bg-card px-5">
          {QUESTIONS.map(({ q, a }) => (
            <AccordionItem key={q} value={q}>
              <AccordionTrigger className="text-base">
                {q}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground [&_a]:text-foreground">
                {a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
