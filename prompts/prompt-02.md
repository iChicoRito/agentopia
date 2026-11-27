# **Objective: Agentic Office UI and Interaction Improvements**

## **Goal**

Improve the overall user interface, office environment, agent animations, and interactions within the Agentic Office. Ensure that agents visually adapt to their surroundings, perform activities based on their actual states, and interact naturally with office elements while maintaining a consistent pixel-art design.

## **Success Criteria**

- Agents interact naturally with furniture and environmental elements without clipping or unintended overlapping.
- Agent movements, directional sprites, animations, and activities accurately represent their current states.
- The office layout is organized into departments with properly positioned furniture and workspaces.
- Agents maintain consistent visual identities, names, and assigned colors throughout their sessions.
- Claude keeps its existing mascot. Codex, DeepSeek, and Gemini have distinct mascots, and other or unidentified models use the Custom Agent mascot.
- The office supports agent communication and zoom controls.
- Application terminology is user-friendly without losing the meaning of the original information.

## **Constraints**

- Focus exclusively on UI, visual presentation, animations, and interactions.
- Maintain visual and behavioral consistency throughout the application.
- Keep the existing Claude pixel-art character unchanged. Match its scale and the office's isometric perspective when adding new characters.
- Agent names must remain independent of their actual AI provider, model, coding harness, or original creation name.
- Preserve the accuracy of displayed information when simplifying technical terminology.

## **Context**

The current office environment has several UI and interaction issues, including:

- Agent sprites clipping through furniture and environmental elements.
- Improper sprite positioning when interacting with chairs.
- Inconsistent directional sprites during movement.
- Disorganized office layout with overlapping elements.
- Agent activities that do not accurately represent their current states.
- Excessively technical terminology throughout the application.

## **Tasks**

### **1. Agent and Environment Interaction**

- Ensure every agent adapts naturally to its surrounding environment.
- Resolve clipping, incorrect layering, and unintended overlap between agents, furniture, and environmental elements.
- Adjust sprite positioning and animations when agents interact with furniture.
- Ensure agents appear properly seated when occupying chairs or sofas.

### **2. Directional Sprites and Animations**

- Ensure agent sprite sheets support all applicable movement directions.
- Display the appropriate sprite angle based on the agent's walking direction.
- Maintain consistent animations, perspectives, proportions, and positioning across all directions.
- Ensure animations correspond to the agent's current activity.

### **3. Office Layout and Department Organization**

- Reorganize the entire office into clearly defined departments.
- Improve the positioning and arrangement of furniture, workstations, meeting areas, and relaxation areas.
- Resolve overlapping office elements.
- Maintain a consistent isometric perspective throughout the environment.

### **4. State-Based Agent Activities**

Ensure agents perform visual activities according to their actual operational states.


| Agent State        | Location                   | Visual Behavior                                                                   |
| ------------------ | -------------------------- | --------------------------------------------------------------------------------- |
| Planning           | Meeting table              | Participates in planning activities.                                              |
| Writing            | Computer workstation       | Works at the computer with coding-related screen visuals.                         |
| Executing commands | Computer workstation       | Uses the computer with a dark screen displaying code or command-related elements. |
| Walking            | Office pathways            | Displays the appropriate directional walking animation.                           |
| Idle               | Sofa or relaxation area    | Remains visible while sitting and resting.                                        |
| Inactive           | Outside the visible office | Disappears from the office environment.                                           |


- Ensure workstation screens visually reflect active work.
- Display dark computer screens containing code and coding-related elements when agents are working.
- Ensure agents remain visible while idle and disappear only when they are no longer active.
- Keep visual activities synchronized with actual agent states.

### **5. Agent Communication**

- Add small chat bubbles above agents to visually represent communication with one another.
- Ensure chat bubbles remain consistent with the existing pixel-art environment.
- Represent agent-to-agent interactions visually.

### **6. Office Navigation**

- Implement zoom-in functionality.
- Implement zoom-out functionality.
- Maintain consistent rendering and positioning of office elements at different zoom levels.

### **7. User-Friendly Terminology**

- Review all technical terminology displayed throughout the application.
- Replace unnecessarily technical labels, descriptions, and status indicators with user-friendly alternatives.
- Preserve the original meaning and accuracy of the information.
- Maintain consistent terminology across the entire application.

### **8. Agent Naming and Visual Identity**

Replace actual agent creation names with predefined, memorable, provider-independent codenames.

Each agent must:

- Receive a name from the approved list of 50 codenames.
- Use the pixel-art character assigned to its detected model or provider.
- Receive an assigned color to distinguish it from other agents.
- Retain its assigned name, color, and visual identity throughout its session.

#### **Pixel-Art Characters**

Assign characters automatically based on the detected model or provider. Use the coding harness as a hint only when the model and provider are unknown.

| Detected model or provider | Character |
| --- | --- |
| Claude | Existing Claude mascot. Do not redraw, replace, or recolor it. |
| GPT / Codex | Purple pixel-art terminal cloud. |
| DeepSeek | Blue pixel-art whale. |
| Gemini | Blue and lavender pixel-art sparkle. |
| Other or unidentified models | Custom Agent: a shared pixel-art robot with a color assigned per agent. |

Use the Custom Agent robot for any model without a dedicated character, including Qwen, Kimi, GLM, MiniMax, Llama, and Mistral. Keep its assigned color stable for the session. Give new characters the directional sprites and activity animations described above.

Use these screenshots as visual references:

- references/pixe-agent-bots (1).png
- references/pixe-agent-bots (2).png

#### **Approved Agent Names**


| #   | Agent Name | #   | Agent Name |
| --- | ---------- | --- | ---------- |
| 01  | Atlas      | 26  | Echo       |
| 02  | Nova       | 27  | Flux       |
| 03  | Orion      | 28  | Neon       |
| 04  | Nexus      | 29  | Vortex     |
| 05  | Astra      | 30  | Zenith     |
| 06  | Cipher     | 31  | Comet      |
| 07  | Axiom      | 32  | Frost      |
| 08  | Vega       | 33  | Ember      |
| 09  | Helix      | 34  | Blaze      |
| 10  | Titan      | 35  | Prism      |
| 11  | Apollo     | 36  | Quartz     |
| 12  | Odin       | 37  | Onyx       |
| 13  | Loki       | 38  | Obsidian   |
| 14  | Athena     | 39  | Cobalt     |
| 15  | Hermes     | 40  | Indigo     |
| 16  | Iris       | 41  | Rune       |
| 17  | Argo       | 42  | Sage       |
| 18  | Cosmo      | 43  | Scout      |
| 19  | Sirius     | 44  | Ghost      |
| 20  | Lyra       | 45  | Shade      |
| 21  | Sol        | 46  | Phantom    |
| 22  | Luna       | 47  | Zero       |
| 23  | Eclipse    | 48  | Alpha      |
| 24  | Pulse      | 49  | Sigma      |
| 25  | Orbit      | 50  | Omega      |


## **Open Questions**

- Which specific departments should be included in the reorganized office?
- How should codenames and colors be assigned to newly created agents?
- How should agent naming be handled when all 50 codenames are occupied?
- Should communication bubbles display actual agent-to-agent messages or simplified representations of their communication?
- Which existing operational states determine whether an agent is idle or inactive?
