# **Objective: Agentopia — Launch Trailer Enhancement and Office Builder Showcase**

## **Goal**

Update the existing Agentopia launch trailer to improve its cinematic presentation, showcase a wider variety of office environments, and establish the Office Builder sandbox as the application's primary selling point.

Preserve the existing trailer's successful elements, including its beat map methodology, music synchronization, pixel-art aesthetic, stinger transitions, AI model selection screen, and end card.

- Introduce smooth, beat-synchronized camera movements throughout the trailer.
- Design and showcase at least 10 distinct, fully functional office layouts.
- Make the Office Builder demonstration the longest and most prominent section.
- Introduce frontier AI agents, other supported agents, and robot-based sub-agents through game-inspired character reveals.
- Redesign the agent selection screen, eliminate dead scenes, correct character animation and noclip issues, and enhance pixel-art visual effects.
- Showcase all 65 themes in a concise, progressively accelerating montage of complete title screens.
- Update both social media cuts to reflect these improvements.

## **Success Criteria**

### **Video Deliverables**


| Deliverable                   | Duration   |
| ----------------------------- | ---------- |
| Updated main launch trailer   | 2:27       |
| Updated social media cut      | 60 seconds |
| Updated short promotional cut | 15 seconds |


- Maintain beat synchronization and pixel-art visual quality using the updated beat map.
- Export all three videos as 1920 × 1080, 30 FPS, 16:9 MP4 files. The main trailer contains exactly 4,410 frames.
- Eliminate dead scenes, repetitive passive office shots, placeholder content, and visible character noclip or animation errors.
- Showcase both primary agents and robot-based sub-agents actively working, with authentic animation states.
- Present a consistent, game-inspired character selection layout and concise feature announcement stingers.
- Showcase all 65 complete title-screen themes with eased acceleration.
- Add the exact pixel-art subtitle "YOUR AI AGENTS OFFICE" beneath the Agentopia title on the end card.
- End the music and video together at 2:27 with a smooth reverb fade-out.
- Implement smooth, eased camera movements throughout the trailer.
- Replace repetitive default office footage with varied office environments.
- Showcase at least 10 newly designed, functional office layouts.
- Feature an authentic Office Builder demonstration from an empty room to a completed office.
- Include the Office Builder demonstration, multiple new offices, and the AI model lineup in both social media cuts.

### **Office Layout Deliverables**

- At least 10 unique office layouts saved in the application's native office format.
- A dedicated folder containing the new layouts.
- A screenshot of each layout running inside the actual application.
- A one-line description of each office.
- All layouts approved by the user before their inclusion in the trailer.

### **Pre-Render Deliverables**

Present the following before rendering the final videos:

- Screenshots and descriptions of the 10 new office layouts.
- Recorded Office Builder demonstration footage or a detailed recording shot list.
- Updated character introduction and agent selection screen designs.
- Updated storyboard containing one still per section, timestamps, on-screen text, and planned camera movements.
- Updated frame-accurate list of major musical and visual hits.
- Beat-marker preview with synchronized audio.

## **Constraints**

### **Existing Trailer Preservation**

Retain the following elements from the existing trailer:

- 2:27 runtime.
- Existing beat synchronization methodology; extend and update the beat map for the revised 2:27 runtime.
- Pixel-art visual identity.
- Stinger transitions.
- AI model selection concept, with the layout redesigned.
- Existing end-card composition, with the requested subtitle added and placeholders removed.

Adjust the existing sequence only where necessary to accommodate the requested enhancements and revised runtime.

### Music Editing and Final Duration

- Use the actual background music file at `src/assets/bgm/agentopia-trialer-bgm.mp3`.
- Use the first 2 minutes and 27 seconds of the track for the main trailer. Do not hard-cut the music at 2:27.
- Identify a suitable musical accent approaching the ending and apply a natural reverb tail with a gradual volume fade-out. Begin the effect early enough that the tail and fade finish within the 2:27 runtime.
- Preserve the original tempo and rhythm. Start the music on frame 0 without an offset.
- Analyze the actual audio and update the beat map, including beats, bars, musical section boundaries, major hits, and the revised ending. Calculate each event's nearest frame from its absolute audio timestamp rather than accumulating rounded frames per beat.
- Redistribute scene timings according to the revised beat map while keeping Office Builder the longest feature section and avoiding dead scenes.
- Synchronize the end-card animation with the musical ending. Audio and video must finish together at exactly 2:27 (4,410 frames at 30 FPS), with no abrupt cut, extra silence, black frames, or audio tail extending beyond the video.
- Keep sound effects balanced below the music. Avoid clipping, distorted reverb, and unnatural volume changes.

### Scene Pacing and Content Accuracy

- Eliminate dead scenes that simply observe agents working without meaningful visual progression. Every shot should introduce an action, feature, character, visual change, or purposeful transition.
- Maintain game-trailer energy without sacrificing readability of important features. Camera movement alone is not a substitute for meaningful activity.
- Remove all placeholder text, graphics, dummy links, release announcements, and temporary assets from the final videos. Request authentic missing information when necessary rather than inventing it.
- Use existing app assets and actual feature names. Original pixel-art particles and VFX may be created if suitable effects cannot be found; this exception does not permit fabricated app assets or features.
- Use actual robot sprite sheets for sub-agents, and match primary agents' and sub-agents' real walking, working, orientation, and animation states. Correct collision, seating, occlusion, depth sorting, and noclip errors in the trailer.

### **Camera Movement**

- All camera movements must use easing, with gradual acceleration, smooth movement, and gradual deceleration.
- Avoid linear starts and stops, abrupt movements, jitter, and unnecessary camera shake.
- Allow slight overshoot only for punch-ins on major musical hits.
- Maintain consistent camera movement direction across cuts and stinger transitions where possible.
- Start and settle camera movements on musical beats.
- Align larger movements with complete musical bars or phrases.
- Keep screen shake as a separate effect layered over the camera movement.
- Ensure camera position and zoom are deterministic and depend exclusively on the current frame number.

### **Pixel-Art Rendering**

- Use nearest-neighbour scaling.
- Snap camera positions to whole screen pixels to prevent shimmering.
- Settle on integer zoom levels when the camera comes to rest.
- Preserve sharp pixel edges throughout camera movements.
- Keep titles, taglines, and general callouts fixed relative to the screen.
- Allow object-specific labels to move with their associated objects in the office.

### **Office Layout Design**

- Use only existing application assets, including floors, walls, furniture, desks, computers, plants, and decorations.
- Do not create new artwork or use placeholder assets.
- Ensure every layout is compatible with the application's native office format.
- Maintain accessible desks and unobstructed agent walking paths.
- Prevent overlapping, floating, or incorrectly positioned objects.
- Design layouts suitable for presentation in a 16:9 composition.
- Do not modify the application's default office or built-in presets without user approval.
- If a proposed layout requires unavailable assets, select a different design.

### **Office Builder Demonstration**

- Use authentic screen footage captured from the actual application.
- Do not simulate Office Builder interactions through fabricated animations or mockups.
- Showcase only existing tools, features, and interactions.
- Use the application's actual terminology for all feature labels.
- Request clarification when a feature's availability cannot be verified.
- Record at full 1080p resolution with a clearly visible cursor.
- Use eased speed ramps rather than abrupt playback speed changes.
- Synchronize object placement and key actions with the existing beat map.

## **Context**

### **Existing Trailer**

The current Agentopia trailer already contains:

- Beat-synchronized music and visual effects.
- Pixel-art environments and animations.
- AI model selection sequence.
- Office and agent activity demonstrations.
- Customization showcase.
- Theme blitz.
- Stinger transitions.
- Promotional taglines and end card.

However, the current trailer repeatedly uses the same default office, lacks sufficient smooth camera movement, and does not give the Office Builder sandbox enough prominence. Other issues include passive office shots, insufficient sub-agent representation, inconsistent agent selection layout, limited character introductions and VFX, character animation and noclip errors, fragmented theme showcases, and placeholders.

### **Office Builder**

The Office Builder is Agentopia's most important feature. The updated trailer should demonstrate its capabilities through a complete, authentic office-building workflow rather than treating it as a secondary customization feature.

### **Existing Resources**

- Current Agentopia trailer and its production files.
- Existing audio track (`src/assets/bgm/agentopia-trialer-bgm.mp3`) and beat map.
- Existing model-specific agent characters, robot sub-agent sprite sheets, and animation states.
- Application's native office layout format.
- Existing office assets and furniture.
- Application UI and Office Builder tools.
- Existing logo themes, particles, START buttons, backgrounds, and stinger transitions.

## **Tasks**

### **Phase 1 — Existing Trailer and Application Review**

- Review the current trailer, storyboard, beat map, and animation implementation.
- Identify all scenes that repeatedly use the default office.
- Identify opportunities for camera movement and improved transitions.
- Identify dead scenes, remaining placeholders, and character animation or noclip errors.
- Inspect the supported agent lineup, existing robot sub-agent sprite sheets, animation states, actual navigation and task behavior, selection screen, and available pixel-art effects.
- Inspect the Office Builder's available tools, interactions, and supported assets.
- Determine the application's native office layout format.
- Verify whether the application can be launched, controlled, and recorded directly.

### **Phase 2 — Design and Build New Office Layouts**

Design at least 10 distinct office environments using the application's existing assets.

Each office should have a recognizable identity through differences in:

- Purpose.
- Room size.
- Furniture arrangement.
- Spatial organization.
- Visual atmosphere.
- Occupancy and activity.

Include a variety of environments ranging from small, cozy offices to large, busy workspaces.

For each layout:

1. Build the office using the application's native office format.
2. Arrange floors, walls, desks, computers, furniture, plants, and decorations.
3. Verify desk accessibility and agent navigation.
4. Check object placement, alignment, and collisions.
5. Load the layout inside the actual application.
6. Verify that primary agents and robot-based sub-agents can navigate and work correctly.
7. Capture a screenshot suitable for a 16:9 presentation.
8. Provide a one-line description.

Save all new layouts in a dedicated folder without modifying existing defaults or built-in presets.

Present the layouts for user approval before incorporating them into the trailer.

### Phase 3 — Character Introduction and Agent Selection Redesign

- Introduce Claude, Codex / OpenAI, Gemini, DeepSeek, other supported agents, and robot-based sub-agents as characters in a classic game-style roster.
- Use actual supported model names, existing character sprites, and the app's robot sprite sheets. Do not imply fictional support or partnerships.
- Redesign "SELECT YOUR AGENTS" with consistent card sizes, sprite scale, typography, spacing, alignment, selection borders, and P1 cursor placement.
- Create individual character reveals, selection highlights, pixel-art effects, and entrances synchronized to the beat map. Preserve beat-synced P1 cursor jumps and selection hits.
- Distinguish robot sub-agents from primary agents while keeping the roster visually consistent. Show both categories entering offices and performing actual work.

### Phase 4 — Character Animation and Noclip Corrections

- Compare trailer animations to the application's actual walking, working, sitting, standing, and other supported states.
- Use correct sprite frames, facing directions, movement speeds, paths, and state transitions. Avoid sliding or movement without matching walking animations.
- Fix characters passing through walls, desks, furniture, or other solid objects, as well as incorrect seating, floating, overlap, isometric depth sorting, and occlusion.
- Review problematic shots frame by frame and ensure both primary agents and robot sub-agents behave as they do in the real app.

### Phase 5 — Pixel-Art VFX and Feature Announcement Stingers

- Add pixel-art particles and effects for character introductions, selections, agent deployment, office activation, logo hits, object placement, theme changes, and transitions.
- Reuse suitable effects or create original pixel-art bursts, sparks, dust, flashes, or wipes if needed. Keep them crisp, frame-driven, beat-synchronized, and clear of important UI.
- Add short, simple game-inspired title stingers such as "FEATURING OFFICE BUILDER" and "YOUR AGENT IS READY". Use actual app terminology, readable pixel typography, quick entrance and exit animations, and beat-synced hits.
- Preserve existing themed stingers and use the new announcement stingers to maintain momentum rather than introduce pauses.

### **Phase 6 — Camera Movement Implementation**

Implement a frame-driven camera system that supports the following movement types:


| Camera Movement              | Intended Application                |
| ---------------------------- | ----------------------------------- |
| Slow push-in                 | Cold open and establishing shots    |
| Horizontal or diagonal glide | Isometric office showcases          |
| Pull-back                    | Full-room reveals                   |
| Focused zoom                 | UI panels and Office Builder tools  |
| Quick punch-in               | Major musical hits                  |
| Continuous glide             | Connected shots and office montages |


#### **Camera Animation Behavior**

- Apply smooth easing to camera position and zoom.
- Maintain natural acceleration and deceleration.
- Use controlled overshoot for major punch-ins only.
- Preserve movement continuity across cuts and stingers where possible.
- Layer screen shake independently from camera movement.
- Keep screen-space text independent from the camera transform.
- Attach object-specific labels to their corresponding office objects.

#### **Beat Synchronization**


| Musical Event      | Camera Behavior                             |
| ------------------ | ------------------------------------------- |
| Individual beat    | Movement start or settlement                |
| Full bar           | Controlled camera movement                  |
| Musical phrase     | Extended glide or reveal                    |
| Major musical hit  | Quick punch-in                              |
| Stinger transition | Continued movement direction where possible |


Ensure all camera movements remain deterministic and preserve pixel-art clarity.

### **Phase 7 — Record the Office Builder Demonstration**

Select one of the newly created office layouts as the target design for the Office Builder demonstration.

Capture the complete construction process from an empty room to a finished office.

#### **Demonstration Sequence**

1. Set up the empty room.
2. Paint the floor.
3. Place walls.
4. Position desks and computers.
5. Add furniture.
6. Place plants and decorative objects.
7. Move and adjust existing objects.
8. Switch between rooms, if supported.
9. Complete the office layout.
10. Introduce primary agents and robot-based sub-agents and show them beginning work.

#### **Footage Acquisition**

If the application can be controlled and recorded directly:

- Record the entire workflow inside the actual application.
- Capture footage at 1920 × 1080 resolution.
- Keep the cursor clearly visible.
- Capture the actual tools, panels, and placement interactions.

If direct recording is unavailable:

- Prepare a concise recording shot list for the user.
- Specify the exact interactions, framing, and recording resolution required for each shot.

#### **Footage Editing**

- Convert the recording into a speed-ramped time-lapse.
- Accelerate repetitive construction steps.
- Slow down important interactions to a readable speed.
- Apply smooth easing between playback speed changes.
- Synchronize object placement with musical beats.
- Zoom toward the cursor and relevant tool panels during item selection.
- Pull back to reveal the office as it develops.
- Remove inactive waiting periods and add appropriate pixel-art effects to key construction actions.

Use short, punchy feature labels based on the application's actual terminology, such as:

- "Office Builder"
- "Paint"
- "Place"
- "Build your own office"

### **Phase 8 — Updated Storyboard and Trailer Production**

The following table gives the previous 2:05 storyboard as a structural reference, not final timestamps. Re-time all sections to the updated 2:27 beat map, using the actual musical section boundaries. Preserve their order, keep Office Builder the longest section, shorten the theme montage as much as possible, and allocate the remaining time to meaningful character reveals and application demonstrations. The end card must conclude at 2:27. The exact updated timestamps and frame numbers must be documented in the revised storyboard and major-hit list.


| Scene               | Previous timing (reference only) | Previous duration |
| ------------------- | -------------------------------- | ----------------- |
| Cold Open           | 0:00–0:10                        | 10s               |
| Offices Come Alive  | 0:10–0:25                        | 15s               |
| Choose Your Players | 0:25–0:45                        | 20s               |
| Office Builder      | 0:45–1:15                        | 30s               |
| Make It Yours       | 1:15–1:30                        | 15s               |
| Theme Blitz         | 1:30–1:50                        | 20s               |
| Tagline Sequence    | 1:50–2:00                        | 10s               |
| End Card            | 2:00–2:05                        | 5s                |


#### **Scene 01 — Cold Open**

**Previous timing (reference only):** 0:00–0:10

Preserve the existing cold open, including its CRT sequence, opening text, logo reveal, and START button interaction.

**Camera enhancements:**

- Introduce a slow, eased push-in toward the CRT.
- Synchronize the camera movement with the opening beats.
- Preserve existing logo reveal effects and musical hits.

#### **Scene 02 — The Offices Come Alive**

**Previous timing (reference only):** 0:10–0:25

Replace the repetitive default office footage with four or five newly designed office environments.

**Visual sequence:**

- Reveal different office layouts through quick, eased camera glides.
- Show each office lighting up.
- Introduce primary agents and robot-based sub-agents entering their respective workspaces.
- Show agents beginning work at their desks, using authentic movement and animation states. Avoid passive or repetitive shots.
- Maintain visual continuity between office transitions.

Each office should demonstrate a different layout, atmosphere, and arrangement.

#### **Scene 03 — Choose Your Players**

**Previous timing (reference only):** 0:25–0:45

**AI Model Selection — 0:25–0:35**

Redesign the existing "SELECT YOUR AGENTS" sequence as specified in Phase 3. Introduce model characters and robot-based sub-agents with game-style reveals, consistent roster layout, beat-synchronized selection animations, and pixel-art effects. Transition into agent deployment using a short title stinger such as "YOUR AGENT IS READY".

**Agents at Work — 0:35–0:45**

Show primary agents and robot-based sub-agents working across different newly designed offices, with accurate sprite movement and meaningful activity rather than passive office shots.

Include eased camera movements and focused zooms into the existing:

- Agents panel.
- Activity feed.
- History.

Ensure each office shot features a different environment rather than repeatedly returning to the default office.

#### **Scene 04 — Office Builder: Main Feature**

**Previous timing (reference only):** 0:45–1:15

Establish the Office Builder as the longest and most prominent section of the trailer.

Align this section with the music's lighter middle section and subsequent build-up. Open with a brief game-inspired "FEATURING OFFICE BUILDER" stinger.

**Part A — Real Office Construction**

**Previous timing (reference only):** 0:45–1:05

Show authentic Office Builder footage of one of the newly designed layouts being constructed from an empty room.

**Visual sequence:**

- Room setup.
- Floor painting.
- Wall placement.
- Desk and computer placement.
- Furniture arrangement.
- Decoration placement.
- Object movement and adjustments.
- Room switching, where supported.
- Completed office reveal.
- Primary agents and robot-based sub-agents entering and beginning work.

Use eased speed ramps, beat-synchronized placements, focused UI zooms, and gradual pull-backs to showcase the construction process.

**Part B — Office Showcase Montage**

**Previous timing (reference only):** 1:05–1:15

Showcase all 10 approved office layouts in a fast-paced montage.

- Begin with one office per musical bar.
- Accelerate to one office per beat.
- Apply an eased camera glide within each office.
- Show primary agents and robot-based sub-agents working inside the completed environments, with a meaningful change in each shot.

**On-screen text:**

"All built in Office Builder"

#### **Scene 05 — Make It Yours**

**Previous timing (reference only):** 1:15–1:30

Combine the customization introduction and theme blitz into one concise, cohesive theme showcase. Do not create separate segments for logos, buttons, particles, or backgrounds. Show complete title-screen compositions, including the themed Agentopia title, START button, particles, and fixed, matched, or moving background as applicable.

#### **Scene 06 — Theme Blitz**

**Previous timing (reference only):** 1:30–1:50

- Showcase all 65 themes (50 classic and 15 Agentopia Office themes) as complete title-screen compositions.
- Begin at normal speed for the first few seconds, then progressively accelerate theme switching with easing. Show the full collection as quickly as possible without abandoning beat synchronization.
- Use beat subdivisions where appropriate. Keep transitions aligned with the actual beat map and maintain the musical drop.
- Use concise callouts such as "65 themes", "65 stinger transitions", and "moving backgrounds" where appropriate.
- Finish with the complete theme collection reveal on a musical hit. Use any freed time for meaningful trailer content, not extra static shots.

#### **Scene 07 — Tagline Sequence**

**Previous timing (reference only):** 1:50–2:00

Preserve the three existing taglines and their synchronization with the musical stop hits.

Display each tagline over a different newly designed office environment.


| Tagline              | Visual Treatment          |
| -------------------- | ------------------------- |
| "Pick your agents."  | First office environment  |
| "Build your office." | Second office environment |
| "Watch them work."   | Third office environment  |


Keep all tagline text fixed relative to the screen while the office environment moves independently.

#### **Scene 08 — End Card**

**Timing:** Final section of the revised beat map, ending at 2:27.

Preserve the existing end-card composition, visual elements, supported AI model lineup, and animation style. Add the exact subtitle **YOUR AI AGENTS OFFICE** directly beneath the Agentopia title using matching pixel-art typography, with clear alignment and spacing.

Remove all placeholders. Retain authentic release/download information if available and request missing details if necessary. Preserve the trademark notice. Synchronize the end card with the final musical accent and reverb fade-out, holding the final composition until audio and video end together at 2:27.

### **Phase 9 — Update Social Media Cuts**

Update both existing promotional cuts to reflect the enhanced main trailer.

#### **60-Second Promotional Cut**

Include:

- AI model lineup.
- Authentic Office Builder demonstration.
- Multiple newly designed office environments.
- Smooth camera movements.
- Beat-synchronized transitions and visual effects.

#### **15-Second Promotional Cut**

Prioritize the strongest visual moments while retaining:

- AI model lineup.
- Office Builder interactions.
- Multiple new office layouts.
- Beat-synchronized camera movements and transitions.

Synchronize each promotional cut with its respective music edit. Include robot sub-agents, meaningful character reveals, and the updated end card in both; avoid dead scenes and placeholders.

### **Phase 10 — Pre-Render Review**

Prepare and present the following materials for user review:

#### **Office Layout Review**

- Screenshots of all 10 newly designed offices running inside the application.
- One-line description of each layout.
- Confirmation that each layout is functional and compatible with the native office format.

#### Character and Selection Screen Review

- Updated roster layout, character introduction designs, and primary-agent and robot sub-agent representations.
- Sample character reveal animations and effects using authentic app assets.

#### **Office Builder Footage Review**

- Recorded construction footage, if direct recording is available.
- Detailed recording shot list, if user-provided footage is required.

#### **Updated Storyboard**

For each section, provide:

- Representative still image.
- Section timing.
- On-screen text.
- Planned camera movement.
- Character activity, feature announcement stingers, VFX, and intended visual progression.

#### **Updated Musical Hit Map**

Document the exact frame number of each major musical and visual event, including:

- Logo reveal.
- Character reveals, selections, and deployment.
- Feature announcement stingers.
- Major camera punch-ins.
- Key Office Builder interactions.
- Office montage transitions.
- Theme blitz drop and acceleration stages.
- Three tagline reveals.
- End-card reveal and final reverb/fade-out timing.

### **Phase 11 — Synchronization Testing and Final Rendering**

- Render an updated preview containing a temporary beat marker.
- Review the preview alongside the actual audio.
- Verify camera movement timing against the existing beat map.
- Check synchronization of Office Builder placements, scene cuts, speed ramps, stingers, and visual effects.
- Verify camera easing, movement continuity, and pixel-art clarity.
- Check that titles and callouts remain correctly positioned.
- Correct synchronization discrepancies exceeding one frame.
- Remove the temporary beat marker before rendering the final versions.
- Verify that no dead scenes, placeholders, or character noclip and animation errors remain. Confirm that primary agents and robot sub-agents are represented accurately.
- Verify the consistent selection layout, pixel-art VFX, feature announcement stingers, and complete 65-theme montage with eased acceleration.
- Confirm that all ten approved offices appear and Office Builder remains the longest feature section.
- Verify the exact end-card subtitle and smooth reverb fade-out. Confirm that the main video and audio end at 2:27, with no abrupt cut or excess silence.
- Render the updated 2:27 main trailer, 60-second cut, and 15-second cut after the required review and approval. Export all as 1920 × 1080, 30 FPS, 16:9 MP4 files.

## **Open Questions**

- Can the application be launched, controlled, and recorded directly, or must the user provide Office Builder footage?
- Which Office Builder tools, interactions, and room-switching capabilities are currently implemented?
- Which of the approved new office layouts should be used for the Office Builder construction demonstration?
- What authentic download URL or release information is needed to replace remaining placeholders?