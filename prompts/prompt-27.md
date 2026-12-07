# Objective: Application Audio and Trailer/Theme Updates

## Goal

Update the application so audio stops when the app is not active or closed, add the specified Halloween theme track, and revise the trailer and “Choose your themes” showcase.

## Success Criteria

All changes listed in Tasks are implemented and verified: application audio behavior, Halloween soundtrack track, trailer outro and 1:26 transitions, and theme showcase background.

## Context

- The application currently continues playing audio until it is quit from the taskbar.

- The source is the Claude artifact [`https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU`](https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU`); the downloaded source is at `C:\Users\marka\Downloads\Agentopia Logo Kit`.

- The trailer has a golden-theme outro with a strong beat, fast theme changes at 1:26, and a “Choose your themes” showcase that currently uses the scene background.

## Tasks

### Application audio

- Make audio stop when the app is not active or is closed, rather than only when quit from the taskbar.

- Ensure audio plays only when the app is focused; if not focused and closed, it does not play.

### Halloween soundtrack

- Add the track at `C:\Users\marka\Downloads\Agentopia Office_ Halloween (Xylophone Mix)` to the Halloween theme soundtrack.

### Trailer

- In the outro, where the golden theme appears with the strong beat, add a white flash and a video-beat/heartbeat effect.

- At 1:26, slow the fast theme changes in an ease style before the transition to the final golden theme.

### Theme showcase

- In “Choose your themes,” replace the scene background with a Moving Matched background.

## Open Questions

- What exact timing and duration should the white flash and heartbeat effect have?

- What does “Moving Matched background” mean specifically, and should it match each theme?

- Which ease style and duration should be used at 1:26?

- Does “not active” mean loss of focus only, or also minimized/backgrounded?

- Does “closed” mean the window is closed while the process remains, or full quit?

- Is the Halloween path the exact audio file, including its extension?