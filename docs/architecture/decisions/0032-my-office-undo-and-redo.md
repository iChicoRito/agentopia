# 0032. My Office undo and redo step through the open office's changes

- Status: accepted
- Date: 2026-12-08

## Context

The user asked (2026-12-08) for undo and redo in My Office: two arrow icons in the builder, Ctrl+Z to undo and Ctrl+Y to redo. ADR-0018 made every change save by itself and accepted one consequence as its price: "There is still no undo". The only way back was Save a copy before the experiment. That consequence is replaced here.

The sandbox store already replaces an office immutably: a change produces a new office document and leaves the previous one untouched. Keeping a bounded list of those documents in memory is therefore a cheap snapshot history, with no diff, no inverse operation and no change to the office file. The autosave of ADR-0018 must stay the only write path, so an undo is simply another change for it to save.

## Decision

- **Two toolbar arrows and two keys.** A new `HistoryControls.tsx` adds `Undo2` and `Redo2` icon buttons to the My Office toolbar. Each is disabled when there is nothing to undo or redo, and its tooltip reads "Undo (Ctrl+Z)" or "Redo (Ctrl+Y)". Ctrl+Z undoes and Ctrl+Y redoes. Ctrl+Shift+Z is deliberately not handled, and Meta/Cmd and Alt are left untouched. The website's Office Builder demo runs the same builder pieces and shows the same two arrows at the bottom-left; its Reset clears the history.
- **Snapshots in memory, capped at 100.** Each committed step pushes the office document as it was before that step onto a past stack, clears the redo stack, and caps the past at 100 steps by dropping the oldest. Undo moves the current document to the redo stack and restores the last past document; redo does the reverse. The history belongs to the open office: it is cleared when another office is opened or the builder is closed, and it is never saved to the office file. The office's name and `savedName` (the name of the file the autosave writes) sit outside the snapshots, so undo and redo keep them.
- **One gesture, one step.** A brush stroke, meaning a floor, wall or eraser drag, commits when the pointer is released and counts once, however many tiles it touched. Placement, move, removal, marking or clearing a room, an asset repaint and a run of background changes each make one step. A change that leaves the office as it was (the same material, an invalid placement, or an erase over empty tiles) adds no step and does not clear the redo stack. Undo or redo pressed while a brush stroke is still down ends that stroke and steps from the last committed one.
- **Undo is an ordinary edit everywhere else.** Undo and redo keep the current office name and `savedName`, clear any ghost or room draft, keep the current tool, set the toolbar's status line to "Undone" or "Redone", and mark the office dirty. The existing autosave then writes the result to the open office's file like any other change. The history is not cleared by Save a copy, which keeps editing the copy, so an undo after it writes to the copy.
- **No backend change.** The history lives in the UI store: no Rust, IPC, database or schema change, and no new office file property. New tests sit in `store.test.ts` and `keys.test.ts` next to the store and key handling.

## Consequences

- Easier: a mistake is recoverable in place, without closing the office or starting again from a Save a copy.
- Easier: autosave stays the single write path. An undone or redone office is saved like any other change, and the office file gains no undo data.
- Easier: the website demo gets the same arrows and hotkeys because it runs the same builder pieces.
- Harder: the history is memory only. It holds at most 100 changes, does not cross offices, and is lost when the builder closes or another office is opened.
- Harder: an undo after Save a copy writes to the copy, because the copy is the open office; the original keeps the state it had when it was copied.
- Harder: long painting sessions lose their oldest steps to the 100-change cap.
- What this replaces: only ADR-0018's 'There is still no undo' consequence. ADR-0018 is not edited; the rest of it stands.
