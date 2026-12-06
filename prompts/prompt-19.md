![](orca-paste-1796305387164-b378fc0c-ae8e-4aa0-89c8-11d94f172193.png)

![](orca-paste-1796305690209-82a003ee-599a-4f8e-9915-23195e7af45e.png)

![](orca-paste-1796305714534-7c2b4dd2-a5a6-4911-b86b-ce9426591a47.png)![](orca-paste-1796305747447-2c8b034d-978c-4b6a-a429-59af46c327f7.png)

# **Objective: Expand Harness Integrations and Enhance Agentopia UI/UX**

## **Goal**

Expand Agentopia's integration capabilities beyond terminal-based AI harnesses by supporting desktop applications and additional AI coding and agentic tools. Improve the title screen experience and reorganize the audio settings.

## **Context**

- The current Integrations page supports Claude Code, Codex, OpenCode, Gemini CLI, and Other Tools.
- The existing integrations primarily focus on CLI and terminal-based applications.
- The title screen features dynamic pixel-art themes.
- The Audio tab currently displays the **Start music automatically** setting beneath the music player controls.

## **Tasks**

### **1. Desktop Application Integration**

Extend the existing integration system to detect supported desktop applications, including:

- Antigravity
- Claude Desktop
- Codex / ChatGPT Desktop
- DeepSeek Harness Desktop
- OpenCode Desktop
- Other commonly used AI harness desktop applications

Ensure Agentopia can detect installed applications, running sessions, and their associated AI agents.

### **2. Additional AI Harness Integrations**

Expand support for additional CLI-based and desktop-based AI harnesses, including:

- DeepSeek Harness CLI (`dsh-tui` from GitHub)
- Command Code
- Pi
- OMP
- Hermes Agent (CLI and Desktop)
- Other commonly used AI harnesses

Ensure these harnesses are integrated into Agentopia's existing application and agent detection system.

### **3. Installation Assistance**

For supported applications and harnesses that are not installed on the user's device:

- Provide ready-to-use installation commands for CLI-based tools.
- Provide direct download or installation links for desktop applications.
- Display the appropriate installation option within the Integrations page.

### **4. Pixel-Art Title Screen Transition**

- Implement a smooth pixel-art transition when the user presses the **Start** button on the title screen.
- Dynamically adapt the transition's colors, visual effects, and aesthetic to the currently selected theme.
- Ensure the transition feels cohesive with Agentopia's pixel-art game aesthetic.
- Create a polished, creative transition rather than a generic animation.

### **5. Audio Settings Reorganization**

- Remove the **Start music automatically** setting from its current position beneath the music player controls.
- Relocate the setting below the main Music section.
- Preserve its existing functionality.

## **Success Criteria**

- Agentopia detects supported CLI and desktop AI harnesses.
- Active AI agents and sessions from supported harnesses are detectable within Agentopia.
- Uninstalled applications display appropriate installation commands or download links.
- Pressing the Start button triggers a smooth, theme-matched pixel-art transition.
- The automatic music playback setting is relocated without affecting its functionality.

## **Constraints**

- Maintain consistency with Agentopia's existing UI/UX and pixel-art identity.
- Preserve existing integration and audio functionality.
- Ensure the title screen transition adapts dynamically to the selected theme.
- Strictly avoid AI slop, generic visual effects, and poorly executed animations.