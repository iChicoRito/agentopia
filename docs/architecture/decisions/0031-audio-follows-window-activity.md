# 0031. App audio follows window activity: it pauses when the window is hidden, minimized or unfocused

- Status: accepted
- Date: 2026-12-07
- Relates to: ADR-0008 (window close hides to the tray), ADR-0027 (title screen)

## Context

[Prompt 27](../../../prompts/prompt-27.md) reports that Agentopia keeps playing music until the process is quit from the taskbar. The goal is that audio plays only while the app is active: it must stop when the window is hidden to the tray, minimized or unfocused, and when the window is closed while the process lives.

The window's X already hides it to the tray (ADR-0008), and the desktop shell already emits `app://visible` whenever the window is hidden, shown, minimized or restored. Both audio sources — the single music element in `src/music/player.ts` and the cached interface-sound elements in `src/sound/play.ts` — had no listener for that event, so they kept playing. The backend has a correct definition of "not active" (`desktop::in_background`, using `GetForegroundWindow`), but it was used only for notifications.

## Decision

- **One activity rule.** Audio may play only while the window is shown and not minimized (`app://visible`), the page is visible (`!document.hidden`), and the app is focused. The App computes `visible && !document.hidden && focused` and applies it to the gate and to the music store.
- **The DOM is the focus signal.** Focus comes from `window.focus` / `window.blur` in the WebView, with the initial value from `document.hasFocus()`. The gate lives in `src/sound/activity.ts` (`audioIsActive()` / `setAudioActive()`), is active by default, so Node, Vitest and the silent website build are unaffected, and `src/sound/play.ts` returns before creating or playing an element while it is closed.
- **Pause, not stop.** `useMusic.setSuspended(true)` remembers whether the user meant to play, pauses the element, cancels any fade or pending stop, clears `stopFinish`, keeps the track and its position, and creates no element if none exists. `setSuspended(false)` resumes only when that intent was true, restoring the effective volume and calling `play()`; a refused play leaves `playing: false`. A manual pause, a stop, or a fade-out in flight never resumes. `start()` and `play()` select tracks but make no sound while suspended, so a background theme change or autoplay cannot restart audio.
- **No Rust change and no new IPC event.** `app://visible` already covers close-to-tray, minimize, hide, show and restore. `CloseRequested` keeps its existing hide-to-tray behaviour (ADR-0008); a full Quit ends the process and its audio.
- **Not `WindowEvent::Focused` on Windows.** Tauri 2.12 exposes it, but tao derives it from the window's active-and-focused state. WebView2 moves keyboard focus into its own child window, which is why this project already documents that the Tauri window reads unfocused while the user works in it. A Rust focus signal would have to poll `GetForegroundWindow`, which is more code and a new IPC event for no behaviour the DOM signal does not already give.
- **Initial state and recovery.** If the page reports no focus at launch, the gate stays closed; the first `pointerdown` or `keydown` re-checks `document.hasFocus()` and opens it, so a normal launch still starts the title track. The title screen keeps its own autoplay retry.
- **Accepted limitation.** Clicking or dragging the native title bar, or using Windows window chrome, briefly blurs the WebView and pauses audio while the app is still active. This is documented and accepted; switching to the backend's foreground check would remove it but adds a polling event.

Interface and agent-event sounds are gated too, because the goal says audio plays only while the app is focused. A sound already playing when the window loses focus may finish (a few hundred milliseconds); no new sound starts.

## Consequences

- Easier: one rule covers close-to-tray, minimize and focus loss for both music and interface sounds, with no backend or database change.
- Easier: music resumes at the exact position it paused, and a manual pause survives losing and regaining focus.
- Harder: focus is a WebView2 behaviour rather than something the app owns; the title-bar pause is a visible side effect of using DOM focus.
- Harder: the activity effect lives in `App`, so any future screen mounted outside it would need its own gate application.
