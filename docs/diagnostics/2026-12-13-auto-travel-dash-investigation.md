# Auto travel / dash investigation (2026-12-13)

## Scope

This note records the current investigation into the helper getting stuck at the step "กำลังเดินไปหาลุงโกโก้" and the later request to improve combat/loot movement. It is a diagnostic handoff only: **no game code has been changed**.

## User-observed symptom

- The automation reaches the state/message "กำลังเดินไปหาลุงโกโก้".
- The character does not visibly move toward the NPC.
- The next intended work is to monitor real gameplay, then use the captured behavior to identify the supported movement/dash API before changing the helper.

## Runtime evidence supplied from the game

### First runtime snapshot

- `NC.game.player` was present; player coordinates were approximately `x=3842.57, y=1107.21`.
- `NC.Travel` was visible with `target: null`.
- The snapshot exposed `NC.stepDash`, `NC.rushMove`, `NC.walkMove`, `NC.tryMove`, and other movement/combat helpers.
- It also exposed `NC.Auto` functions related to combat and loot, including `lootGoal`, `lootStands`, `lootStandLines`, `lootNow`, and `lootLeft`.

### Function excerpts supplied by the user

- `stepDash(game, p, dt)` advances an already-created dash state (`p.dash`), calls `NC.rushMove`, and handles dash completion and hit checks. This is evidence that it is an in-progress dash updater, **not proof that it is the public dash-start API**.
- `rushMove(world, p, dx, dy, state)` delegates movement to `NC.tryMove` and may call `NC.finishRush`. Calling this low-level helper directly may bypass the game's normal dash-start conditions.
- `walkMove(world, p, dx, dy)` performs walking movement and includes collision/rounding logic.
- `Auto.lootGoal(game, loot, was, standing)` computes a loot approach/standing point and checks online-player synchronization and reach conditions. Prefer understanding/reusing this existing behavior rather than introducing a competing movement controller.

### Other runtime snapshot details

- `game` included `world`, `player`, `enemies`, `loot`, `input`, `target`, `time`, `mapId`, and related runtime fields.
- The supplied loot examples contained coordinates, material IDs (for example `mat_frog_lily`, `mat_water_jelly`, `mat_turtle_moss`), counts, and online status.
- The supplied player sample had `dash: null` at capture time. This is only a point-in-time observation, not proof that dash is unavailable.

## Current assessment (not yet verified)

1. The NPC travel stall may be caused by a mismatch between the helper's travel command and the game's current travel interface. The actual supported NPC travel/start function and required arguments have **not** yet been confirmed.
2. Do not assume `NC.QUI.press('wc:coco:go')` or `NC.Travel.go()` is valid without observing the live API and result. These were discussed as candidates, not validated.
3. Do not invoke `stepDash` or `rushMove` directly as a substitute for the game's dash-start action until the start path and invariants are identified.
4. The intended behavior is sequential: identify a valid nearby threat/target, use the game's supported movement/dash mechanism if appropriate, let Auto resolve combat, then approach loot using the game's own loot targeting/reach rules.
5. Preserve collision, server synchronization, and Auto ownership of movement. Avoid sending repeated Shift inputs blindly.

## Live monitor handoff

The browser-console monitor supplied in the conversation samples player position/dash state, target, nearby enemies, loot, input, Auto fields, and top-level dash/rush function names every 500 ms.

Important limitation in that monitor script:
- It keeps at most 120 samples. At 500 ms per sample, that is approximately the **most recent 60 seconds**, even if the monitor is left running longer.
- It does not issue movement or key commands; it is intended to observe gameplay.
- The monitor should remain active while the user allows the complete sequence to occur: combat, enemy defeat, loot appearing, and the character approaching/collecting loot.
- After the sequence, stop the monitor and export the samples. If the sequence takes longer than one minute, increase the sample buffer before relying on the capture.

## Next steps

1. Obtain a live capture that includes the NPC travel attempt and/or a complete combat-to-loot sequence.
2. Inspect actual runtime signatures and state transitions around movement input, dash creation, target changes, and loot approach.
3. Identify the supported public command for NPC travel and the legitimate dash-start path from runtime evidence or repository code.
4. Reproduce the stuck state and confirm the cause before changing code.
5. Only then propose a minimal patch, explain the affected files, and run the available checks.

## Change policy

This commit adds documentation only. No source files, game behavior, automation settings, or user data have been modified.
