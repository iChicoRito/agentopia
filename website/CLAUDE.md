# Website

The public landing page and the Office Builder demo, built from the app's own code in `../src`. Follow the root [CLAUDE.md](../CLAUDE.md) and its rules. Full guide: [docs/guides/website.md](../docs/guides/website.md).

- Run commands from the repository root: `npm run site`, `npm run site:build`. There is no separate package.
- Use only ReUI components (`src/components/ui/`). Add new ones there.
- Every claim on the page must be true about the app. Check the code or docs before you change copy. Write for people who have never coded: no technical terms.
- No pixel-art styling on the page itself (fonts, frames, buttons, logos): ReUI components with the app's tokens. Pixel art shows only in pictures of the app, the agent sprites and the app's pixel cursors.
- AI app logos come from Lobe Icons (`@lobehub/icons-static-svg`).
