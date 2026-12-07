import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "./site.css";
import "../../src/sandbox/cursors.css";
import { ClickSparks } from "./ClickSparks";
import { DotBackground } from "./DotBackground";
import { BuilderDemo } from "./sections/BuilderDemo";
import { Footer, Nav } from "./sections/Chrome";
import { Download } from "./sections/Download";
import { Faq } from "./sections/Faq";
import { Hero } from "./sections/Hero";
import { HowItWorks } from "./sections/HowItWorks";
import { Themes } from "./sections/Themes";
import { Trailer } from "./sections/Trailer";
import { WhatItIs } from "./sections/WhatItIs";
import { WorksWith } from "./sections/WorksWith";
import { currentVisitor, useRelease } from "./release";

function Page() {
  const release = useRelease();
  const [visitor] = useState(currentVisitor);
  return (
    <>
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <DotBackground />
      <ClickSparks />
      <Nav release={release} visitor={visitor} />
      <main id="main">
        <div id="top" />
        <Hero release={release} visitor={visitor} />
        <Trailer />
        <WhatItIs />
        <HowItWorks />
        <BuilderDemo release={release} visitor={visitor} />
        <Themes />
        <WorksWith />
        <Faq />
        <Download release={release} visitor={visitor} />
      </main>
      <Footer release={release} visitor={visitor} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
