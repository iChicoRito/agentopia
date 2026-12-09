<div align="center">

<img src="docs/images/readme/banner.webp" alt="Agentopia: your AI agent office" width="100%">

**Watch your AI agents work in a pixel office you design.**

Agentopia is a Windows desktop app that finds the AI coding agents running on your computer and shows each one, and every helper it starts, as a little animated worker in an isometric pixel-art office.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Windows 11](https://img.shields.io/badge/Windows-11-0078D4?logo=windows11&logoColor=white)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![Runs locally](https://img.shields.io/badge/runs-100%25%20locally-2ea44f)

[Download](#download) · [What it does](#what-it-does) · [Works with](#works-with) · [Private by design](#private-by-design) · [Build from source](#build-from-source)

<br>

<img src="docs/images/readme/agents.gif" alt="The Claude, Codex, Gemini, DeepSeek and robot workers walking, with the 12 helper robots" width="720">

</div>

## What it does

Your AI agents work out of sight, in terminals and side panels. Agentopia gives them a place you can see.

- **Every agent gets a worker.** Claude, Codex, Gemini and DeepSeek each have their own character, and other AIs get a robot. When an agent hands part of a job to a helper, a small robot walks in too. There are 12 helper robots, one for each kind of task.
- **See what each one is doing, in plain words.** "Writing code", "Reading files", "Running tests", "Needs your approval". Each agent walks to the room that fits the job and shows it with its own animation and a mark over its head.
- **A nudge when it matters.** Get a notice when an agent needs your approval, hits an error or finishes.
- **Look back.** The History screen lists past sessions, and Replay plays one back in the office.
- **Stays out of the way.** Agentopia sits in the system tray with a live count of your agents, and Small mode shrinks it to a little window that stays on top.

<table>
  <tr>
    <td><img src="docs/images/readme/office-garage.webp" alt="Garage Startup office with agents at work"></td>
    <td><img src="docs/images/readme/office-cafe.webp" alt="Corner Cafe office with agents at work"></td>
  </tr>
  <tr>
    <td><img src="docs/images/readme/office-library.webp" alt="Research Library office with agents at work"></td>
    <td><img src="docs/images/readme/office-server-ops.webp" alt="Server Ops office with agents at work"></td>
  </tr>
</table>

## Make it yours

<img src="docs/images/readme/builder.webp" alt="The Office Builder with a wooden loft, plants, chairs and a cafe table" width="100%">

- **Office Builder:** lay floors, paint walls and place desks, plants and arcade machines. Start from one of five rooms, then pick from 25 background patterns and 14 colours.
- **65 themes:** each one changes the logo, the title screen and the app's colours.
- **Music while they work:** 56 tracks built in.
- **Light or dark:** pick the look you like.

## Works with

Agentopia finds these apps by itself:

| App | | App | | App |
|---|---|---|---|---|
| Claude Code | | Codex | | OpenCode |
| Gemini | | Antigravity | | DeepSeek |
| Command Code | | Hermes Agent | | Pi and OMP |

Claude Code needs no setup at all. For a few apps, Agentopia can add hooks so it hears about approval prompts the moment they happen. It changes an app's settings only when you ask, after showing you the exact change.

<sub>Product names belong to their owners. Agentopia is not made by or linked to them.</sub>

## Download

Get the installer from the [Releases page](https://github.com/iChicoRito/agentopia/releases). Agentopia runs on **Windows 11**. There is no Mac or Linux version yet.

> [!NOTE]
> Agentopia is new and not signed yet, so Windows may show "Windows protected your PC" the first time. Click **More info**, then **Run anyway**.

## Private by design

- **Nothing about you leaves your computer.** No account, no sign-in, and nothing about you or your computer is sent. The only network call is an anonymous check for a newer Agentopia release on GitHub; an update downloads and installs only when you click it. If you choose an official download link, your browser opens it.
- **Read-only.** Agentopia reads the activity records your AI apps already save. It never changes them, and it writes only to its own data folder.
- **No secrets kept.** History stores session details and commands with keys and passwords masked. Prompts, file contents and tool output are never stored.
- **Honest about what it knows.** Each state shown is either seen directly or worked out from the activity, and the app tells you which.

## Build from source

You need Windows 11, [Rust](https://rustup.rs) (stable, MSVC), [Node.js](https://nodejs.org) 24 and WebView2.

```bash
npm install          # once
npm run tauri dev    # run the app (the first run compiles Rust for a few minutes)
```

```bash
npm test                                         # UI tests
cargo test --manifest-path src-tauri/Cargo.toml  # backend tests
```

Built with Tauri 2 and Rust, React, PixiJS and SQLite. Every tile and sprite is drawn from code in `tools/pixel-art/`. How it all fits together: [docs](docs/README.md).

## License

Agentopia is licensed under the [MIT License](LICENSE).
