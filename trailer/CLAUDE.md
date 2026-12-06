# Agentopia trailer

Follow the root [CLAUDE.md](../CLAUDE.md) and its rules. Run trailer commands from this directory with Node 24. Read [prompt 22](../prompts/prompt-22.md) for the trailer brief.

- Keep app assets in place. Stage selected copies with `npm run assets` and generated audio with `npm run audio`.
- Render every visual from its frame and the measured cue map. Full-screen artwork uses a 960×540 layer scaled 2×. Position raster artwork on integer pixels and disable interpolation.
- Keep product copy and visuals faithful to the current app. Mark missing footage for review.
- Run `npm run typecheck` and render a representative still before reporting a visual change. Use `npm run preview` for beat-marker review.
