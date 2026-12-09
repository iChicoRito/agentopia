# Prompt 28 — in-app update notices, About, and landing-page fixes

Status: complete (2026-12-09). Objective: `prompts/prompt-28.md`.

## Rulings

1. **Both surfaces:** a dismissible bottom-right in-app notice, and a durable About card in Settings → General.
2. **Repository:** `iChicoRito/agentopia`, public, read anonymously (60 requests an hour per address). No token.
3. **Tauri 2, no updater plugin.** No signing keys, no `.sig`/`latest.json` assets exist. Update = download the release's fixed `Agentopia-Setup.exe` and run that installer.
4. **Confirm, then restart:** `Update now` downloads with progress; `Restart and install` runs the installer and the app exits. `/S` (silent) and `/R` (start again) let the installer replace the files and reopen Agentopia. Hooks, the OpenCode plugin and Start with Windows survive because a silent install does not run the uninstall section.
5. **About sits below the General card.** The footer gets an opaque band; the download grid becomes one card.
6. **The command is `apply_update`, not `install_*`:** `src-tauri/tests/ipc_contract.rs` bans that prefix so vendor installer execution cannot return. App self-update is the one install execution (ADR-0033).
7. **Button label is sentence case** (`Check for updates`), matching the Settings house style.
8. **No commits.**

## As built

- Rust: new `src-tauri/src/update.rs` (version compare, release JSON parse, reqwest check, streamed download with `update://progress`, `/S /R` hand-off and exit), `reqwest 0.13` with `native-tls` (Windows Schannel; no cmake), tokio `fs`, three commands in `commands.rs`, registered in `lib.rs`.
- UI: `src/store/updates.ts` (phases, retry target, toast open), `src/ui/UpdateToast.tsx`, `src/ui/settings/About.tsx` (developer, `APP_VERSION`, check button), Settings General wiring, one silent check per run on the first `visible` edge in `App.tsx`.
- Website: `release.ts` Windows only (Mac/Linux visitors still detected and sent to the section), one download card with the Lobe four-square Windows mark, opaque `bg-background` footer, FAQ and WhatItIs copy corrected.
- Docs: ADR-0033 + index row; API commands and `update://progress`; overview (Updater row, External services, Security); data-flow; glossary; deploy, website, testing and setup guides; README privacy bullet.

## Review pass

A fresh read-only reviewer checked the whole change set. Two real state-machine dead ends and several smaller gaps were found and fixed:

- `apply()` refused to run from the error state, so "Try again" after a failed install was a no-op. It now accepts `error` when the failed step was the install; the store tests cover it.
- A download that finished after the notice was dismissed stayed hidden, while errors reopened it. `ready` now reopens the notice.
- The download now refuses a body shorter or larger than the release's stated size, deletes the `.part` file on every error path, and `apply_update` checks for the `MZ` header before running the file.
- GitHub's 403/429 answer is reported as a rate limit, not a connection problem.
- The byte count and percentage were inside live regions, announcing several times a second; they are now outside, with a static phase sentence in the live region.
- The progress event's `total` is stored, so an unknown release size still shows real progress.
- Docs: "one outbound request" now names the download as the second, and "at 100%" is "when the download ends".

## Gates

- `npm test` — 99 files, 1041 tests passed.
- `npm run build` — passed (tsc + Vite).
- `cargo test --manifest-path src-tauri/Cargo.toml` — 508 + 7 + 2 passed, 11 ignored.
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` — clean.
- `npm run site:build` — passed.
- Live contract checks: GitHub answers `v0.1.2` with `Agentopia-Setup.exe` (124,489,112 bytes); the ignored live test `the_live_release_feed_names_our_installer` passed, proving the Schannel TLS path.
- Screenshots of the built site (headless Edge): the single download card shows Windows 11, version 0.1.2, 124.5 MB, 64-bit and the primary button; the footer is a solid band with no dots.

## Limits

- The "update available" notice and the full install path need a release newer than the running build. The latest published release is 0.1.2, the same as this build, so only the up-to-date path can be seen live; the available/download/install states are covered by unit tests and the generated installer's `/S`/`R` behavior was read from `installer.nsi` and `utils.nsh`.
- The app window itself was not driven; no live capture of the notice or About.
- `graphify update .` run after the code changes.
