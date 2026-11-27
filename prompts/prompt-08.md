# Objective: Agentopia – Customizable Office Sandbox

## Role

Act as the primary orchestrator using Claude Code inside Orca, coordinating multiple independent OpenCode worker sessions and their native subagents to explore, plan, implement, and validate the office customization system.

## Goal

Develop a gamified office customization sandbox where users have the freedom to create, design, personalize, and manage their own virtual offices.

The experience should be inspired by Kairosoft's pixel-art management simulation games, particularly their construction, customization, tile-based building, and interactive asset placement mechanics.

## Success Criteria

- Users can create offices with customizable dimensions and office types.
- Users can freely customize office walls, floors, furniture, and other available assets.
- Asset placement follows a tile-based system that accounts for each asset's dimensions.
- Users receive clear visual feedback when placing, rotating, or repositioning assets.
- Users can name, save, and load their customized offices.
- The sandbox provides an intuitive, responsive, and game-like customization experience.
- All implemented features are validated through coordinated multi-agent review and testing.

## Constraints

- The primary focus is office customization and sandbox mechanics.
- The asset side panel must be part of the sandbox interface, not the application's existing GUI sidebar.
- Asset placement must follow tile-based positioning and validation.
- Customization should prioritize user freedom and intuitive, game-like interactions.
- Avoid redundant implementations and conflicting file modifications across agents.

## Context

### Gameplay and Interaction Reference

Use **Kairosoft games** as the primary reference for the sandbox experience, particularly their:

- Pixel-art environments.
- Tile-based construction mechanics.
- Interactive furniture and asset placement.
- Placement previews and visual feedback.
- Office and facility customization.
- Gamified building and management interactions.

The intended experience is a customizable virtual office sandbox rather than a static office visualization, allowing users to actively build, modify, personalize, and manage their own office environments.

## Tasks

### 1. Sidebar Navigation

- Rename the existing **Office** menu to **Agentopia**.
- Add a new menu named **My Office**.
- Make **My Office** the dedicated workspace for office creation and sandbox customization.

### 2. Office Creation and Customization

- Allow users to create their own virtual offices.
- Allow users to select their preferred office dimensions and office type.
- Provide customization tools for:
  - Walls
  - Floors
  - Furniture
  - Other available office assets
- Implement painting and brush mechanics that allow users to change the appearance of walls, floors, and applicable assets.
- Give users the freedom to design and arrange their offices according to their preferences.

### 3. Asset Library and In-Game Side Panel

- Create a dedicated in-game asset side panel, separate from the application's existing GUI sidebar.
- Display all available assets within the system.
- Organize assets into appropriate categories, such as:
  - Walls
  - Floors
  - Furniture
  - Other available asset categories
- Allow users to select an asset directly from the panel and place it within their office.

### 4. Tile-Based Placement System

- Implement a tile-based grid for office construction and asset placement.
- Assign each asset an appropriate tile footprint based on its actual dimensions.
  - Small assets may occupy a single tile (1×1).
  - Larger assets may occupy multiple tiles (1×2, 2×2, etc.).
- Allow users to select an asset and click on their desired location to place it.
- Ensure that placement and rotation respect the asset's tile footprint, occupied tiles, and office boundaries.
- Prevent invalid placements and unintended overlapping between assets.

### 5. Placement Preview and Controls

Provide an interactive placement preview before confirming an asset's position.

- **Green indicator:** The selected placement location is valid.
- **Red indicator:** The selected placement location is invalid.
- **Check (✓):** Confirm asset placement.
- **Cancel (✕):** Cancel the current placement.
- **Rotation:** Change the asset's orientation before confirming placement.

Display the placement indicators beneath the selected asset, covering its corresponding tile footprint.

### 6. Existing Asset Manipulation

- Allow users to right-click an already placed asset to access its editing controls.
- Support the following actions:
  - Reposition the asset.
  - Rotate the asset.
  - Confirm placement changes.
  - Cancel placement changes.
- Apply the same tile-based placement validation and visual indicators when modifying existing assets.

### 7. Office Management and Persistence

- Allow users to assign custom names to their offices.
- Allow users to save their customized offices.
- Allow users to load previously saved offices.
- Preserve the following information when saving and loading:
  - Office name
  - Office dimensions
  - Office type
  - Office layout
  - Wall and floor appearance
  - Asset positions
  - Asset orientations
  - Asset customizations

---

# Multi-Agent Orchestration

## Task Configuration

- **Objective:** Implement the Agentopia customizable office sandbox according to the requirements above.
- **Mode:** Exploration, Planning, Implementation, Review, and Testing.
- **OpenCode sessions:** [Number of independent sessions]
- **Subagents per session:** [Number of native subagents]
- **Working directory:** Current project.

## Model Configuration

- **Primary orchestrator:** Claude Code
- **Worker harness:** OpenCode
- **Provider:** CommandCode
- **Model:** `deepseek/deepseek-v4.1-flash`

Apply the same provider and model configuration to all OpenCode workers and their native subagents.

## Orca Workspace Layout

- **Tab 1 — Claude Code:** Single terminal dedicated to the primary orchestrator.
- **Tab 2 — OpenCode Workers:** All independent OpenCode sessions arranged in an equally sized grid based on the specified session count.
- Each OpenCode session must independently manage its assigned native subagents.
- Maintain exactly two Orca tabs within the same workspace.

## Orchestration Instructions

Before beginning, read and follow the Orca skills:

- `orca skills get orca-cli`
- `orca skills get orchestration --full`

Claude Code must act as the primary orchestrator rather than performing all implementation tasks independently.

- Analyze the complete objective and distribute responsibilities among OpenCode workers and their subagents.
- Assign distinct responsibilities based on the requirements, existing architecture, and task dependencies.
- Execute independent tasks concurrently.
- Establish bidirectional communication between Claude Code and all OpenCode workers.
- Enable direct communication between OpenCode workers.
- Require each worker to coordinate its native subagents and relay their findings.
- Ensure all agents actively collaborate, exchange findings, resolve dependencies, report blockers, and coordinate decisions.
- Delegate broad exploration, research, implementation, and repetitive tasks to OpenCode to minimize Claude's token consumption.
- Reserve Claude Code for coordination, complex reasoning, architectural decisions, validation, conflict resolution, and final decisions.
- Collect, validate, and consolidate all results.

## Execution Workflow

### Phase 1 — Exploration

Use the OpenCode workers and their subagents to explore the existing project concurrently.

Investigate the following areas:

- Existing application architecture and navigation.
- Existing office rendering and visualization system.
- Pixel-art assets and asset management.
- Tile-based rendering and coordinate systems.
- Asset interactions, placement, and rotation.
- Existing state management and persistence mechanisms.
- Reusable components and existing implementation patterns.
- Potential technical limitations and dependencies.

Maintain read-only access throughout this phase. All workers must share relevant findings with Claude Code and other workers.

### Phase 2 — Planning and Architecture

Based on the exploration findings:

- Consolidate the existing system architecture and implementation requirements.
- Establish the technical approach for the office sandbox.
- Identify reusable components and necessary modifications.
- Define responsibilities, implementation boundaries, and dependencies between workers.
- Establish shared interfaces and data structures before implementing dependent features.
- Identify potential implementation conflicts and resolve them in advance.

Claude Code must coordinate and validate the implementation plan before proceeding.

### Phase 3 — Parallel Implementation

Distribute implementation responsibilities across the OpenCode workers and their native subagents.

The implementation workstreams should cover:

- Sidebar navigation and sandbox interface.
- Office creation and configuration.
- Asset library and categorization.
- Tile-based grid and placement validation.
- Asset preview, confirmation, cancellation, and rotation.
- Wall, floor, and asset painting mechanics.
- Existing asset manipulation.
- Office saving, loading, and persistence.
- Integration between all implemented features.

Workers must coordinate directly whenever their implementations share dependencies, interfaces, components, or data structures.

Execute independent workstreams in parallel while respecting dependencies and avoiding conflicting file modifications.

### Phase 4 — Review and Integration

- Review all implementations against the original requirements.
- Verify compatibility between independently implemented components.
- Identify missing features, inconsistent behavior, duplicated logic, and integration issues.
- Resolve conflicts between implementation workstreams.
- Ensure all sandbox mechanics operate cohesively within the existing application.

Claude Code must review and validate the consolidated implementation.

### Phase 5 — Testing and Validation

Distribute testing responsibilities among OpenCode workers and their subagents.

Validate the following:

- Navigation between Agentopia and My Office.
- Office creation with different dimensions and office types.
- Asset selection and categorization.
- Single-tile and multi-tile asset placement.
- Valid and invalid placement indicators.
- Asset collision and boundary validation.
- Placement confirmation and cancellation.
- Asset rotation and repositioning.
- Wall, floor, and asset customization.
- Right-click editing interactions.
- Office naming, saving, and loading.
- Restoration of previously saved office configurations.
- Integration and regression issues affecting existing functionality.

Resolve identified issues and repeat validation where necessary.

## Orchestration Constraints

- Use exactly the specified number of OpenCode worker sessions and native subagents.
- Use OpenCode's native subagents, not Claude Code's native subagents.
- Apply the specified CommandCode provider and DeepSeek model consistently across all workers and subagents.
- Avoid redundant work, conflicting file modifications, and excessive communication.
- Maintain read-only access during exploration, planning, and review unless changes are explicitly requested.
- Ensure agents exchange meaningful findings rather than working in isolation.
- Verify actual parallel execution, model usage, subagent activity, and message delivery.
- Do not simulate agent activity.
- Do not require manual intervention for supported orchestration operations.
- Keep all terminals and sessions available after completion.
- Report unsupported features, execution failures, blockers, and technical limitations.
- Do not claim that a task has been completed unless its implementation and validation have actually been performed.

## Final Deliverables

Upon completion, Claude Code must consolidate and report:

- Summary of implemented features.
- Architectural and technical decisions.
- Files and components created or modified.
- Agent and subagent responsibilities.
- Testing and validation results.
- Identified issues and implemented fixes.
- Remaining limitations, blockers, or incomplete requirements.

**Execute the actual Orca commands, initialize the multi-agent workspace, and begin immediately. Do not merely describe or simulate the orchestration process.**