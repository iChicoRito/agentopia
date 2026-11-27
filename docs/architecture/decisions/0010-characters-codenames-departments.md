# 0010. A character per model, codenames, five departments, and agents that sit

- Status: accepted
- Date: 2026-11-26

## Context

`prompts/prompt-02.md` asks for UI, office and interaction polish. Before this decision:

- Every model was drawn as the Claude mascot.
- Names came from the harness: a folder name, a chat title, or a helper's task.
- The office was 10 loose areas on 18×14 tiles.
- Agents walked with 8 moves, so a grid-diagonal step moved the sprite straight across or up the screen while it showed a diagonal facing.
- Chairs and sofas did not block walking, and an agent at a seat drew over the seat.
- Monitors were baked into the desk art and never changed.

An earlier attempt (the sibling folder `Agentic Office-ui`) was rejected by the user. This one starts again from the M5 code.

This decision replaces three parts of ADR-0005: "one design for every harness", "A* (8 directions)", and the M3 ruling that chairs and sofas do not block, with a mascot at a seat drawn in front of it. The rest of ADR-0005 stands: art is code, the office reads only `AgentView`, and inferred states look inferred.

## Decision

### Characters

The character is chosen from the agent's model. The app is only a hint when the model is unknown (`characterFor` in `src/office/characters/identity.ts`).

| Model | Character |
|---|---|
| Claude | The existing mascot. It is never redrawn or recoloured, and its sheet stays byte for byte. |
| GPT and Codex | A purple terminal cloud. |
| DeepSeek | A blue whale. |
| Gemini | A blue and lavender sparkle. |
| Every other model | A shared robot in the agent's own colour. |

How the new characters are made:

- They are hand-drawn letter grids, drawn by code (`tools/pixel-art/characters.ts`) at the mascot's scale.
- They use the mascot's 2 px iso depth and own-ramp outline.
- They play the mascot's 21 animations in 4 drawn facings.
- Their colours are fixed and come from `references/pixe-agent-bots`.
- Each agent's own colour shows on its floor ring and name tag.

### Codenames

Every agent, helpers too, gets a random free name from the approved 50. The backend assigns it (`src-tauri/src/agents/codenames.rs`).

- The name stays for the session, also across an app restart.
- When all 50 names are in use, a numbered repeat (`Atlas 2`) is given.
- The harness's own name becomes `title`. It shows only as "Working on" in the details panel and as muted text in History.

### Five departments

The office is 24×18 tiles with five departments:

| Department | Area id | What happens there |
|---|---|---|
| Meeting room | `conference` | Planning, and handing work to helpers |
| Engineering | `engineering` | All computer work |
| Library | `research` | Web and docs research |
| Lounge | `lounge` | Idle and done |
| Reception | `entrance` | Arriving and leaving, by the door |

- Glass partitions with doorways separate the departments.
- The area ids stay the old ones, so saved layouts still load. Validation needs only these five areas.
- New tiles are only appended to the tileset, because layouts store tiles by position.

### Walking, sitting and layering

- **Walking:** 4 grid moves only (the 4 screen diagonals). A* tracks (tile, direction) with a tiny turn cost, so open floor gives L-shaped paths. Glass and sofa backs block single tile edges (`edges`).
- **Routes:** a route keeps off every seat except its goal.
- **Sitting:** a seated agent is lifted onto the cushion and draws between the seat and the seat's front part (a backrest or sofa arm on the viewer's side).
- **Ground decals:** rugs and mats are drawn under every agent.
- **Top layer:** indicators and chat bubbles are drawn above all furniture.

### Activities, screens and bubbles

- **Desk work:** computer work happens at the agent's desk. Its monitor shows the work as a separate animated overlay: code, reading, diff, terminal, tests, errors, thinking, or off.
- **Thinking:** `processing` stays where the agent is, except in the Lounge or Reception, where the agent walks to a desk.
- **Helpers:** a finished helper reports back where it is, then leaves.
- **Leaving:** everyone leaves by the door and fades out.
- **Chat bubbles** come only from real signals:
  - handoff: a new helper appeared;
  - done: a helper finished;
  - ask: an agent is waiting on its own helpers;
  - talk: an agent is messaging another agent.

  They hold no text, because the app never stores messages.

### Researching

Researching now means web and docs research. File searches count as reading (`src-tauri/src/events/classify.rs`).

## Consequences

- One agent can no longer be told from another by its body colour alone when both use the same model (two Claudes are both orange). The ring and the name tag carry the agent's colour.
- Names say nothing about the tool or model. The details panel shows the app and model.
- A replay seeds its manager with the stored codenames, so History, replay and the live office match.
- Layouts made for the M5 office still load. `src/office/fixtures/m5-office.tmj` pins this in a test.
- The palette grows from 136 to 168 colours, and the bundle grows by four small character sheets and a screen sheet.
- Old custom layouts keep their 8-way-era placements. Every point they had stays reachable with 4 moves, because a diagonal step needed both side tiles free.
