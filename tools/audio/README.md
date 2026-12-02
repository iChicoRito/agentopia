# Audio build

Turns the theme masters into the app's background music. Source folder:

`C:\Users\marka\Downloads\Music Themes` (51 MP3s: 49 unique theme tracks, `default-title-screen.mp3`, and one duplicate `Agentopia Office - Galaxy (1).mp3` among the 50 theme-named files).

Run from the repo root:

```bash
npm run audio
```

That is `node tools/audio/build.ts`. Node 24 runs the TypeScript directly (type stripping); the tool adds no dependency. It needs `ffmpeg` 8.1.1 with `libopus` (the version verified for the committed assets), and it reads `THEMES`/`THEME_LABELS` from `src/ui/logo/logoCore.ts` so the theme list has one owner.

Each unique track is encoded with:

```bash
ffmpeg -hide_banner -y -i "<source>.mp3" -map 0:a:0 -vn -c:a libopus -b:a 96k -vbr on -ar 48000 -ac 2 -map_metadata -1 "src/assets/bgm/<theme-id>.ogg"
```

`-vn` drops the embedded cover art and `-map_metadata -1` drops tags. 96 kbps Opus VBR, 48 kHz stereo is the accepted quality: it matches the five existing tracks in `src/assets/music/` and is the no-audible-loss choice for this app. The measured output is **104.03 MB** for 50 files (49 themes + the default title), from 172.6 MB of sources; per-file output is 1.40–2.55 MB.

Details:

- Files must be named `Agentopia Office - <label>.mp3`, where the label is the theme label. `desert` is the one exception: its label is "Desert", but the source is `Agentopia Office - Desert sunset.mp3`.
- `Galaxy (1).mp3` is a duplicate of `Galaxy.mp3`. They are compared by **decoded audio** (`ffmpeg -map 0:a:0 -f md5 -`), not file bytes, because their tags differ; one file is kept.
- `Halloween` has no source. It is omitted with a log line; the app falls back to `default-title-screen`, so the manifest has 49 themed entries, not 50. If a Halloween source appears, it is ignored and logged; the fallback stays.
- Any unknown source file or a missing source for a theme other than Halloween fails the build. The script removes stale `src/assets/bgm/*.ogg` files, rewrites `src/assets/bgm/manifest.ts`, and prints each file's size plus the final count and total.
- Set `AUDIO_SOURCE_DIR` to read the masters from another folder; the default is the path above.
