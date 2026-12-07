# Objective: Agentopia landing page with download and Office Builder demo

## Role

A frontend developer and web designer who builds landing pages with ReUI components and can work in a pixel-art, gamified visual style.

## Goal

Build a landing page where people can learn about Agentopia, try the Office Builder in their browser, and download the app from GitHub Releases.

- Make the page feel like Agentopia by using its real pixel-art assets rather than generic template visuals.
- Write all copy for people who have never coded.

## Success Criteria

- An approved section-by-section plan, with the headline and key copy for each section, exists before any building starts.
- The page contains these sections, reordered if the flow works better:
  1. Hero: the logo, a one-line pitch, a big Download button and a "Try the Office Builder" button, over a moving pixel background.
  2. What it is: the user's AI agents shown as little workers in an office they design, explained in plain words.
  3. How it works: three simple steps.
  4. Office Builder demo.
  5. Themes and customisation.
  6. Works with: the AI models the app really supports, shown as pixel-art logos, with a small line saying the names and logos belong to their owners.
  7. FAQ: Is it free? Which computers does it run on? Is it safe to install? Each answered in plain language.
  8. Download: the download call to action repeated.
  9. Footer, including a link to the GitHub repo.
- Download behaviour:
  - Always links to the latest release and shows its version number.
  - Detects whether the visitor is on Windows, Mac or Linux and highlights the matching download.
  - Shows the other systems too, plus a link to all releases.
  - Offers downloads only for systems that have a file in the latest release.
- If the app isn't code-signed, a short, friendly note explains the security warning people may see the first time and how to get past it.
- Office Builder demo:
  - Visitors can build a small office on the page.
  - It has a Reset button and a clear "Download the app to save your office and bring your agents in" call to action.
  - It works on desktop.
- The page is responsive and accessible, with good contrast and keyboard-friendly controls.
- The page has a title, a description and a social share image made from the logo.
- Screenshots of the finished page on desktop and mobile are delivered.

## Constraints

- Use only ReUI components. Add no other UI library.
- Use the reference landing pages for layout and section flow only, not for their branding, colours or text.
- No AI slop:
  - no generic gradient blobs
  - no made-up testimonials, stats, ratings or customer logos
  - no emoji used as icons
  - no filler or vague marketing copy
- Every claim on the page must be true about the app.
- No technical terms anywhere on the page, such as API, CLI, MCP, tokens or repo jargon.
- Keep the copy short and specific to Agentopia.
- Office Builder demo limits:
  - Demo only: no accounts and no saving.
  - Load it only when the visitor reaches that section, so the page stays fast.
  - Reuse the app's real Office Builder and its assets rather than rebuilding a lookalike, if that's possible without bringing in the rest of the app.

## Context

- The app is working properly and is released through GitHub: [https://github.com/iChicoRito/agentopia](https://github.com/iChicoRito/agentopia)
- ReUI components are already installed in the project.
- Reference landing pages (layout and flow only):
  - [https://kivo-vault.vercel.app/](https://kivo-vault.vercel.app/)
  - [https://pawpin-rescue.vercel.app/](https://pawpin-rescue.vercel.app/)
- Brand assets in the logo kit artifact ([https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU](https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU)):
  - the logo with the "YOUR AI AGENT OFFICE" subtitle
  - themes
  - moving backgrounds
  - particles
  - START buttons
- Other assets: the app's real office art, furniture and screenshots.
- Visual style: pixel art, gamified, playful.
- Hosting: Vercel.

## Tasks

### Preparation

- List the installed design skills and use the relevant ones, such as frontend-design.
- Check the app for the exact list of supported AI models.
- Check whether the Office Builder can be reused without bringing in the rest of the app. If it can't, present the options before starting.
- Present the section-by-section plan and wait for approval.

### Build

- Build the page and its sections with ReUI components and the Agentopia assets.
- Connect the download buttons to the latest release, with operating-system detection.
- Add the Office Builder demo with lazy loading.
- Add the page title, description and social share image.

### Review

- Deliver screenshots on desktop and mobile.

## Open Questions

- Is the app code-signed? This decides whether the security-warning note is needed.
- On phones, should the Office Builder demo be touch-friendly, or a simpler preview with a note? The input leaves this choice to the builder, who should report the decision.