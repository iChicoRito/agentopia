# 0024. The user's My office is the only bundled office: the read-only Default office, with no background

- Status: accepted
- Date: 2026-11-30

## Context

prompt-14 makes the office the user saved in My Office (ADR-0016, ADR-0017), named "My office", the app's one built-in office. It is 12×12 tiles. Until now the app shipped two offices drawn from the same tileset: the 20×20 Default office and the 40×26 Built-in office, and the setting `"@builtin"` picked the second (ADR-0015, ADR-0020). The user wants the saved office to be the permanent Default office: the only built-in office, impossible to delete, and with no background.

## Decision

- The app bundles one office: the user's saved office "My office", 12×12 tiles, committed as `src/assets/office/default.tmj`. The setting value `"default"` picks it, and it stays the default with no migration.
- The Default office is read-only. The My Office page shows it as a card without Edit or Delete. Only saved offices under "My offices" keep those actions.
- The Default office draws no background ("None"). A saved office still keeps and draws its own background (ADR-0018, ADR-0021).
- The 40×26 Built-in office is removed: `src/assets/office/office.tmj`, the setting value `"@builtin"` and the `BUILTIN_LAYOUT` constant are gone.
- A stored `"@builtin"` is not a valid layout name, because `@` cannot start one, so the settings load falls back to `"default"`. A new save of `"@builtin"` is refused.
- "Open layouts folder" copies the Default map as `default-office.tmj` and its tileset (`tiles.tsj`, `tiles.png`); it no longer writes `built-in-office.tmj`.
- The My Office page lists the Default office, "My offices", and "From the layouts folder". The "Built-in office" card is gone, and the layouts list hides only the `default-office` starter copy.
- The user's saved file in `%APPDATA%\com.agenticoffice.desktop\offices\` is not changed. It stays an ordinary saved office.
- This supersedes the Built-in office parts of ADR-0015 and ADR-0020. The rest of those decisions stands.

## Consequences

- Easier: one bundled office to keep. It is the office the user built, not a second generated map.
- Easier: no migration. An install that stored `"@builtin"` opens the Default office on the next start.
- Harder: the bundled map is the user's own art, so changing it is a full map edit, not a parameter change.
- Harder: the bundled office never has a background, so a user who wants one must save their own office with a background and pick that.
- A saved office named "default-office" is an ordinary office again. Only the setting value `"default"` means the bundled one.
