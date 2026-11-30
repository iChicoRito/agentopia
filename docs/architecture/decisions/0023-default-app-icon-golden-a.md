# 0023. The bundled app icon is the golden "A" of the default logo theme

- Status: accepted
- Date: 2026-11-30

## Context

ADR-0008 bound the bundled app icon (the .exe, the installer, the shortcuts, and the window and tray default) to a robot mascot glyph. The product's brand is now the Agentopia wordmark, and the single "A" of that wordmark on the golden gradient is the first and default logo theme. The runtime icon changer (ADR-0022) applies any theme to the window and tray, and its "Use default icon" action restores `app.default_window_icon()`: the bundled image is what a fresh install shows and what the .exe, installer and shortcuts keep.

## Decision

- The art tool draws the bundled icon as the single "A" from `LOGO.solo`, in the golden palette, on the golden theme's background. It is the same composition as the runtime `renderAppIconPNG('golden')` (ADR-0022): 14% padding, an 18% corner radius, transparent corners, the glyph at a whole-pixel scale, and no particles, shine or bounce.
- The gradient is computed per pixel in Node from `BACKGROUNDS.golden`: the same linear top-to-bottom gradient, radial glow and vignette as `paintBackground`.
- The logo data comes from its one source: the art tool imports `LOGO` and `BACKGROUNDS` from `src/ui/logo/logoCore.ts`; it never keeps a copy.
- `npm run art` writes `icon.ico` (16, 24, 32, 48, 64 and 256 px) and the PNG sizes from the same 256 px master. Sizes below 256 are hand-tuned so the A stays readable at 16 and 24 px.
- All the PNGs in `src-tauri/icons/` are regenerated from this artwork, including the Windows Store template sizes (`Square*Logo.png`, `StoreLogo.png`). `icon.icns` is left as it is: the app targets Windows.
- This supersedes the app-icon line of ADR-0008. The art-as-code rule of ADR-0005 still holds.
- "Use default icon" (ADR-0022) restores this bundled image.

## Consequences

- The default icon is the brand mark, and a fresh install matches the golden theme preview in Settings → Appearance.
- The bundled icon is drawn twice: once in Node for the files and once on a canvas for the live preview. Both read the same logo data, and their padding and corner radius are kept equal by hand; a change to the composition must be made in both places.
- The .exe icon and shortcuts still change only when the app is rebuilt, as ADR-0022 says.
