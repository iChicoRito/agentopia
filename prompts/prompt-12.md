# **Objective: UI Improvements and Local AI Harness Integration**

## **Goal**

Improve the overall user interface, reorganize office layout management, and make the agentic office accessible to other users through automatic detection and simplified installation of locally supported AI harnesses.

## **Tasks**

### **1. Settings UI and Office Layout Management**

- Reorganize the Settings page into approximately four categorized tabs for better navigation and organization.
- Remove the Office Layout section from the Settings page, including its existing layout selection dropdown.
- Move all built-in and default office layouts to the My Office page.
- Display built-in and default offices using the same thumbnail-based presentation as user-created offices.
- Allow users to select and use built-in office layouts directly from the My Office page.
- Prevent users from deleting built-in and default office layouts while retaining the ability to delete their custom offices.

### **2. Global Pixelated Cursor**

- Extend the existing pixelated cursor effect across the entire application.
- Remove the limitation that restricts the pixelated cursor to the My Office page.
- Maintain consistent cursor appearance and behavior across all pages.

### **3. Local AI Harness Integration and Installation**

- Improve the existing Integrations page to support different users and local environments.
- Remove dependencies on developer-specific usernames, directory paths, and local configurations.
- Automatically detect supported AI harnesses installed on the current user's computer, including:
  - Claude Code
  - Codex
  - Gemini CLI
  - OpenCode
- Automatically discover the relevant local directories and configurations required for each supported harness without requiring users to manually locate or enter file paths.
- Identify which supported AI harnesses are installed and which are missing.
- Provide an installation button for each supported harness that is not installed on the user's computer.
- Simplify the initial setup experience so that other users can install the application, connect their local AI harnesses, and use the agentic office with minimal manual configuration.

## **Constraints**

- The application must remain a local-first agentic office.
- Built-in and default office layouts must not be deletable.
- AI harness integration must not rely on the original developer's local environment.
- Users should not be required to manually locate local harness directories or configuration files.

## **Success Criteria**

- The Settings page is organized into categorized tabs.
- All built-in and custom office layouts are accessible through the My Office page.
- Built-in offices are visually represented by thumbnails and protected from deletion.
- The pixelated cursor works consistently throughout the application.
- Supported AI harnesses are automatically detected across different user environments.
- Missing AI harnesses can be installed through the Integrations page.
- Other users can install and use the agentic office without depending on the original developer's local configuration.

## **Open Questions**

- What specific categories should the Settings tabs contain?
- Should harness installation be handled directly within the application or through the harness's official installation process?
- Which operating systems should automatic harness detection and installation support?