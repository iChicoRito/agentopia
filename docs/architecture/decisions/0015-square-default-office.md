# 0015. A square Default office is the default; the 40×26 office stays as the Built-in office

- Status: accepted
- Date: 2026-11-27

## Context

prompt-07 asks to redesign the first office, "Example" (the 18×14 M5 office, kept as `src/office/fixtures/m5-office.tmj` and handed out as `example.tmj`), into a clean square office named "Default", and to make it the app's default office. It must keep the Example's departments and kinds of furniture, stay compact for a limited number of agents, and stay far smaller than the 40×26 Central Operations Hub (ADR-0011, ADR-0013, ADR-0014), which was the only map the app shipped.

The Example had desks without screens, sofas and chairs that are not seats, 26 of 58 points on bare floor, chairs turned away from their table, ten loose plants, floor outside any room, back walls agents could walk on, and no room walls or doors.

The user chose 20×20 tiles with every Example department, kept the 40×26 office selectable, and had the old `example.tmj` removed.

## Decision

- The app ships two maps drawn by the art tool from the same tileset: `src/assets/office/default.tmj` (the Default office, `tools/pixel-art/default.ts`) and `src/assets/office/office.tmj` (the Built-in office, `tools/pixel-art/office.ts`, unchanged).
- The Default office is 20×20 tiles (400 tiles, 0.38× the Built-in office) with its own plan, not the Built-in office's bands (the user's choice): four quadrants round a walkway cross (x9-10, y9-10). Back corner: Library over the Lounge. Back right: Engineering (9 desks, 18 seats) with the server racks. Left: Meeting room over Planning. Front corner: QA (testing and review), then Architecture and Reception, where agents arrive at the front edge. It has no Break room: idle agents use the Lounge.
- The Default office is open plan (the user's choice): no half walls, no doors and no low front wall. Each room is told apart by its own floor tiles, and the walkway cross is plain walkway tiles with no lane markings. Only the two back walls stand.
- Every desk faces sw with its chairs on the row in front facing ne; a piece on the back wall faces sw, on the left wall se, on the right edge nw. Every point that is not Reception or a `look` spot stands on a seat, and every seat has a free tile beside it. No plants or glass.
- The setting value `"default"` now means the Default office, so existing installs switch to it with no migration. `"@builtin"` means the Built-in office; `@` cannot start a layout file name, so it never hides a user's file. Settings lists them as "Default" and "Built-in office".
- "Open layouts folder" copies both maps as `default-office.tmj` and `built-in-office.tmj` with the tileset. It no longer writes `example.tmj`.
- `realMap.test.ts` (30 coders) tests the Built-in office; `defaultMap.test.ts` tests the Default office at its own size.
- **Superseded in part by [0024](0024-my-office-is-the-default-office.md): the Built-in office, `src/assets/office/office.tmj` and `"@builtin"` are removed; the user's My office is now the only bundled office.**

## Consequences

- Easier: a new user starts in a small, tidy office that fits the window better (640 art px wide instead of 1,056); the 40×26 office stays one click away for large crowds.
- Easier: the Example's defects are gone, and `tools/pixel-art/default.test.ts` keeps the facing, seating, reachability and clear-corridor rules.
- Harder: two maps to keep consistent when tiles or rules change. The Default office holds 18 coders at desks; more coders stand at the nearest free tile.
- At 1280×800 with an agent selected the Default office is still about 144 px wider than the office pane at zoom 1; the user pans, as with the Built-in office.
- What this replaces: ADR-0011 and ADR-0013 describe "the office" as 40×26. That is now the Built-in office; the default office is this one. ADR-0011, ADR-0013 and ADR-0014 are not edited.
