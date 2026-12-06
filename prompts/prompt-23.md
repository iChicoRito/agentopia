![](orca-paste-1796527375753-1371553b-a873-40ca-83c5-2b91a5505d2f.png)

# Objective: Trailer v2: cut from 2:27 to 1:28 and rework the scenes

## Goal

Make a shorter v2 of the Agentopia trailer that runs to the new 1:28 background track. Keep the original scene order. Remove, compress or rework scenes to fit the new length.

## Success Criteria

- A backup of the current trailer exists before any change is made.
- The trailer runs 1:28 and uses `src/assets/bgm/agentopia-trialer-bgm-v2.mp3` as its background music.
- Scene timing matches the new track, including where the music changes at about 0:55.
- Every scene change in the Tasks section is done.

## Constraints

- Back up the current trailer before making any changes.
- Scene order stays the same as in the original. Change only what is listed below.
- The new track has the same beat as the original. Around 0:55 it changes, because the track was extended at that point.
- The agent-select scene has no "VS" element. It is not a fighting game.

## Context

- The current trailer runs 2:27. The new version is about 1 minute shorter, so the scene timing changes a lot.
- The reference image for the agent-select layout is a "Character Select" screen. It has character portrait cards in a left column and a right column, a name label under each card and a "START" button. Its "VS" element is not used.
- The latest artifact ([https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU](https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU)) has a title version with the subtitle "YOUR AI AGENT OFFICE" under "Agentopia".

## Tasks

### Setup

1. Back up the current trailer.
2. Replace the background music with the v2 track (1:28) and retime the scenes to it.

### Intro

3. **Command scene:** When the command runs, show real code output. Align it to the left, the way a terminal or shell prints, not centered.
4. **Title screen:** After the command scene, show the title and the Start button in the gold theme. Fire a big burst of particles when the title and button appear.
5. **Title subtitle:** Add "YOUR AI AGENT OFFICE" below the Agentopia title, positioned between the "g" and the "p", as in the latest artifact.

### Main scenes

6. **Office and working agents (originally 0:10–0:30):** Shorten this scene and make it livelier. The original uses a single camera move. Keep the office centered and use several camera zooms in and out across the office.
7. **Select-your-agent scene:** Change the layout to match the reference image, without the "VS". Use left and right selection columns that move up or down like a carousel. Introduce each model with its sub-agents and name, as in the reference.
8. **GUI scene (around 0:43):** Remove the scene showing the agents, activity and history GUI.
9. **Office builder:** Give it less screen time. During the first building scene, zoom out while it builds to show the tiles.
10. **Idle office scene after the builder:** Remove it. In this scene the office is shown and nothing happens.
11. **Theme showcase:** Show at least 15 themes instead of all 65, then show "50+ more themes" while zooming out over the tiles, as in the office-builder scene.
12. **"Pick your agents, build your office" scene:** Remove it.

### Outro

13. Remove the "Works with Claude, etc." section.
14. Replace the gradient background with a moving background scene that matches.
15. Before the final shot, add a very fast flicker through all the scenes, about 0.2 seconds each. Each scene keeps its own particles.
16. End on the gold theme as the closing shot, with the title and buttons.

## Open Questions

- Where should the backup go, and how should it be named?
- Which scene or transition should land on the music change at about 0:55?
- Is "0.2 seconds at least" in the outro flicker the time per scene, or the minimum time per scene?
- Outro background: what does "moving matched" mean? Should the background match the gold theme, or match the scenes shown in the flicker?
- Agent select: which models and sub-agents should be shown, and in what order? What, if anything, goes in the center space where the reference has "VS"?
- Theme showcase: which 15 themes should be shown?
- Is the Start button on the intro title screen the same as the "title and buttons" in the outro, or a different element?