# Website

The public landing page for Agentopia, in `website/`. It explains the app to people who have never coded, runs the real Office Builder in the browser, and downloads the installer straight from the newest GitHub release. The page has no links to the code pages. It is hosted on Vercel.

## Run, build, check

Run these from the repository root. The website uses the root `node_modules`; it has no package of its own.

```bash
npm run site           # dev server (Vite); add -- --port 5181 for a fixed port
npm run site:build     # builds website/dist
npm run site:preview   # serves the build
npm test               # includes website/src/release.test.ts
npm run build          # type-checks website/src with the app
```

## How it is made

- Two pages: `website/index.html` (the landing page) and `website/builder.html` (the Office Builder demo). Config: `website/vite.config.ts`.
- Both import the app's own code from `src/`: the ReUI components (`src/components/ui/`) and the builder (`src/sandbox/`).
- The page itself has no pixel-art styling: ReUI components with the app's dark tokens (`src/index.css`) and Inter. Pixel art shows only in the app's own pictures (the screenshot, the builder demo and its phone picture), the agent sprites, and the app's pixel cursors (`src/sandbox/cursors.css`).
- The background is a faint dot grid (`website/src/DotBackground.tsx`). The dots near the mouse light up: a small layer that moves by `transform` only, at most once per frame, so it needs no layout and no repaint. It is off on touch screens.
- The footer is an opaque `bg-background` band over the dot grid, so the dots no longer show through it.
- "What it is" shows every agent acting out one state at a time (`website/src/sections/AgentShowcase.tsx`): walking, arriving, writing code, reading, planning, running tests, messaging, handing off work, waiting, waiting on helpers, needing approval, an error, done and idle. The labels are the app's own (`src/ui/labels.ts`), and so are the marks and chat bubbles above the head (`src/office/bubbles.ts`): "!" for approval, the error cross, waiting dots, the done tick, and the talk, hand-off, ask and done bubbles. The states sit in a sidebar on the card, grouped as Moving, Working, Talking, Waiting and Finished; on phones they become one row to swipe sideways. It plays through the states every 2.8 s while on screen, until a visitor picks one. The Helpers slot shows the 12 helper robots in turn, a new one every 0.5 s.
- Some states start with a burst from the app's effects sheet (`src/assets/sprites/effects.png`): smoke when agents arrive, "POP!" on a hand-off, dark smoke on an error, sparks when done. Clicking an agent pokes it with sparks, and a click anywhere else on the page plays the same sparks at the pointer (`website/src/ClickSparks.tsx`). The app's office does not draw these around agents (its builder uses them), so the page makes no claim about them. Reduced motion stops the animations and hides the effects.
- The animations come from `website/src/assets/agent-sprites.png` (about 50 KB) and its layout file `agent-sprites.json`, cut from the app's sprite sheets (about 610 KB). When the sprites change, remake both from the repository root (needs ImageMagick): `node website/scripts/agent-sprites.mjs`. The script stops if a character's frame count or speed differs from the others.
- The Trailer section (right after the hero) plays `website/public/trailer.mp4`: a web copy of `trailer/renders/agentopia-trailer-v3.mp4` (the 102.9 MB original is too big for GitHub's 100 MB file limit). Remake it from the repository root: `ffmpeg -i trailer/renders/agentopia-trailer-v3.mp4 -c:v libx264 -preset slow -crf 29 -pix_fmt yuv420p -vf scale=1600:-2 -movflags +faststart -c:a aac -b:a 96k website/public/trailer.mp4` (22.3 MB). The poster `trailer-poster.webp` is the frame at 25 s of the same file (1600×900). The video loads only when Play is pressed. It has no captions.
- The top bar and footer show the real golden Agentopia title (`website/src/assets/title.png`, transparent, 4x the logo's 206 x 51 pixels), drawn once by the app's logo code (`renderPNG` in `src/ui/logo/logoCore.ts`: golden theme, word mode, scale 4, transparent backdrop, no particles) and trimmed.
- The Download section opens with the Agentopia "A" icon, swapping through all 65 theme icons every 0.5 s (golden first, looping; reduced motion keeps golden). `website/src/assets/agent-icons.webp` is a 138 px strip of the 65 `agentopia-A-<theme>-matched-32x.png` icons, shrunk with nearest-neighbour (about 200 KB). It loads only when the section is near the screen.
- The logos of the AI apps come from Lobe Icons (lobehub.com/icons, MIT), as one-colour SVG files from the `@lobehub/icons-static-svg` package. It has no OMP logo, so OMP is named in text. The `@lobehub/icons` React package is not used: it needs the `@lobehub/ui` component library.
- The website is silent. The Vite config turns `src/sound/play.ts` into a function that does nothing, so the ReUI buttons and the builder play no sounds.
- Tailwind scans from the `website/` folder. Each stylesheet names the app folders it uses with `@source`: `website/src/site.css` names `src/components/ui`, and `website/src/builder/builder.css` names `src`.

## Downloads

`website/src/release.ts` reads `https://api.github.com/repos/iChicoRito/agentopia/releases/latest` in the visitor's browser, once per page view.

- The site offers Windows only: one installer, the first asset that matches `-setup.exe`, then any `.exe`, then `.msi`. Mac and Linux visitors are still recognized, and go to the Download section instead of downloading a file.
- Updater files (`.sig`, `.json`, `.tar.gz`) never match.
- The visitor's system comes from `navigator.userAgentData`, then the user agent. Android and iPhone count as phones. A "Mac" with a touch screen counts as an iPad.
- Windows visitors get the installer directly from every Download button. Everyone else goes to the Download section.
- The Download section is one card: the Windows mark, the version, the size and 64-bit, then one primary "Download for Windows" button, with the SmartScreen note below it. A missing release or a failed lookup replaces the card with a notice.
- GitHub answers 404: no release is published yet (drafts and pre-releases do not count). The page then says the first version is on its way.
- The lookup fails (offline or rate limit): the Windows buttons link to `https://github.com/iChicoRito/agentopia/releases/latest/download/Agentopia-Setup.exe`, without a version number. So every release must upload its installer under the name `Agentopia-Setup.exe` (see "Publish a release" below).
- The SmartScreen note shows while the app is not code-signed (`docs/guides/deploy.md`). Remove it from `website/src/sections/Download.tsx` and the FAQ once releases are signed.


### Publish a release

1. Bump the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`, then commit and push `main`.
2. Tag the commit and push the tag:
   `git tag -a v<version> -m "Agentopia <version>"` and `git push origin v<version>`.
3. The `Build Windows installer` workflow runs the tests, builds the app and installer, renames the installer `Agentopia-Setup.exe`, writes `SHA256SUMS.txt` and creates the full release for the tag. Keep that asset name: the website's offline fallback links to `releases/latest/download/Agentopia-Setup.exe`.
4. The website reads the latest release from the GitHub API when a visitor opens it. No website build or deploy is needed: its Download section and version follow the release.

If Actions is unavailable, do it by hand: `npm run tauri build`, copy `src-tauri/target/release/bundle/nsis/Agentopia_<version>_x64-setup.exe` to `Agentopia-Setup.exe`, and run `gh release create v<version> Agentopia-Setup.exe --title "Agentopia <version>" --notes "..."`.

## Office Builder demo

- `website/builder.html` runs the builder pieces (`SandboxCanvas`, `ToolDock`, `ToolHint`, `AssetPanel`, `HistoryControls`) on an unsaved office: `useSandbox.getState().open(newOffice(...), false)`. Nothing is written anywhere, and no app (Tauri) call is made.
- `AssetPanel` without `onUseLive` hides "Use as live office".
- The landing page shows the demo in an iframe. It sets the iframe's address only when the section comes within about 600 px of the screen, because the builder's art is about 5 MB.
- Reset sends the message `agentopia:reset` (same origin only), which reopens the starting room and clears the undo history.
- The demo shows the same undo and redo arrows as the app, floating at the bottom-left, and the same Ctrl+Z / Ctrl+Y keys.
- Phones and touch-only tablets get a still picture instead (`website/public/builder-preview.webp`) and never load the builder. The builder needs a mouse: right-click, wheel zoom, and drags that a touch screen takes for scrolling.

## Social share image

`website/public/og.png` (1200 x 630) shows the name, "Your AI agent office" and the app screenshot. To update it:

1. Run `npm run site -- --port 5181`.
2. Open `http://localhost:5181/og.html` and wait for the font and the picture to load.
3. Screenshot the `#og` box at 1200 x 630.

`og.html` is not part of the build.

Social sites need absolute links, so `%SITE_URL%` in `index.html` becomes `SITE_URL` or `https://$VERCEL_PROJECT_PRODUCTION_URL` at build time. Without either, the links are relative.

## Deploy on Vercel

`vercel.json` at the repository root sets the build command (`npm run site:build`) and the output folder (`website/dist`). Import the GitHub repository in Vercel with the root directory left as the repository root. Set `SITE_URL` once a custom domain is used.
