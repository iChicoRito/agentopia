# **Objective: Redesign Agent Character Sprites and Sub-Agent Variants**

## **Goal**

Improve how agent characters are represented within Agentopia by distinguishing primary agents from sub-agents. Primary agents should retain their model-specific character sprites, while sub-agents should use robot character sprites with variants determined by their assigned tasks, regardless of their underlying AI model.

## **Context**

The current character system automatically detects the AI model and assigns its corresponding character sprite, including:

- Claude
- Codex
- Gemini
- Default agent for general or unsupported models

Robot character sprites with multiple variants are already available in `src/assets/sprites/reference-robots`.

## **Success Criteria**

- Primary agents retain their existing model-specific character sprites.
- All sub-agents use robot character sprites regardless of their AI provider or model.
- Robot sprite variants are selected according to the sub-agent's assigned task or responsibility.
- The character system visually distinguishes primary agents from their sub-agents.

## **Tasks**

### **1. Primary Agent Character Assignment**

- Retain the existing model detection and character assignment system for primary agents.
- Continue using the corresponding model-specific sprites for Claude, Codex, Gemini, and other supported models.
- Use the default agent sprite for general or unsupported models.

### **2. Sub-Agent Character Assignment**

- Detect when a primary agent spawns or delegates work to sub-agents.
- Assign character sprites from `src/assets/sprites/reference-robots` to all spawned sub-agents.
- Make sub-agent character assignment independent of their AI provider or model.

**Example:** If Claude is the primary agent, it retains its Claude character sprite, while all sub-agents it spawns are represented by robot character sprites.

### **3. Task-Based Robot Variant Assignment**

- Explore and identify all available robot sprite variants within `src/assets/sprites/reference-robots`.
- Analyze how each variant could visually represent different sub-agent tasks or responsibilities.
- Recommend a mapping between the available robot variants and their corresponding sub-agent roles.
- Present the recommended mapping to the user for discussion and approval before finalizing the assignment system.
- Assign robot variants dynamically based on the tasks delegated to each sub-agent.

## **Open Questions**

- Which available robot sprite variants are most suitable for each type of sub-agent task?
- How should sub-agent tasks and responsibilities be categorized for sprite assignment?
- Which robot variant should be used when a sub-agent's assigned task cannot be categorized?