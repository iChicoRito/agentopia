# Objective: Integrate the latest Agentopia Logo Kit and rebuild three office themes

## Role:

Frontend or app developer with experience in JavaScript modules, canvas-based rendering, isometric asset rendering, and UI integration.

## Goal:

Bring the latest Agentopia Logo Kit into the app, update the existing logo system without breaking current functionality, and integrate the new theme, scene, and stinger features into the existing UI.

Rebuild the last three office themes—hq, library, and lounge—using the repo’s real office assets and the same renderer used by the My Office editor, while preserving their current theme identity, behavior, and timing.

## Success Criteria:

- The artifact files `index.html`, `agentopia-logo.js`, and `agentopia-stingers.js` are identified and reviewed.
- The app’s current `agentopia-logo.js` implementation is located, compared with the artifact version, and a short summary of new additions is provided before changes are made.
- The app is updated to support:
  - scene painters and matched-scene rendering
  - `logo.state.scene` and `logo.state.showLogo`
  - `renderPNG` scene and matched backdrops
  - the `agentopia-stingers.js` module and theme stinger playback
  - all 65 themes, including the 15 themes in `THEME_[GROUPS.office](http://GROUPS.office)`
  - the new particle types and button styles
- The Background panel’s **Logo themes** tab shows both **Classic** and **Agentopia Office** sections and offers **Scene**, **Matched**, and **Gradient** variants.
- Natural existing app transitions use theme stingers where appropriate.
- The hq, library, and lounge title-screen scenes and stingers use real repo assets rendered in My Office style.
- The three rebuilt rooms are saved in the app’s saved-office format so they remain editable.
- Scene rendering works across sizes from `60×40` to `400×400`, including the listed typical sizes.
- Contrast requirements behind the logo are measured and met:
  - at least `3.5:1` at `16:9`
  - at least `3:1` in the tight export
- `renderPNG({ backdrop: 'scene', scale: 8 })` exports crisp nearest-neighbour pixels.
- For all 65 stingers at `160×90`, `90×160`, and `320×180`:
  - nothing is drawn at `p = 0` and `p = 1`
  - no transparent pixels appear at `p = 0.5`
- The other 62 themes remain visually identical to the artifact version.
- Screenshots are provided for hq, library, and lounge with `scene: true` and `scene: 'matched'` at the specified sizes, along with the measured contrast values.

## Constraints:

- Do not break any existing working behavior.
- Follow the app’s existing UI patterns.
- Ask before inventing new UI.
- If a described asset does not exist, report what was found and ask before substituting anything.
- Keep the current hand-drawn scene painters and stinger drawing as fallback behavior until assets are loaded, and also when there is no DOM.
- Scene painters must remain synchronous and cache their results.
- Room plates must render with a transparent background and without smoothing.
- Sprite copying must use a hard alpha cutoff of `alpha ≥ 128`.
- Room plate placement must use a whole-number scale of `1` or `2` scene pixels per asset pixel.
- The room’s back corner must sit at the horizontal center and about halfway down the scene.
- Keep furniture along the side walls and the bottom.
- Keep the central logo-safe area clear, using only floor, rug, and walls there.
- Preserve each rebuilt theme’s letter colours, gradients, particles, button styles, names, and stinger timings.
- Preserve stinger motion and timings:
  - hq: `1085 ms`
  - library: `1235 ms`
  - lounge: `1395 ms`
- Stingers must remain clear at `p = 0` and `p = 1`, and fully covered at `p = 0.5`.
- Decode sprites before first stinger playback.
- Keep each stinger frame under about `8 ms` at `320×180`.

## Context:

- The latest kit is published as a Claude artifact at the provided artifact URL and slug.
- The artifact contains three files:
  - `index.html`
  - `agentopia-logo.js`
  - `agentopia-stingers.js`
- The artifact viewer only returns `index.html`, so the full file list must be obtained and each file must be read directly.
- The app already uses an older version of `agentopia-logo.js`.
- The artifact introduces:
  - pixel-art scenes for every theme
  - scene rendering helpers and scene ramps
  - new logo state options for scenes and logo visibility
  - new `renderPNG` backdrops
  - a new stinger module and stinger player
  - 15 office themes in `THEME_[GROUPS.office](http://GROUPS.office)`
  - 65 total themes in `THEMES`
  - new particle types
  - new button styles
- In the artifact, hq, library, and lounge currently use hand-drawn copies of the office editor.
- The rebuilt versions must instead use the repo’s real floor, wall, and furniture assets through the same renderer used by the My Office editor.
- Scene painters write into `K.buf`, a fully opaque `W×H` `Uint32Array` using packed `0xAABBGGRR` values.
- The logo is drawn on the same `206×51` grid before nearest-neighbour scaling.

## Tasks:

### 1. Retrieve and inspect the artifact contents

- Access the artifact and list all files it contains.
- Read `index.html`, `agentopia-logo.js`, and `agentopia-stingers.js` in full.
- Use `index.html` as the reference for how the system is wired together.

### 2. Audit the current app implementation

- Locate the app’s existing `agentopia-logo.js`.
- Determine how the app currently uses it.
- Compare the current version with the artifact version.
- Before making changes, provide a short summary of what is new.

### 3. Update the logo and stinger modules

- Replace or update the app’s modules to include the new scene, matched-scene, PNG backdrop, theme, particle, and button-style features.
- Add support for `agentopia-stingers.js`, including:
  - `STINGERS`
  - `renderStinger`
  - `drawStinger`
  - `createStingerPlayer(host).play(theme, { onCut, onDone, speed, hold })`
- Keep all currently working behavior intact.

### 4. Integrate the new features into the existing UI

- Update the Background panel’s **Logo themes** tab to show:
  - **Classic**
  - **Agentopia Office**
- Provide **Scene**, **Matched**, and **Gradient** variants in that tab.
- Use theme stingers in natural existing places where screens or themes change.
- Do not invent new UI without approval.

### 5. Rebuild the hq, library, and lounge scenes with real office assets

- Rebuild the following themes using the repo’s real assets and the My Office renderer:
  - `hq` — Agentopia HQ
  - `library` — Library nook
  - `lounge` — Teal lounge
- Use the specified room layouts, walls, floors, and furniture placements for each room.
- Save each room in the app’s saved-office format so it can be edited later.

### 6. Add async room-plate loading for the rebuilt scenes

- Implement an async loader that renders each room once into an offscreen transparent canvas as a room plate.
- After loading, clear the cached `hq`, `library`, and `lounge` entries for both normal and matched scene versions.
- Keep the current hand-drawn painters as fallback until room plates are ready and whenever there is no DOM.

### 7. Implement scene painter behavior

- Each rebuilt painter must draw, in order:
  1. the canvas colour
  2. the room plate
  3. `K.calm(0.55, 0.47, 0.38, <dark colour>)` behind the logo
- Draw the room plate with:
  - its back corner at horizontal center
  - about 50% vertical placement
  - a whole-number scale of `1` or `2`
  - no smoothing
- Use hard alpha-copy behavior for sprite pixels.
- Ensure the layout works across all required output sizes.
- Keep the center logo-safe area visually clear.

### 8. Rebuild the stingers with real assets

- Keep the existing stinger motion and timings for hq, library, and lounge.
- Rebuild the visual content using real assets:
  - floor painter: real navy carpet tile laid in isometric rows, then erased with the eraser icon
  - shelf fill: real books and bookshelf sprites filled one at a time
  - rug unroll: real rug texture
- Decode sprites before first play.
- Keep performance within the stated frame budget.
- Fall back to current drawing behavior if assets are unavailable.

### 9. Validate rendering, export quality, and compatibility

- Capture screenshots for hq, library, and lounge with:
  - `scene: true`
  - `scene: 'matched'`
- Use the specified representative sizes.
- Measure and report contrast values for the logo area.
- Confirm that `renderPNG({ backdrop: 'scene', scale: 8 })` produces crisp pixels.
- Test all 65 stingers at:
  - `160×90`
  - `90×160`
  - `320×180`
- Verify:
  - no transparent pixels at `p = 0.5`
  - nothing drawn at `p = 0` or `p = 1`
- Confirm that the other 62 themes remain visually identical to the artifact.

## Open Questions:

- None currently stated.