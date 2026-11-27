# **Objective: Agentic Office — Real-Time Isometric AI Agent Visualization Desktop Application**

## **Role**

Act as a senior software architect, Rust and Tauri desktop application developer, and 2D isometric pixel-art game engine developer with experience in real-time event processing, AI coding harness integrations, sprite animation, and desktop application development.

## **Goal**

Develop **Agentic Office**, a standalone, local-first desktop application that automatically detects, monitors, and visualizes AI coding agents and subagents running on the user's computer.

The application must represent actual agent activities through an animated isometric pixel-art office, where each agent dynamically moves, interacts with office environments, and performs animations corresponding to its observable activities.

The application must operate independently of coding harnesses and terminal applications without requiring users to change their existing development workflows.

## **Success Criteria**

- Automatically detect supported coding harnesses launched through Orca, Windows Terminal, PowerShell, or other terminal applications.
- Support simultaneous monitoring of multiple coding harnesses, sessions, agents, and subagents.
- Automatically create a visual agent whenever a new agent or subagent is detected.
- Use the official Claude Code icon as the visual foundation for every animated pixel-art agent.
- Assign a distinct, consistent color to each newly spawned agent or subagent.
- Animate agents walking, working, planning, researching, testing, collaborating, and resting based on their detected activities.
- Accurately represent parent-agent and subagent relationships.
- Provide real-time activity updates without requiring manual refreshes.
- Detect supported sessions that were already running before Agentic Office was launched.
- Maintain a consistent, professionally designed isometric pixel-art environment based on the provided reference images.
- Deliver a functional standalone desktop application rather than a browser-based application or static visual simulation.

## **Constraints**

### **Visual Design and Asset Quality**

- Strictly avoid AI slop, low-quality generated assets, generic AI-generated interfaces, and inconsistent visual elements.
- Follow the provided isometric office reference images as the primary visual direction.
- Maintain authentic, intentional, professionally crafted pixel-art aesthetics.
- Ensure consistent pixel density, perspective, proportions, outlines, lighting, shading, and color palettes across all assets.
- Avoid blurry textures, inconsistent pixel sizes, distorted furniture, excessive visual effects, and mismatched perspectives.
- Maintain a cohesive visual identity across rooms, furniture, characters, environmental objects, and animations.
- Use proper isometric depth sorting to prevent characters and objects from incorrectly overlapping.
- Do not use humanoid characters during the initial implementation.

### **Agent Character Design**

- Use only the official Claude Code icon as the initial agent character design, adapted into an animated pixel-art sprite.
- Preserve the recognizable shape, silhouette, and visual identity of the official icon.
- Use the same character design regardless of which coding harness or AI model is being monitored.
- Assign a different color whenever a new agent or subagent is spawned.
- Maintain the assigned color throughout the agent's session.
- Do not replace the icon with generic robots, human characters, or unrelated mascots.
- Create actual sprite-based animations rather than relying solely on static icons, status indicators, or floating labels.

### **Technical Constraints**

- Use a local-first desktop architecture.
- Use Rust as the primary backend language.
- Use Tauri as the desktop application framework.
- Do not require a separate Node.js runtime backend.
- Do not require cloud infrastructure, cloud databases, or additional AI API subscriptions.
- Do not require an MCP server for basic monitoring.
- Do not require users to launch coding agents through Agentic Office.
- Do not replace or interfere with Orca or other existing terminal applications.
- Do not modify the source code of external coding harnesses.
- Preserve existing harness configurations and integrations.
- Register hooks or plugins only with user approval.
- Monitoring integrations must not interrupt normal agent execution when Agentic Office is closed.
- Do not fabricate agent activities or subagents.
- When an activity cannot be reliably determined, represent it as unknown or inferred rather than falsely presenting it as confirmed.

## **Context**

### **Existing User Workflow**

The user currently interacts with AI coding agents through Orca, standard terminal applications, and standalone coding harness applications.

The intended workflow is:

1. Launch Agentic Office.
2. Open Orca, a standard terminal, or a supported standalone coding harness.
3. Launch Claude Code, Codex, OpenCode, Gemini CLI, or another supported harness.
4. Submit prompts and interact with the coding agent normally.
5. Agentic Office automatically detects the session.
6. An animated pixel-art agent appears inside the office.
7. The agent moves and performs animations based on its actual activities.
8. Additional characters appear whenever the harness spawns detectable subagents.
9. Characters update their activities throughout the session.
10. Characters return to an idle state or leave the office when appropriate.

### **Technology Stack**


| Category               | Technology               | Responsibility                           |
| ---------------------- | ------------------------ | ---------------------------------------- |
| Desktop Framework      | Tauri v2                 | Native desktop application               |
| Backend                | Rust                     | Agent monitoring and event processing    |
| Frontend               | React                    | Application interface                    |
| Frontend Language      | TypeScript               | Frontend logic                           |
| Build Tool             | Vite                     | Frontend development and builds          |
| Rendering Engine       | PixiJS                   | Isometric pixel-art rendering            |
| Graphics               | WebGL                    | GPU-accelerated rendering                |
| State Management       | Zustand                  | Frontend and character state             |
| Interface Styling      | Tailwind CSS             | Application interface styling            |
| Local Database         | SQLite                   | Activity history and session persistence |
| Internal Communication | Tauri IPC                | Rust-to-frontend communication           |
| External Communication | Named Pipes / Local HTTP | Receiving external harness events        |
| Pixel-Art Creation     | Aseprite                 | Sprites, furniture, and animations       |
| Map Creation           | Tiled Map Editor         | Isometric office layouts                 |
| Navigation             | A\* Pathfinding          | Character movement                       |
| Behavior Management    | Finite State Machine     | Agent behavior and animation transitions |


### **Rust Dependencies**


| Crate        | Responsibility                         |
| ------------ | -------------------------------------- |
| `tauri`      | Desktop application framework          |
| `sysinfo`    | Process discovery and monitoring       |
| `notify`     | Filesystem and session log monitoring  |
| `tokio`      | Asynchronous and concurrent operations |
| `serde`      | Data serialization and deserialization |
| `serde_json` | JSON and JSONL parsing                 |
| `rusqlite`   | SQLite integration                     |
| `tracing`    | Application logging and debugging      |
| `uuid`       | Unique session and agent identifiers   |


### **Target Coding Harnesses**


| Harness                | Integration Approach                                         |
| ---------------------- | ------------------------------------------------------------ |
| Claude Code            | Lifecycle hooks and JSONL session transcripts                |
| Codex CLI              | Supported lifecycle hooks and session records                |
| OpenCode               | Plugin events and session storage                            |
| Gemini CLI             | Lifecycle hooks and session events                           |
| DeepSeek Harness       | Custom adapter based on available events and session records |
| Command Code           | Compatible session record adapter                            |
| Other Coding Harnesses | Extensible custom adapter architecture                       |


The application must be terminal-independent, model-independent, and harness-aware.

For example, when DeepSeek is used through OpenCode, Agentic Office should monitor OpenCode rather than requiring a separate connection to the DeepSeek API.

### **Visual References**

Use the four supplied isometric office reference images as the primary design inspiration.

The references establish the following visual characteristics:

- Isometric cutaway office environments.
- Open-plan and compartmentalized office layouts.
- Detailed pixel-art furniture and environmental objects.
- Computer workstations with multiple monitors.
- Conference tables and collaborative workspaces.
- Planning and architecture rooms.
- Server and technical infrastructure rooms.
- Lounge and resting areas.
- Staircases and vertically connected office floors.
- Consistent architectural perspective.
- Warm wooden and cool blue office environments.
- Clean, recognizable environmental details.

Use these references to establish a cohesive design language rather than combining incompatible assets or visual styles.

## **Tasks**

### **Phase 1 — Desktop Application Foundation**

- Initialize the Tauri, Rust, React, TypeScript, and Vite application.
- Establish a modular architecture that separates monitoring, event processing, application state, and visual rendering.
- Configure Tauri IPC for communication between the Rust backend and React frontend.
- Establish local application storage using SQLite.
- Implement structured application logging and error handling.
- Ensure the application can operate independently of external terminal applications.

### **Phase 2 — Agent Discovery and Monitoring Engine**

Develop a hybrid monitoring engine that combines three complementary detection methods.

#### **Process Detection**

- Monitor operating system processes using `sysinfo`.
- Identify supported coding harness executables and command-line signatures.
- Detect newly launched and terminated harness processes.
- Support multiple simultaneous coding sessions.
- Detect harnesses regardless of which local terminal application launched them.
- Use process information for discovery and lifecycle monitoring rather than assuming it reveals detailed agent activities.

#### **Session Record Monitoring**

- Discover supported harness session storage locations.
- Monitor relevant files and directories using `notify`.
- Parse supported JSON, JSONL, and SQLite session records.
- Detect newly created sessions and changes to existing sessions.
- Recover available activity information from previously running sessions.
- Read external session databases without modifying their contents.
- Prevent duplicate processing of previously collected events.

#### **Hooks and Event Monitoring**

- Implement compatible hook and plugin integrations for supported coding harnesses.
- Receive real-time lifecycle and tool execution events.
- Establish local communication between external harness integrations and the Rust backend.
- Detect session starts, prompt submissions, tool executions, permission requests, subagent creation, task completion, and session termination where supported.
- Preserve existing hooks, including integrations installed by Orca.
- Ensure monitoring integrations fail safely when Agentic Office is unavailable.

### **Phase 3 — Harness Adapter Architecture**

Implement an extensible adapter system that translates harness-specific activity into a unified internal event format.

Each adapter must handle the supported capabilities of its corresponding harness, including:

- Session discovery.
- Session identification.
- Agent identification.
- Subagent identification.
- Parent-agent relationships.
- Tool execution events.
- File operations.
- Terminal commands.
- Permission requests.
- Activity status.
- Session completion and termination.

The unified event model must include relevant available information such as:

- Event ID.
- Harness identifier.
- Model identifier.
- Workspace or project.
- Session ID.
- Agent ID.
- Parent agent ID.
- Agent name.
- Current activity.
- Activity status.
- Tool name.
- File or command target.
- Timestamp.
- Event source.
- Whether the activity is directly observed or inferred.

Ensure that the rendering engine does not depend directly on harness-specific event formats.

### **Phase 4 — Agent Lifecycle and State Management**

Develop a centralized agent management system responsible for converting incoming events into consistent agent states.

Support the following lifecycle and activity states:


| State               | Description                                            |
| ------------------- | ------------------------------------------------------ |
| Discovered          | A supported agent session has been detected            |
| Idle                | Agent is available but not actively performing a task  |
| Processing          | Agent is working, but its specific activity is unknown |
| Planning            | Agent is preparing an implementation plan              |
| Architecting        | Agent is designing system architecture                 |
| Researching         | Agent is gathering information                         |
| Reading             | Agent is reading files or documentation                |
| Coding              | Agent is creating or modifying code                    |
| Refactoring         | Agent is restructuring existing code                   |
| Executing           | Agent is running terminal commands                     |
| Testing             | Agent is executing tests                               |
| Debugging           | Agent is investigating or resolving errors             |
| Reviewing           | Agent is reviewing code or changes                     |
| Delegating          | Parent agent is assigning work to subagents            |
| Collaborating       | Observable coordination between agents                 |
| Waiting             | Agent is awaiting input or an external operation       |
| Permission Required | Agent requires user approval                           |
| Error               | An observable operation has failed                     |
| Completed           | Agent has completed its current task or response       |
| Disconnected        | Agent session is no longer available                   |


Use a finite state machine to manage valid transitions between states.

Track agent identity consistently throughout the session, including when switching between activities or receiving events from multiple monitoring sources.

### **Phase 5 — Isometric Office Rendering Engine**

Develop the animated office environment using PixiJS.

#### **Office Environment**

Create a cohesive isometric pixel-art office containing dedicated functional areas.


| Area              | Purpose                                           |
| ----------------- | ------------------------------------------------- |
| Entrance          | Newly detected agents enter the office            |
| Engineering Area  | Coding, implementation, and refactoring           |
| Planning Area     | Task planning and preparation                     |
| Architecture Room | System design and architectural activities        |
| Research Area     | Reading files and documentation                   |
| Conference Room   | Task delegation and observable agent coordination |
| Testing Station   | Test execution and debugging                      |
| Server Room       | Technical and infrastructure-related activities   |
| Code Review Area  | Reviewing code and changes                        |
| Lounge            | Idle agents and completed tasks                   |
| Staircases        | Navigation between floors where applicable        |


#### **Rendering Requirements**

- Implement isometric tilemap rendering.
- Maintain consistent tile dimensions and projection.
- Implement correct depth sorting and object occlusion.
- Support foreground and background rendering layers.
- Define walkable and non-walkable tiles.
- Implement collision boundaries for walls, furniture, and environmental objects.
- Support camera movement, zooming, and panning.
- Preserve sharp pixel-art rendering without unwanted texture smoothing.
- Ensure environmental assets remain visually consistent across the office.

### **Phase 6 — Pixel-Art Agent Characters**

Create an animated character system based exclusively on the official Claude Code icon.

#### **Character Identity**

- Convert the recognizable Claude Code icon into a consistent pixel-art sprite.
- Preserve its original visual identity.
- Create reusable sprite assets for all supported agent activities.
- Generate distinct color variations from the same base character.
- Assign colors automatically whenever new agents or subagents are spawned.
- Keep colors consistent throughout each session.
- Display agent names, harness identifiers, model information, and current activities where available.

#### **Character Animations**

Implement frame-based sprite animations for the following actions:


| Animation           | Visual Behavior                                          |
| ------------------- | -------------------------------------------------------- |
| Spawn               | Character appears or enters the office                   |
| Idle                | Subtle resting animation                                 |
| Walking             | Directional movement between office locations            |
| Coding              | Character interacts with a computer workstation          |
| Planning            | Character studies a planning table or whiteboard         |
| Architecting        | Character interacts with architectural diagrams          |
| Reading             | Character interacts with documents or research materials |
| Researching         | Character works at a research station                    |
| Executing           | Character interacts with terminal equipment              |
| Testing             | Character operates a testing workstation                 |
| Debugging           | Character investigates technical equipment or monitors   |
| Reviewing           | Character examines code or documents                     |
| Delegating          | Character interacts with a meeting table                 |
| Collaborating       | Characters gather in an appropriate collaborative area   |
| Waiting             | Character displays a waiting animation                   |
| Permission Required | Character displays an attention indicator                |
| Error               | Character displays an error indicator                    |
| Completed           | Character performs a brief completion animation          |
| Resting             | Character remains in the lounge                          |
| Exit                | Character leaves the office                              |


Ensure that characters visibly move and interact with the office rather than simply changing status labels.

### **Phase 7 — Character Navigation and Interaction**

- Implement A* pathfinding for character movement.
- Define navigation nodes, walkable tiles, destinations, and interaction points.
- Ensure characters navigate around furniture and walls.
- Implement directional walking animations.
- Move characters automatically to locations associated with their current activities.
- Support interaction with desks, computers, whiteboards, meeting tables, and other environmental objects.
- Prevent unnatural movement, teleportation, and incorrect object overlap.
- Handle activity changes that occur while a character is moving.
- Support multiple agents working in the same environment.
- Support navigation between floors if a multi-floor office layout is implemented.

### **Phase 8 — Real-Time Activity-to-Animation Mapping**

Connect normalized agent events to the office rendering engine.


| Detected Activity    | Office Destination    | Visual Behavior                      |
| -------------------- | --------------------- | ------------------------------------ |
| Session started      | Entrance              | Character enters the office          |
| Prompt submitted     | Appropriate workspace | Character begins working             |
| Planning             | Planning Area         | Studies plans or whiteboard          |
| System architecture  | Architecture Room     | Interacts with diagrams              |
| Reading files        | Research Area         | Reads documents                      |
| Editing files        | Engineering Area      | Works at a computer                  |
| Creating files       | Engineering Area      | Works at a computer                  |
| Running commands     | Technical Station     | Interacts with terminal              |
| Running tests        | Testing Station       | Operates testing equipment           |
| Debugging            | Testing Station       | Investigates errors                  |
| Reviewing code       | Code Review Area      | Examines changes                     |
| Spawning subagents   | Entrance              | Additional colored characters appear |
| Delegating tasks     | Conference Room       | Interacts with meeting table         |
| Waiting for approval | Current location      | Displays attention indicator         |
| Unknown activity     | Current location      | General processing animation         |
| Task completed       | Lounge                | Completion and resting animations    |
| Session terminated   | Exit                  | Character leaves the office          |


Ensure that animations reflect available activity evidence. Do not simulate planning, collaboration, or task delegation as confirmed events when the harness does not expose sufficient information.

### **Phase 9 — Subagent Visualization**

- Automatically detect supported subagent creation events.
- Spawn a separate animated Claude Code pixel-art character for each identifiable subagent.
- Assign a unique color to each newly spawned subagent.
- Track the relationship between parent agents and their subagents.
- Support nested subagent hierarchies when exposed by the harness.
- Track each subagent's activities independently.
- Support multiple subagents working concurrently.
- Visually distinguish parent agents from subordinate agents without changing the base character design.
- Remove or transition subagents appropriately when their assignments end.
- Do not create fictional subagents when a harness is operating as a single agent.

### **Phase 10 — Desktop Application Interface**

Develop the supporting application interface around the isometric office.

Include the following functional areas:

- **Agent Office:** Primary animated visualization.
- **Active Agents:** Currently detected agents and subagents.
- **Agent Details:** Individual agent information and activity.
- **Activity Feed:** Real-time stream of observable events.
- **Session History:** Previously recorded coding sessions.
- **Agent Hierarchy:** Parent-agent and subagent relationships.
- **Workspaces:** Organization of agents by project.
- **Integrations:** Coding harness detection and connection settings.
- **Settings:** Application and visualization preferences.

The interface must complement the isometric office without overwhelming it with unnecessary dashboards, decorative components, or generic AI-generated design patterns.

### **Phase 11 — Automatic Harness Integration Setup**

- Automatically discover supported coding harness installations.
- Display their installation and integration status.
- Provide a one-time setup process for hooks or plugins where necessary.
- Allow users to enable or disable individual integrations.
- Validate whether an integration is receiving events.
- Preserve existing user configurations.
- Support passive session monitoring when detailed event integrations are unavailable.
- Allow supported integrations to be repaired or removed safely.
- Provide an extensible mechanism for adding future coding harnesses.

### **Phase 12 — Desktop Features and Persistence**

- Implement system tray functionality.
- Continue monitoring while the main application window is hidden.
- Support optional startup with Windows.
- Implement desktop notifications for agent completion, errors, and permission requests.
- Support an always-on-top or compact office window.
- Persist application preferences and available session history locally.
- Support customizable office layouts and agent color assignments.
- Support replaying previously recorded agent activities.
- Maintain local-first operation without mandatory cloud services.

### **Phase 13 — Testing, Performance, and Quality Assurance**

Validate the application against the following scenarios:

- Launching Claude Code through Orca.
- Launching Claude Code through a standard terminal.
- Launching Codex independently.
- Launching OpenCode with DeepSeek.
- Launching supported standalone coding harness applications.
- Running multiple different harnesses simultaneously.
- Running multiple sessions of the same harness.
- Running a single agent without subagents.
- Running multiple parallel subagents.
- Detecting sessions that started before Agentic Office.
- Handling rapid agent activity transitions.
- Handling missing or incomplete session information.
- Detecting agent completion and termination.
- Preserving existing hooks and terminal integrations.
- Closing Agentic Office without interrupting external agents.
- Reopening Agentic Office and recovering available session state.
- Rendering multiple animated characters without significant performance degradation.
- Maintaining consistent pixel-art quality, perspective, navigation, and animation throughout the office.

Prioritize the reliability of the monitoring and event-processing engine before expanding the complexity of the visual environment. The isometric office must function as an accurate visualization of real agent activity rather than an independently animated simulation.