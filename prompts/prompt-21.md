# **Objective: Agentopia — Beat-Synced Launch Trailer**

## **Goal**

Create a high-energy launch trailer for Agentopia: Your AI Agent Office, a desktop application that visualizes AI coding agents as pixel-art workers inside a customizable isometric office.

The trailer should encourage viewers to download the application through a punchy, energetic, and entertaining presentation inspired by classic video game launch trailers.

- Showcase the application's supported AI models, office management, customization, and visual themes.
- Synchronize all visual elements, transitions, animations, and sound effects with the music [src/assets/bgm/agentopia-trialer-bgm.mp3] .
- Produce shorter promotional versions optimized for social media.

## **Success Criteria**

### **Video Deliverables**


| Deliverable           | Duration   | Resolution  | Frame Rate |
| --------------------- | ---------- | ----------- | ---------- |
| Main launch trailer   | 2:05       | 1920 × 1080 | 30 FPS     |
| Social media cut      | 60 seconds | 1920 × 1080 | 30 FPS     |
| Short promotional cut | 15 seconds | 1920 × 1080 | 30 FPS     |


- Export all three versions as MP4 files in 16:9 landscape format.
- Include the supported AI model lineup in all versions.
- Synchronize both shorter versions with their respective music edits.
- Maintain crisp and consistent pixel-art visuals throughout.
- Ensure that no feature, integration, or model is inaccurately represented.
- Complete the synchronization review and correct timing discrepancies exceeding one frame.

### **Pre-Render Deliverables**

Present the following for review before rendering the final videos:

- Storyboard containing one still per section, including timestamps and on-screen text.
- Pixel-art versions of every supported AI model logo.
- Complete beat map containing the measured tempo, first-beat timestamp, beat positions, bar positions, and musical section boundaries.
- Frame-accurate timing list for major visual and musical hits, including the logo reveal, character selections, musical drop, taglines, and end card.
- List of required footage, audio files, links, and other missing materials.
- Preview render with a temporary visual beat marker for synchronization review.

## **Constraints**

### **Development and Rendering**

- Use Remotion to build the trailer.
- If HyperFrames is already configured in the repository, request confirmation before selecting the rendering framework.
- Ensure every animation is deterministic and driven by the current frame number.
- Convert state-dependent animations, including existing particle effects, into frame-driven animations or pre-rendered clips.
- Preserve sharp pixel edges without interpolation, smoothing, or unwanted blurring.

### **Music and Beat Synchronization**

Beat synchronization is the highest production priority.

- Use the actual audio as the timing reference rather than relying solely on its advertised BPM.
- Until the selected music is provided, use a silent placeholder with a 128 BPM beat grid.
- At the nominal tempo, one beat is approximately 0.46875 seconds, and one four-beat bar is approximately 1.875 seconds.
- Synchronize every cut, visual hit, text animation, transition, and effect with its corresponding musical event.
- Calculate event frames from absolute beat timestamps rather than repeatedly adding a fixed number of frames per beat.

`eventFrame = round(beatTimeInSeconds × 30)`

- Adapt the storyboard timing to the music's actual structure.
- Do not cut or stretch the main trailer's music to accommodate the proposed story timings.
- Start the music at frame 0 without an additional offset.
- End the video when the music finishes, without unnecessary silence or abruptly cutting off the final note.
- Reanalyze the audio and retime the entire trailer if a different track is selected.
- Keep sound effects below the music in the audio mix so they do not obscure the rhythm.

### **Visual Direction**

Maintain a classic, gamified pixel-art aesthetic rather than a futuristic visual style.

Use the following visual elements:

- Arcade coin-insert sequences.
- "READY / GO!" moments.
- Blinking "PRESS START" text.
- Classic player-selection interfaces.
- Animated XP bars.
- Level-up flashes.
- Pixel particle bursts.
- Beat-synchronized screen shake.
- Subtle CRT scanlines.

### **Content Accuracy and Branding**

- Use only existing Agentopia assets, screens, features, integrations, and supported models.
- Preserve the application's actual feature names and interface terminology.
- Request clarification when a feature or integration cannot be verified.
- Use authentic AI model logos converted into pixel art.
- Preserve the original logo shapes and brand colors.
- Present AI models as compatible tools, not official partners or sponsors.
- Include the following trademark notice on the end card:

"All product names and logos are trademarks of their respective owners."

- Keep on-screen text large, concise, and readable in under one second.

## **Context**

### **Application**

**Application name:** Agentopia

**Tagline:** Your AI Agent Office

Agentopia is a desktop application that represents AI coding agents as pixel-art workers within a customizable isometric office.

The application works with frontier AI models, including Claude, Codex / OpenAI, Gemini, DeepSeek, and other supported integrations.

### **Existing Assets and References**


| Resource                                                                                       | Purpose                                                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Agentopia Logo Kit](https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU?utm_source=chatgpt.com) | Logos, themes, scenes, particles, START buttons, and stinger transitions |
| [LobeHub Icons](https://lobehub.com/icons?utm_source=chatgpt.com)                              | Source SVGs for AI model logos                                           |
| [LobeHub Icons Repository](https://github.com/lobehub/lobe-icons?utm_source=chatgpt.com)       | Icon source and license verification                                     |
| `@lobehub/icons`                                                                               | AI model icon package                                                    |
| Existing application assets                                                                    | Office environments, furniture, agents, and interface elements           |
| Existing application screens                                                                   | Authentic demonstrations of application features                         |


The logo kit contains 65 themes:

- 50 classic themes.
- 15 Agentopia Office themes.

### **Music Options**

The user will provide one of three approximately 2:05 chiptune tracks labeled at 128 BPM:

- Arcade.
- Boss battle.
- RPG quest.

The selected track will determine the final pacing, section boundaries, transitions, and visual effects.

## **Tasks**

### **Phase 1 — Repository and Asset Exploration**

- Inspect the repository and determine whether Remotion or HyperFrames is already configured.
- Review the application's existing features, interfaces, integrations, and assets.
- Identify all supported AI models and present the complete list for user confirmation before production begins.
- Inspect the Agentopia logo kit and its available themes, backgrounds, particles, START buttons, and stinger transitions.
- Verify the license of the LobeHub Icons repository before using its assets.
- Identify missing materials required for production.

### **Phase 2 — Pixel-Art Model Logo Preparation**

Create pixel-art versions of every confirmed supported AI model logo.

- Obtain the corresponding SVGs from LobeHub Icons.
- Convert each logo into an approximately 24 × 24 or 32 × 32 pixel grid.
- Preserve recognizable shapes and original brand colors.
- Add a dark outline to maintain visibility across different backgrounds.
- Use integer scaling to preserve pixel clarity.
- Avoid redesigning, distorting, or unnecessarily recoloring the logos.
- Prepare the complete model lineup for review.

### **Phase 3 — Audio Analysis and Beat Mapping**

Analyze the selected music before beginning the audio-synchronized edit.

Identify and record:

- Actual tempo.
- Exact first-beat timestamp.
- Individual beat timestamps.
- Bar boundaries.
- Downbeats.
- Kick and snare hits.
- Crashes and musical accents.
- Stops and pauses.
- Musical section boundaries:
  - Intro.
  - Build.
  - Drop.
  - Breakdown.
  - Final rush.
  - Outro.

Save the analysis as a reusable beat map that serves as the timing source for all trailer animations and transitions.

Account for variations in generated music, including tempo drift and delayed initial beats. Map each event to its nearest video frame using its actual timestamp.

### **Phase 4 — Beat-Synchronized Animation Planning**

Apply the following synchronization behavior throughout the trailer:


| Musical Event          | Visual Behavior                                           |
| ---------------------- | --------------------------------------------------------- |
| Beat                   | Scene cuts and stinger transitions                        |
| Bar or phrase downbeat | Major section transitions                                 |
| Kick drum              | Particle bursts, camera bumps, logo pulses, button pulses |
| Snare or accented hit  | Screen shake, white flashes, text slams                   |
| Beat or half-beat      | Typed text, word pops, labels                             |
| Individual beat        | P1 selection cursor movement and character selections     |
| Musical build          | Increasing transition frequency                           |
| Musical drop           | Theme blitz introduction                                  |
| Final musical stops    | Three tagline reveals                                     |
| Final musical hit      | End-card reveal                                           |
| Continuous rhythm      | Agent bobbing, blinking text, XP bars, light flickers     |


Synchronize coin-insert sounds, selection blips, whooshes, and level-up chimes with the same beat map.

Use a different logo-kit stinger theme between sections, ensuring that each transition's cut point aligns with the music.

### **Phase 5 — Storyboard and Trailer Production**

Treat the following timestamps as approximate. Adjust each section boundary to match the actual musical structure.

#### **Scene 01 — Cold Open**

**Approximate timing:** 0:00–0:10

**Visual sequence:**

- Begin with a black screen and coin-insert sound.
- Animate a CRT screen powering on.
- Display a pixel cursor blinking in time with the music.
- Reveal the opening text through beat-synchronized typing.
- Introduce a glitch transition between the two opening statements.
- Slam the AGENTOPIA logo onto the screen during the major musical hit, accompanied by a particle burst and screen shake.
- Animate the START button being pressed.

**On-screen text:**

- "Your AI agents are working…"
- "…but you can't see them."

#### **Scene 02 — The Office Comes Alive**

**Approximate timing:** 0:10–0:30

**Visual sequence:**

- Reveal the isometric office.
- Show an AI agent beginning work.
- Animate the office lighting up.
- Introduce additional agents entering the office.
- Use rapid, beat-synchronized cuts to showcase the environment and active agents.

#### **Scene 03 — Choose Your Players**

**Approximate timing:** 0:30–0:50

**Character Selection — 0:30–0:40**

Create a classic video game character-selection interface.

- Display a grid containing the supported AI models' pixel-art logos.
- Move the P1 selection cursor exactly one beat per jump.
- Synchronize each character selection with a musical beat.
- Accompany selections with flashes, particle bursts, and model names.
- Show the selected agents entering the office as pixel-art workers.
- Synchronize their walking animations with the music.

**On-screen text:**

- "SELECT YOUR AGENTS"
- "Claude"
- "Codex"
- "Gemini"
- "DeepSeek"
- "+ more"

**Agents at Work — 0:40–0:50**

Show rapid cuts of existing application features:

- Live office.
- Agents panel.
- Activity feed.
- History.
- Model logos beside agents where supported by the actual interface.

Use pixel arrows and short explanatory labels that appear on musical beats.

#### **Scene 04 — Build Your Office**

**Approximate timing:** 0:50–1:10

Use the calmer musical section to showcase a satisfying office-building time-lapse.

**Visual sequence:**

- Painting floors.
- Raising walls.
- Placing furniture.
- Switching between rooms.
- Snapping each new object into position on a musical beat.

#### **Scene 05 — Make It Yours**

**Approximate timing:** 1:10–1:30

Increase the energy as the music builds.

Showcase the application's customization features:

- Logo themes.
- Themed START buttons.
- Particle effects.
- Fixed backgrounds.
- Matched backgrounds.
- Moving backgrounds.

Synchronize each customization change with the music and progressively increase the editing pace toward the next musical drop.

#### **Scene 06 — Theme Blitz**

**Approximate timing:** 1:30–1:50

Make this the most visually energetic section of the trailer, beginning precisely on the musical drop.

**Visual sequence:**

- Showcase all 65 themes, including the 50 classic themes and 15 Agentopia Office themes.
- Display each theme's corresponding scene, particles, and stinger transition.
- Begin with one theme per bar.
- Accelerate to one theme per beat.
- Increase to one theme per half-beat during the final rush, where the music permits.
- Finish with a large grid displaying all 65 themes, synchronized with the section's final musical hit.

**On-screen text:**

- "65 themes"
- "65 stinger transitions"
- "Moving backgrounds"

#### **Scene 07 — Tagline Sequence**

**Approximate timing:** 1:50–2:00

Reveal three individual taglines, each synchronized with one of the music's three stop hits.

**On-screen text:**

1. "Pick your agents."
2. "Build your office."
3. "Watch them work."

#### **Scene 08 — End Card**

**Approximate timing:** 2:00–2:05

Reveal the final end card during the victory jingle.

**Visual elements:**

- Final Agentopia logo.
- Themed particle effects.
- Beat-synchronized blinking "PRESS START" text.
- A row of supported AI model logos.
- Download link.
- Release announcement.
- Trademark notice.

**On-screen text:**

- "AGENTOPIA"
- "Your AI Agent Office"
- "PRESS START"
- "Works with Claude, Codex, Gemini, DeepSeek and more"
- `[DOWNLOAD LINK]`
- `[RELEASE ANNOUNCEMENT]`
- "All product names and logos are trademarks of their respective owners."

Hold the final frame until the music fully concludes.

### **Phase 6 — Pre-Render Review**

Prepare and present the storyboard, model logos, beat map, major-hit frame list, and outstanding asset requirements specified in the success criteria.

For each major musical or visual event, document:

- Event name.
- Audio timestamp.
- Corresponding beat or musical accent.
- Exact video frame.

### **Phase 7 — Synchronization Testing and Quality Assurance**

- Render a preview containing a small beat marker in the corner.
- Flash the marker on every detected musical beat.
- Review the preview with its corresponding audio.
- Verify scene cuts, transitions, text animations, character selections, effects, and major visual hits against the beat map.
- Correct any synchronization discrepancy exceeding one frame.
- Remove the temporary beat marker before the final render.
- Verify visual consistency, pixel clarity, text readability, content accuracy, and audio balance.

### **Phase 8 — Final Rendering and Social Media Cuts**

Render the main 2:05 launch trailer after completing synchronization testing.

Create the following additional versions using the strongest moments from the main trailer:

**60-second promotional cut**

- Condense the main trailer into a shorter promotional sequence.
- Include the supported AI model lineup.
- Synchronize the visuals with its own music edit.

**15-second promotional cut**

- Select the most impactful moments from the main trailer.
- Include the supported AI model lineup.
- Synchronize the visuals with its own music edit.

Export all three deliverables according to the specified video format.

## **Open Questions**

- Which rendering framework should be used if both Remotion and HyperFrames are available?
- Which of the three chiptune tracks will be used?
- What is the complete, confirmed list of supported AI models?
- What is the final application download URL?
- What is the exact release announcement wording?
- If the selected track's actual duration differs from 2:05, should the main trailer follow the audio duration or retain the specified runtime?
- If the actual music does not provide enough beats to showcase all 65 themes within the proposed theme blitz section, may that section be extended?
- If the selected track does not contain three distinct stop hits or a victory jingle, which musical accents should replace them?