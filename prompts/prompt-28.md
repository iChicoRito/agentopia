![](orca-paste-1796785938149-38aebfe6-bd80-4f63-b45a-3e325c97804b.png)

![](orca-paste-1796785950757-e8bf57b5-031f-4be0-b512-bdc3db122a7f.png)

![](orca-paste-1796785989711-1ba69ec8-7581-4940-8f32-cc77fa95e021.png)

# Objective: Add in-app update notifications, an About section, and landing page fixes

## Goal
Notify users of outdated app versions when a new release is published on GitHub, and let them install the update from inside the app. Also fix the landing page footer background and simplify the download section to Windows only.

- Add an About section to the General settings that shows the developer and the app version.
- Improve the visual hierarchy of the landing page download section.

## Success Criteria
- When a newer version is published on GitHub, users running an older version see an update toast at the bottom right of the app or in Settings.
- Settings > General has an About section that shows:
  - Developer: Mark Adrianne Salunga
  - Current app version
  - A "Check for Updates" button that checks GitHub for a newer release
- Clicking update downloads and installs the latest version.
- The landing page footer has a solid dark background, so the page background no longer shows through the footer card.
- The landing page download section offers only Windows, shows the Windows logo, and has clearer visual hierarchy.

## Context
- New versions are released through the developer's GitHub.
- The input includes three screenshots: one for the app/settings, one for the landing page footer, and one for the download section. They are referenced here but not described.

## Tasks
### App: Update notifications
1. Detect when a newer GitHub release exists than the installed version.
2. Show an update toast at the bottom right and/or in Settings.
3. When the user clicks update, download and install the latest version.

### App: Settings > General
4. Add an About section with the developer name ("Mark Adrianne Salunga") and the current version.
5. Add a "Check for Updates" button that queries GitHub for a newer release.

### Landing page
6. Replace the transparent footer with a dark, opaque background.
7. Remove the Mac and Linux download options and keep Windows only.
8. Add the Windows logo to the download option.
9. Improve the visual hierarchy of the download section.

## Open Questions
- Should the update notice appear as a bottom-right toast, in Settings, or in both?
- What GitHub repository should be checked, and is it public or private?
- What framework or platform is the app built on (e.g. Electron, Tauri)? This decides how updates are installed.
- Should the update install automatically after the click, or should the user confirm first and/or restart the app?
- What do the screenshots show about the current UI? They are referenced but their content isn't described.