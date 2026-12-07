![](orca-paste-1796575867899-85c73e9f-5ae9-4f36-a710-f0d8b9b23bbe.png)![](orca-paste-1796575877397-eeef6906-dace-49f4-afc0-135163f02e36.png)![](orca-paste-1796575886724-96466552-4f57-4125-876c-7327b37c9d8d.png)

# **Objective: Improve and Organize the Integrations Page**

## **Goal**

Enhance Agentopia's Integrations page by organizing supported integrations into dedicated categories, providing official and up-to-date installation commands and download links, and helping users locate existing installations that the system cannot automatically detect.

## **Success Criteria**

- Integrations are organized into dedicated **CLI-Based Harnesses** and **Desktop Applications** sections.
- CLI and TUI integrations that are not detected display official, copyable installation commands instead of an **Install** button.
- Undetected desktop applications provide an official **Download** button.
- Installation commands and instructions are appropriate for Windows and macOS.
- Users can locate existing installations when Agentopia fails to detect them.
- All commands, download links, and instructions are verified against their respective official sources.
- The Integrations page has a consistent, organized layout that clearly distinguishes integration types and installation statuses.

## **Constraints**

- Do not execute installation commands directly within Agentopia.
- CLI and TUI integrations must only provide copyable installation commands.
- Desktop applications must only provide official download links for installation.
- Use the latest officially documented installation methods.
- Do not use unofficial, outdated, unverified, or fabricated commands and download links.
- Do not provide installation commands for operating systems that the integration does not officially support.

## **Context**

The existing Integrations page contains two main sections:

- **On This Computer:** Displays Claude Code, Codex, OpenCode, and Other tools.
- **Desktop Apps and More Tools:** Combines desktop applications, CLI harnesses, and TUI applications into a single list.

The existing integration cards display:

- Follow status and toggle
- Running processes
- Live agents
- Last event
- Detected installation and configuration paths
- Live update and plugin status

The existing CLI integration rows display installation commands alongside **Copy** and **Install** buttons, while desktop application rows display a **Download** button.

## **Tasks**

### **1. Official Source Research and Verification**

- Visit the official website, documentation, or repository of every supported integration before implementing changes.
- Verify the latest installation commands and desktop application download URLs.
- Confirm the authenticity, legitimacy, and safety of each installation source.
- Identify officially supported installation methods for Windows and macOS.
- Verify which command-line environment each command requires, such as PowerShell, Command Prompt, Bash, or Zsh.

### **2. Integration Page Organization and Categorization**

Reorganize the Integrations page by separating desktop applications from CLI-based harnesses instead of combining them under **Desktop Apps and More Tools**.

#### **CLI-Based Harnesses**


| Integration            | Type |
| ---------------------- | ---- |
| Claude Code            | CLI  |
| Codex                  | CLI  |
| OpenCode               | CLI  |
| Gemini CLI             | CLI  |
| Antigravity CLI        | CLI  |
| DeepSeek Harness CLI   | CLI  |
| DeepSeek TUI (dsh-tui) | TUI  |
| Command Code           | CLI  |
| Pi                     | CLI  |
| OMP                    | CLI  |
| Hermes Agent           | CLI  |


#### **Desktop Applications**


| Integration              | Type    |
| ------------------------ | ------- |
| Antigravity              | Desktop |
| Claude Desktop           | Desktop |
| ChatGPT Desktop          | Desktop |
| OpenCode Desktop         | Desktop |
| DeepSeek Harness Desktop | Desktop |
| Command Code Desktop     | Desktop |
| Hermes Desktop           | Desktop |


- Include all other existing supported integrations in their appropriate categories.
- Group TUI applications under the CLI-Based Harnesses section while retaining their TUI designation.
- Keep integration names, type indicators, installation statuses, and action controls consistent.
- Preserve existing integration functionality, monitoring capabilities, and agent detection information.
- Ensure the layout clearly distinguishes desktop applications from terminal-based harnesses.

### **3. CLI and TUI Installation**

- Remove the **Install** button from all CLI and TUI integration rows.
- Retain the installation command and **Copy** functionality.
- Provide official installation commands for Windows and macOS, where supported.
- Clearly identify the operating system and command-line environment required for each command.
- Allow users to manually execute copied commands outside Agentopia.

### **4. Desktop Application Downloads**

- Retain the **Download** button for undetected desktop applications.
- Ensure each button redirects users to the corresponding official download page.
- Verify that download destinations are current and appropriate for the supported operating systems.

### **5. Existing Installation and Path Guidance**

- Provide guidance for users who have already installed a supported application or harness, but Agentopia cannot detect it.
- Include operating system-specific commands or instructions for locating installed executables and desktop applications.
- Clearly distinguish executable paths from configuration directory paths.
- Help users identify installations that are not accessible through their system's PATH environment variable.
- Provide guidance appropriate to each integration rather than relying solely on generic instructions.

### **6. Integration Page Consistency**

- Apply the updated installation behavior consistently across all supported integrations.
- Ensure installation controls correspond to the integration type and detection status.
- Clearly distinguish detected applications from undetected applications.
- Maintain consistent spacing, alignment, section headings, buttons, and status indicators.
- Ensure all displayed commands, download links, and installation guidance match the respective integration and operating system.