# 0020. Built-in offices and layouts-folder offices are picked on the My Office page

- Status: accepted
- Date: 2026-11-30

## Context

prompt-12 moves every office layout onto the My Office page. Until now the Settings page had an Office layout dropdown (ADR-0015, ADR-0017, ADR-0018), while the My Office start page showed saved offices as cards. That split the one choice, "which office do agents work in", over two pages, and the built-in offices had no picture.

## Decision

- **The My Office page is the one place to pick the live office.** It has three groups: "Built-in offices" (the Default office and the Built-in office), "My offices" (saved offices, unchanged edit and delete), and "From the layouts folder" (one card per `.tmj` layout).
- **Every entry is a thumbnail card**, and one click makes it the live office. The card agents work in shows "Live".
- **Built-in and layouts-folder entries are never editable or deletable from the app**; their files can still be changed or removed on disk. Only saved offices keep Edit and Delete.
- **The layouts group is hidden when the folder has no layouts**, with an "Open layouts folder" button.
- **A layout error is shown on the My Office page**: "… The Default office is shown."
- This replaces the Settings page's Office layout dropdown. The rest of ADR-0015, ADR-0017 and ADR-0018 stands.
- **The "Built-in offices" group is now a single Default office, the user's My office, per [0024](0024-my-office-is-the-default-office.md). The rest of this decision stands.**

## Consequences

- Easier: one page, with pictures, answers which office agents work in.
- Easier: built-in offices look like every other choice and need no trip to Tiled or Settings.
- Harder: a layouts-folder office cannot be deleted from the app; the user removes the file in Explorer.
