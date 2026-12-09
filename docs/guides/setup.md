# Setup

Run the project locally. Windows 11 is the only supported platform for now.

## First run on a new computer

1. Install Agentopia. Use the release installer, or `npm run tauri dev` for a development build.
2. Open Integrations. The page has two sections: **CLI-Based Harnesses** (the named terminal tools, the rest of the CLI/TUI catalog, then Other tools) and **Desktop Applications**.
3. Each named harness and product row shows **Detected**, **Files found only** or **Not detected**; Other tools has no status. Open Details to see the evidence and the locations Agentopia checked. A missing or files-only CLI/TUI row with a catalog entry shows the vendor's command with its OS and shell and a Copy button. A not-detected desktop row with a catalog entry shows Download, which opens the vendor's official page. Files-only and not-detected rows also have the "Find an existing install" steps. Agentopia never runs a vendor command or installer from these rows: it copies text and opens pages. The one installer it runs is its own downloaded update, when the user clicks Restart and install in Settings → About (ADR-0033).
4. When an app offers live updates, open its Details first, then use the "Set up live updates…" button; review and accept the change. OpenCode gets a plugin instead.

Some rows have guidance instead of a command. Gemini CLI shows Google's setup address as selectable text and a note for eligible accounts, and OpenCode on Windows shows the vendor's standalone-CLI note with its macOS command behind "On a Mac". These are intentional: the vendor does not document a command Agentopia can show there. Where a terminal row has a command, Copy is its only installation action; setup and source addresses are plain text you can select and copy, not clickable links.

In **Settings → Appearance**, choose **Light**, **Dark** or **System** (follows Windows' app mode). Dark is the default and uses near-black and charcoal surfaces. Agentopia remembers the choice on this device. The same tab has **Logo theme**: pick one of 65 themes, grouped Classic and Agentopia Office, for the animated sidebar wordmark, with a live preview that runs the logo's own animations. Agentopia remembers that choice too (localStorage key `appearance.logoTheme`). Under it, **App icon** shows a read-only preview; the running app's window icon (title bar, taskbar button, Alt+Tab) and its tray icon follow the current logo theme automatically, with a 300 ms debounce and no Apply or Use-default control. The chosen theme is saved as `app-icon.png` in the app data folder and applied again at the next start, before the window shows. Shortcuts and the .exe file keep the original icon while Agentopia is closed (ADR-0022). Drag the inner edge of the agents, details or activity panel to resize it; double-click the edge to put the default size back.

**Settings → Appearance → Title screen** changes the launch screen: Letter bounce and Shine sweep, the Backdrop (Moving Matched Scene, the default, Matched or Gradient; Moving Matched Scene always scrolls), Moving background (shown only for Matched, where it scrolls the scene in parallax layers; off by default), the moving speed (Slow, Normal or Fast) for Moving Matched Scene and for Matched with Moving background on, which effects it shows (embers, sparkles, glints and the rest of the theme's effects), particle amount, speed, wind, click burst size and layer (behind the logo, in front, or both), click bursts, and Reset particles. The screen uses the current logo theme; its options are saved on this device as one JSON value, localStorage `appearance.titleScreen` (ADR-0027). A start with `--hidden` does not show it; Preview title screen shows it again. With Windows animation effects off, the logo is still and particles and click bursts are off.

The desktop controls use REUI components from `reui-template`. Their local source is in `src/components/ui/` (plus `switch.tsx` and `select.tsx`, added in the same style on Base UI), and the base-nova theme tokens are in `src/index.css`. The accent token `--brand` (also `--primary`) is the REUI default primary. Status colours are the `info`, `working`, `attention`, `positive` and `negative` tokens. Page headers, section cards, setting rows, agent avatars and status dots are shared from `src/ui/Page.tsx`, panel resizing from `src/ui/ResizeHandle.tsx`; state icons come from `STATE_ICONS` in `src/ui/icons.tsx`.

Agents and their helpers show a logo for the reported model in the Agents and Details panels. When the model has no match, the avatar shows the harness logo or a generic chip icon. The app bundles the SVGs from [Lobe Icons](https://github.com/lobehub/lobe-icons) for offline use. The Integrations harness cards and the product catalog use the same bundled SVGs as one-colour marks that follow the theme (dark in light mode, white in dark mode); OMP and Other tools fall back to a terminal icon because the pack has no mark for them.

1. Install the Rust stable toolchain for MSVC with `rustup` (`rustup default stable-x86_64-pc-windows-msvc`), plus Visual Studio Build Tools with the "Desktop development with C++" workload.
2. Install Node.js 24 (npm comes with it). WebView2 is already part of Windows 11.
3. In the project folder, run `npm install`.
4. Run `npm run tauri dev`. The first run compiles the Rust backend and takes several minutes; later runs are quick. The Tauri CLI comes from npm, so no global install is needed.

Art: `npm run art` redraws every tile, sprite and the office map from `tools/pixel-art/` into `src/assets/`, plus previews in `docs/art/`. Run it after changing the art code; the outputs are committed with the code.

Audio assets: `npm run audio` rebuilds `src/assets/bgm/` from `C:\Users\marka\Downloads\Music Themes` (50 unique theme tracks plus the default title; one duplicate Galaxy is dropped). The source folder is not part of this checkout and is not needed for a normal build or `npm run build`. The command needs `ffmpeg` 8.1.1 with `libopus` and `ffprobe` on PATH. Expected output: 51 OGG files, about 106.6 MB, Ogg Opus 96 kbps VBR 48 kHz stereo. The manifest test decodes each file when those tools are present and skips only that decode check when they are absent. See [tools/audio/README.md](../../tools/audio/README.md).

Hook relay: `npm run tauri dev` builds only the app. Before you install hooks from a dev build, build the relay once with `cargo build --manifest-path src-tauri/Cargo.toml --bins`. `cargo test` also builds it. A release build (`tauri build`) includes it.

Trailer (optional): the launch trailer is a separate Remotion package in `trailer/` and does not change the app build. It needs Node.js 24, `ffmpeg`/`ffprobe` 8.1.1 on `PATH`, and Python 3 with `numpy`, `scipy` and `soundfile` (`Pillow` for a fresh asset export). Run `cd trailer`, `npm install`, then `npm run prepare:media` and `npm run studio`. `npm run render:main` (and `render:60`, `render:15`) writes the exports to `trailer/renders/`. The first Studio or render downloads Remotion's Chrome Headless Shell; generated assets and recordings are git-ignored. Steps, the beat maps, the footage list and the checks are in [trailer.md](trailer.md).

Where the app keeps its files:

- Database: `%APPDATA%\com.agenticoffice.desktop\agentic-office.db`
- App icon (only after one is applied in Settings → Appearance): `%APPDATA%\com.agenticoffice.desktop\app-icon.png`
- Logs (daily, 7 kept): `%LOCALAPPDATA%\com.agenticoffice.desktop\logs\`. Set `AGENTIC_OFFICE_LOG` (same syntax as `RUST_LOG`) for more or less detail.
- Hook relay copy that installed hooks run: `%LOCALAPPDATA%\com.agenticoffice.desktop\bin\agentic-office-hook.exe`.
- Backups of hooks files, taken before each change (the newest 3 per harness): `%APPDATA%\com.agenticoffice.desktop\hook-backups\`.
- OpenCode plugin (only after the user installs it): `~/.config/opencode/plugins/agentic-office.js`. OpenCode loads it the next time it starts.
- Start with Windows (Settings, off by default): the value `Agentopia` in `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, the exe path quoted plus `--hidden`, so the app starts in the tray. Turning it off removes the value. Windows also keeps a flag of the same name under `…\Explorer\StartupApproved\Run`.
- Capture mode: start the app with `AGENTIC_OFFICE_HOOK_CAPTURE=1` to log the shape of every hook payload (key names and value types only) to the log file.
- Saved offices (My Office): `%APPDATA%\com.agenticoffice.desktop\offices\`, one `.tmj` per office saved from My Office. The file name is the office name. My Office lists them on its start screen, with their pictures. The uninstaller keeps it unless the user ticks "Delete the application data".

Office layouts (My Office page: the Default office, "My offices" and "From the layouts folder"): "Default" is the Default office card, the user's 12×12 office and the default. It appears as a card, with its picture, and one click makes it the office agents work in. Custom layouts:

1. Click "Open layouts folder". It opens `%APPDATA%\com.agenticoffice.desktop\layouts\` and puts `default-office.tmj` (the Default office) and its tileset (`tiles.tsj`, `tiles.png`) there, unless files of those names already exist.
2. Copy the map to a new name and open the copy in Tiled. The starter copy itself is not listed under "From the layouts folder" (it is the Default office); only your renamed copy is. Choose furniture tiles by their `asset` and `facing` properties (NE, SE, SW and NW). If your layouts folder has an older tileset, move `tiles.tsj` and `tiles.png` aside together, then click "Open layouts folder" to copy the current pair.
3. Keep the five required areas (`entrance` = Reception, `engineering`, `conference` = Meeting room, `research` = Library, `lounge`), at least one interaction point in each, on a free tile inside its area and reachable from the entrance with the 4 grid moves (half-wall and sofa edges block). Reception's first point is the door: agents arrive and leave there. `planning`, `architecture`, `testing`, `review` and `break` are optional, and an agent whose room is missing goes to the fallback room instead (Planning and Architecture to the Meeting room, QA lab and Review to Engineering, rest to the Lounge). Keep the map at most 128×128 tiles and 2 MiB. Layouts made for the M5 office (ten areas) still load; only these five are required.
   - Seats come from the furniture under a point (tile property `seat`): task chairs, sofa halves, armchairs in all four facings, and the bean bag. A desk chair facing a `workstation_dark` shows that agent's screen. Rugs and the mat (`layer: ground`) are drawn under agents; a half wall (`edges`) blocks the edge it stands on. A point may carry a `role`: `look` is a standing spot in front of a shelf, `read` is a reading seat. An exploring agent uses both (`researching`, and a helper's `reading`); a map whose points have no role keeps the old single-spot behaviour.
   - The tileset only ever grows at the end (layouts store tiles by position), so an older layout keeps working with a newer app.
4. Pick the new layout card under "From the layouts folder" on the My Office page. A layout that breaks a rule is not used: its card says "Can't open" with the reason, and the page shows that it is not used and the Default office is shown.

Saved offices (My Office) are a different folder: `%APPDATA%\com.agenticoffice.desktop\offices\`, one `.tmj` per office. My Office lists them on its start screen, and the builder's "Use as live office" button makes one the live office. A saved office is checked like a layout (`validateLayout`): mark its five rooms (Reception, Engineering, Meeting room, Library, Lounge) in My Office's Rooms view first, each with a seat or, for the Library, a shelf. The seats and shelves inside the rooms become the interaction points; a placed seat with no point yet (for example a Reception seat) gets a derived `resting` point (the seat's area and facing, no role; stored points win), and the file stores both (ADR-0017, ADR-0028). Open one in Tiled to look at it, or copy it out to keep it. The folder holds no tileset, and a saved office names `tiles.tsj`, so Tiled shows it only after you put `tiles.tsj` and `tiles.png` beside it: copy both from the layouts folder, which "Open layouts folder" creates. The uninstaller keeps saved offices unless the user ticks "Delete the application data".

Troubleshooting:

- **The window shows "Invalid hook call" after adding an npm package.** Vite re-bundled dependencies while the dev server was running. Stop `npm run tauri dev` and start it again.
- **`npm run tauri dev` opens no window, or shows the other app.** Only one Agentopia runs at a time: a second launch shows the first one's window and exits. The dev app and the installed app count as the same app (same identifier), so quit the installed one from its tray icon first. Closing the window only hides it to the tray; use the tray menu's Quit to exit.
- **No agents appear.** Start Claude Code in any terminal. Hover the live count at the bottom of the left rail (folders watched, problems), then check the log file.

## AI agent skills

This project uses global skills. They are not copied into the repo.

- Plugins (Superpowers, Ponytail, Caveman, mattpocock-skills, ux-ui-agent-skills, unslop-ui): Claude Code offers to install them when you open the project. They are listed in `.claude/settings.json`.
- Install these skills by hand (needs Node.js). Pick Claude Code as the target when asked:
  ```bash
  npx skills add JuliusBrussee/caveman                    # caveman, caveman-commit, caveman-review and more
  npx skills add pbakaus/impeccable                       # impeccable
  npx skills add nextlevelbuilder/ui-ux-pro-max-skill     # ui-ux-pro-max
  npx skills add Leonxlnx/taste-skill                     # design-taste-frontend (pick it from the list)
  ```
- `unslop-ui` also needs the `pstack` plugin. Install it separately if you use `/unslop-ui`.

Check with `/skills` in Claude Code.

## Graphify (optional): a knowledge graph of the code

Graphify turns the codebase into a graph the AI can query. It then asks the graph instead of reading many files, which saves tokens on big projects. The rule `graphify.md` tells the AI how to use it, and does nothing until a graph exists. The kit installer offers both steps below and asks first (default No). This is the manual way.

```bash
uv tool install graphifyy        # or: pip install graphifyy   (the package name has two y)
graphify install                 # adds the graphify skill to your agent
```

- Build the graph once: `graphify update .` reads your code and needs no AI, so it costs no tokens. To add docs, papers or images, run `/graphify .` in Claude Code, or install the skill for another agent with `graphify install --platform <name>` (for example `codex`).
- Keep it current: run `graphify update .` after code changes, or `graphify hook install` to do it after every commit.
- Open `graphify-out/graph.html` in a browser for an interactive map of the code, like Obsidian's graph view. The kit installer builds it after the graph. graphify rewrites that file on each update, so run `agents-md-kit --graph-view` (PowerShell: `agents-md-kit -GraphView`) to bring the view back.
- `graphify-out/` holds the graph, a report and an HTML view. Commit it to share the graph with your team, or add it to `.gitignore` to keep it local.
