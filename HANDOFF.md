# Project Handoff — Night Camp Helper

Last updated: 2026-12-12 (offline audit update)
Repository: https://github.com/Oops-wA-mZ/nightcamp-helper
Active work branch: `work/v1.2.1-feature-parity`
Active review: https://github.com/Oops-wA-mZ/nightcamp-helper/pull/2
Previous stacked review: https://github.com/Oops-wA-mZ/nightcamp-helper/pull/1

## Rules for continuing work
- Continue from PR #2 branch `work/v1.2.1-feature-parity`; do not start over from `main`.
- Do not merge PR #1 or #2, and do not push changes to `main`, unless the owner explicitly asks.
- The owner expects the assistant to convert supplied .txt specifications into appropriate project files, inspect code for defects in every submitted batch, and perform the implementation. Do not ask the owner to write code.
- Minimize live-game scans. Reuse confirmed findings below; request only the smallest read-only diagnostic needed for an unresolved issue.
- Never claim runtime behavior is verified when only static checks passed.
- Do not expose or commit Telegram bot tokens, credentials, or other secrets.

## Current GitHub state
- PR #1: open, draft; `work/v1.2.0-security-hardening` -> `main`.
- PR #2: open, draft; `work/v1.2.1-feature-parity` -> `work/v1.2.0-security-hardening`.
- Latest PR #2 branch commits now include warp API fix (`97cc819...`), handoff docs (`fb1bd202...`), and pre-flight/return verification hardening (`300057c2...`, tests `8be110d1...`).
- Workflow run #22 passed on the warp API implementation. Workflow run #29 passed on pre-flight/return hardening. Latest workflow run #36 for branch head `c4ec2115f6e8fc71d8f67f653f92b7e0cd11ca41` completed successfully; both userscript syntax and static security checks passed.
- Neither PR is merged. `main` has not been changed by this work.

## Confirmed live-game findings (read-only inspection)
The owner ran diagnostics in the browser DevTools Console on https://play.nightcamp.app/.

1. `window.NC` exists. `NC.MapWin`, `NC.Maps`, `NC.Travel`, and `NC.CraftGo` are objects.
2. Opening the in-game map window reveals 50 `.mw-pin[data-map]` elements. There are zero `.mw-warp[data-warp]` elements.
3. `NC.MapWin` exposes keys including `select`, `open`, `render`, `pins`, and `kit`.
4. `NC.Maps` exposes `go`, `enter`, etc.; `NC.Travel` exposes `go`, `target`, `path`, etc. Do not assume these are direct warp APIs.
5. `NC.MapWin.pins()` returns a plain Object, not an Array. Its keys include `camp`, `farm`, `farm2`, `cornmaze`, `pens`, `homefarm`, `meadow`, `woods`, `marsh`, etc. Do not call `.slice()` on its return value.
6. `NC.MapWin.kit` exposes `warpOf`, `warpTo`, and `walkTo`.
7. The observed `warpOf(id)` implementation checks current map, map existence, discovered-map eligibility, and obtains warp cost from online/server state or the warp tab.
8. The observed `warpTo(id)` implementation checks eligibility, dead state, and available coins, then calls `NC.Econ.warp(g, id)`. It does not return a documented success value.
9. This confirms the in-game warp API. Do not search for `.mw-warp` or use speculative `NC.Maps.go` / `NC.Travel.go` fallbacks for instant warp.

## Changes already made in PR #2
- Replaced the incorrect DOM-based `.mw-warp` search and speculative travel fallbacks in `warpToMap`.
- The helper now resolves the destination through `NC.MAPS`, checks `NC.MapWin.kit.warpOf(id)`, calls `NC.MapWin.kit.warpTo(id)`, and waits for `NC.game.mapId` to equal the target before returning success.
- If eligibility/cost is unavailable or the map does not change within the wait window, the helper returns false and reports that it could not verify the transition.
- Updated static tests to assert use of the confirmed API and absence of `.mw-warp`.
- Hardened Pre-Flight: it now requires a target map resolved from `NC.MAPS` and the verified `NC.MapWin.kit.warpOf/warpTo` methods rather than unrelated map/travel functions.
- Uncle Coco routine now explicitly fails if no travel command is available or the travel request throws.
- Return-to-target verification now checks the resolved map code against `NC.game.mapId`, not display-name text.
- Latest workflow passed; this is static validation only, not a live in-game warp test.

## Latest safety changes (2026-12-12)
- Updated `getGameData()` to expose `durabilityKnown`; `minDurPct` is now `null` when no supported durability value or visible warning is found. It no longer defaults unknown equipment to 100%.
- Automation now stops and disables itself when durability is unknown, rather than continuing to farm without a trustworthy reading.
- Removed the speculative layer-2 forge travel route and hard-coded fallback coordinates (`1100,2600`). Layer 2 is disabled until the actual forge location/API is verified. Layer 1 remains unverified and must not be represented as reliable.
- Added static regression assertions for unknown durability fail-safe and absence of guessed forge coordinates.
- Commits: source `2d9d8aa82a328e3cea2bf437f2c024333aa5ac96`; tests `a2b9600e0e6c7c20cbdde028a7bea6d0fa98c2a4`.
- Workflow run #36 completed successfully after the durability/repair safety changes and handoff update.

## Offline audit findings (2026-12-12)
- Found and fixed a Pre-Flight false-positive: it previously accepted `NC.MapWin.open`, `NC.Maps.go`, or `NC.Travel.go` even though the verified instant-warp path requires `NC.MapWin.kit.warpOf/warpTo`.
- Found and fixed missing explicit failure when no Uncle Coco travel command exists; the routine now stops before waiting for a shop that cannot be reached.
- Strengthened return-map verification to use the actual map code in `NC.game.mapId`, avoiding display-name parsing mismatches.
- Static regression assertions were added for these cases. These are code-level fixes, not live-game validation.

## Important caveats / outstanding work
- The updated warp code has NOT yet been exercised in a live game session. It needs one controlled test to confirm the mapId transition is observed and that the game API call is compatible with the helper's call context.
- The durability data extraction in `getGameData()` (`P.equip/equipped/gear`, `dur/durability`, `maxDur/maxDurability`) is speculative and unverified against actual player data.
- Repair layer 1 remains unverified against live game behavior: `NC.CraftGo.open('repair')`, `#cg-all`, and repair completion checks need confirmation before calling the feature reliable. Repair layer 2's guessed forge route and hard-coded coordinates were removed/disabled; do not re-enable without verified game API/location.
- Durability detection no longer treats missing/unrecognized equipment data as 100%; it tracks `durabilityKnown`, returns unknown when no supported value is found, and stops automation safely in that case.
- UI requirements still need audit against the original v1.1.1 source/spec: minimized circular dot/button, drag and persisted panel position, viewport boundary behavior, Uncle Coco travel/purchase flow, exact repair threshold behavior, and complete Pre-Flight behavior.
- The existing static tests mainly check source patterns. Passing them does not prove game DOM/API behavior.
- The README previously described warp as `MapWin/.mw-pin/.mw-warp` with fallbacks. That statement is obsolete; the corrected description must refer to `NC.MapWin.kit.warpOf/warpTo` and mapId verification.

## Recommended next steps (minimize scans)
1. Do not run another broad scan. Continue auditing the current userscript and tests offline; durability/repair safety commits `2d9d8aa...` and `a2b9600...` are covered by successful workflow run #36 at branch head `c4ec2115...`.
2. For warp, request only one controlled in-game test after the owner installs the updated branch build: attempt a destination already discovered and affordable; confirm the actual destination and resulting `NC.game.mapId`. Never trigger a warp during a read-only diagnostic.
3. Audit durability/repair code against source/API evidence. If a field or selector is not confirmed, make the feature fail-safe and clearly report unverified status rather than pretending repair succeeded.
4. Audit UI parity and Uncle Coco purchase path against the original v1.1.1 source and owner requirements.
5. Update this handoff after every meaningful implementation or test milestone so a new chat can resume without repeating scans.

## Instructions for a new ChatGPT chat
Read this file first, then inspect the active PR #2 branch and current workflow state. Treat the confirmed findings above as established facts. Continue the project from the current branch; do not redo the live-game discovery work unless new evidence contradicts it. Keep the owner informed in Thai, one small diagnostic request at a time, and never merge without explicit approval.


## Start/preparation gate update (2026-12-12)

- Updated userscript on `work/v1.2.1-feature-parity`; latest known source commit: `20708be016c3e1f275afd3c41b3eeb2cf7c2587b`; userscript blob: `aae3273a7f2ac51089c928fcaa72c5141f7094ef`.
- The Start handler is now asynchronous. It no longer clicks the game's Auto control immediately.
- On Start, it checks that character data is ready, character is not dead, target map resolves through `NC.MAPS`, and the verified warp API is available.
- If the character is outside camp, it requests the verified camp warp and requires `NC.game.mapId`/camp state to confirm arrival before continuing.
- It fails closed if weapon durability cannot be read, or if camp weight is at/above the configured limit. In these cases the assistant does not enable itself or release the character to hunt.
- Once these initial gates pass, it enables the assistant routine but leaves game Auto untouched. The existing camp routine is responsible for repair/potion handling and only calls the Auto toggle after it verifies return to the target map.
- Confirmed NPC objects/coordinates from the owner's latest read-only diagnostic: Uncle Coco `NC.game.world.shop` at (1604, 2562); forge NPC `NC.game.world.forge` at (2715, 2896); cook NPC `NC.game.world.cook` at (3400, 2076). These are game-world coordinates, not geographic coordinates. Use live object references rather than hard-coded positions. Source: owner-provided diagnostic file `0003(6).txt`.
- Important remaining caveats: durability field extraction is still unverified; repair panel action `NC.CraftGo.open('repair')` / `#cg-all` is not live-verified; Uncle Coco travel/buy calls are not fully verified. The existing `NC.Shop.called(game)` implementation only checks whether Coco is available/summoned; it is not a travel command. Do not represent the shop route as confirmed.
- No live-game test has been performed for this update. Do not claim runtime success. Check workflow runs for the new commits before reporting CI status.
- Next priority: replace speculative shop travel with a confirmed route/interaction using `NC.game.world.shop` and verified game APIs; then verify repair API and Auto button state. Do not request another broad F12 scan.


### Follow-up hardening after initial start gate

- Latest userscript commits: `657d49c6948e405adcdacacba025f31069b6cbf1` (track whether weight is actually known) and `9cab187e5dd84e17ca8f41eca2a3a8905ef4c2c0` (show unknown weight distinctly in UI).
- `getGameData()` now returns `weightKnown`; a genuine 0% reading remains valid, while missing data stays unknown instead of silently becoming 0%.
- Start is blocked when weight is unknown, in addition to unknown durability and weight at/above the configured maximum.
- Panel displays `ไม่ทราบ` rather than `null%` when weight cannot be read.
- Static string assertions were checked for the start gate and weight-known behavior. GitHub returned no workflow runs for the latest PR commit query; do not report CI as passed. No live-game testing has been done.


### Explicit unresolved safety item

- The game's Auto control on/off state has not yet been identified from a verified DOM/API signal. The new Start path no longer clicks Auto immediately, but it also does not forcibly turn Auto off if the player had already enabled it manually before pressing Start. Before calling the start workflow fully safe, identify a reliable read-only Auto-state signal and enforce Auto-off during preparation. Do not guess from button text/classes without live evidence.


## Auto-state and preparation fail-closed update (2026-12-12)

- Current PR #2 head after this update: `7adda5dd9e0a50be497465c1e9902d0742b70989`.
- Userscript safety commit: `c200d26237e23a143d278b2a46f007779d34f2cf`; userscript blob: `885d323475c420f9b68b089f7aa3e0b90400426f`.
- Static test updates: `6004481aa2b56e3477f60b2eb9725fec106e8199`, followed by `7adda5dd9e0a50be497465c1e9902d0742b70989`.
- Removed blind `triggerAutoOnce()` toggling. The helper now looks for the game's Auto button and only changes it when the standard `aria-pressed` attribute explicitly reports `true` or `false`; after a click it polls and verifies the requested state. If the button is absent or has no explicit state, it does not click.
- Start now explicitly requests Auto OFF and stops before preparation if that state cannot be confirmed. After verified preparation and return to the target map, it requests Auto ON and reports failure if it cannot confirm the state.
- Channel switching now requests Auto OFF before changing channel and only requests Auto ON again after the channel change is verified.
- Removed the unsafe interpretation of `NC.Shop.called(game)` as a travel command. That function only checks whether Coco is available/summoned. Removed speculative `NC.Vend.walkToCamp` fallback too.
- Disabled automated Uncle Coco travel/purchase and repair-panel clicking until their actual routes, controls, and completion signals are verified. If potions are insufficient or repair is needed, the routine fails closed and does not return the character to hunt.
- Important consequence: this is deliberately conservative. Automatic shop, repair, and Auto activation may stop with a clear warning if the game does not expose a verified signal. Do not describe those flows as complete until live-tested.
- Workflow lookup for the latest PR commit returned no run. Do not claim CI passed for this update. No live-game test was performed.
- Next: check the actual Auto button's `aria-pressed` behavior in one read-only observation (do not click it just to inspect); verify exact repair and Coco route APIs from source/observed behavior. Then run the project's syntax/security workflow and update this handoff again.


### Validation follow-up

- Workflow run #64 failed because the static test still expected the removed `targetRed/targetBlue` purchase implementation. Userscript syntax passed; static assertions failed due to stale test expectations.
- Updated `tests/security-check.mjs` to remove those obsolete assertions. Latest code/test commit at the time of validation: `fe3d3a846b6211119ae61f4917e18e952d14fed6`.
- GitHub Actions run #67 completed successfully on that commit (syntax and static security checks). This validates syntax/static assertions only; it does not validate live game behavior.
- PR #2 remains open and Draft, based on `work/v1.2.0-security-hardening`. Do not merge or modify `main`.


### Restore original documented shop and repair actions with verification

- Source commit: `96ae2a0c82c562c5ebc59c512f812cfe972bd1b4`; test commit: `cc33dff0256c281efac3198591e4c541d343dd66`; README commit: `3a9ef8a1e1efa05cff27e0761307bfab68d49c68`.
- Audited the uploaded original `nightcamp-helper-v1.1.1.txt` and `README-v1.1.1.txt` in the Library. They explicitly document the Coco route `NC.QUI.press('wc:coco:go')`; restored this known original route. Removed `NC.Shop.called(game)` and `NC.Vend.walkToCamp` as travel fallbacks. The original source also uses `NC.Shop.buy` and the `[data-cart]` / `[data-cgo]` shop controls; the current implementation checks the resulting potion counts before proceeding.
- The original v1.1.1 source uses `NC.CraftGo.open('repair')` and `#cg-all`. Restored this flow with additional guards: the repair button must exist, be enabled and visible; after clicking, the helper requires a known durability value at/above the configured threshold before returning to the target map. This is based on original project source, but still requires controlled live-game validation.
- Static test run #74 passed on code/test commit `cc33dff0256c281efac3198591e4c541d343dd66`: userscript syntax and static security assertions passed. This does not prove the live game accepts the shop or repair actions.
- Auto-state remains fail-closed: only act on a button with explicit `aria-pressed` state, and verify after toggling. If the live game does not expose this attribute, Auto remains untouched and the helper reports the issue.
- Current branch remains `work/v1.2.1-feature-parity`; PR #2 is still Draft and unmerged; `main` is unchanged.


## New requested feature: distant ground-item pickup with dash

- User requested: while scanning for items dropped on the ground, if an item is far from the player, the helper should walk toward it and use dash with a 3-second dash cooldown.
- Design intent:
  1. Scan live ground drops and normalize each candidate to stable identity, map, coordinates, and availability/ownership state.
  2. Measure player-to-drop distance using game-world coordinates (not geographic coordinates).
  3. Keep normal walking for nearby drops; for distant drops, use the game's verified movement route and dash action.
  4. Enforce a global minimum 3000 ms between dash activations; never issue repeated dash calls while an earlier movement action is unresolved.
  5. Re-scan/revalidate the selected drop after each movement segment/dash; abandon if it disappeared, was collected by another player, became unreachable, or map/player state changed.
  6. Select one target deterministically (e.g. reachable nearest candidate) with hysteresis/cooldown to prevent target oscillation; prioritize survival/preparation and stop pickup when dead, returning to camp, overweight, or automation is stopping.
  7. Confirm pickup by observing the drop disappear and/or inventory increase; do not claim success based only on reaching coordinates.
- Not implemented yet: current userscript scan found no established ground-drop collection loop or verified dash API/schema. Do not invent object names, selectors, or dash calls.
- Required next evidence: one read-only snapshot while a ground item is visible containing player coordinates, the drop object/DOM representation and coordinates, and the game's dash method/state. Prefer a narrow scan of known world collections and visible drop nodes rather than a broad dump.
- Dash interval requested by user: 3 seconds (3000 ms minimum).
- New diagnostic result 0003(7).txt confirms #af-onoff exists but has no aria-pressed, aria-label, or data-state; #mb-auto is absent. Therefore the current fail-closed Auto helper will not click the game Auto button. Need inspect the button's actual class/state transitions or game-side Auto state API before enabling it; do not weaken the guard by blindly toggling.


## HUD usability update (2026-12-13)
- Updated `nightcamp-helper.user.js` on the existing PR #2 branch.
- HUD now uses a lighter translucent background with backdrop blur, can be dragged from its header, can be resized with the browser's native resize handle, and persists left/top/width/height in localStorage (`nc_helper_ui_bounds`).
- Dragging is clamped so at least part of the window remains reachable within the viewport. Stored bounds are clamped on restore.
- Source commit: `83b61e12a8f1134b8bbf3a59e1bb10e28f97368a`.
- No live-game test or CI run has yet been performed for this commit.
- Durability caveat remains: current extraction scans all equipped items, not a confirmed weapon-only slot/schema. Do not claim weapon-specific detection is fixed. Existing below-threshold return/repair path only works when the current extraction reports a known value; repair API and completion still need live verification.
- Auto toggle remains fail-closed because the latest user diagnostic showed `#af-onoff` without a verified state attribute. Do not instruct the owner to expect automatic Auto activation until this is resolved.


## Auto toggle fallback update (2026-12-13)
- Updated `nightcamp-helper.user.js` commit `fb74249f4a23c1dfe1bd1165b7828c69fbf51a73`.
- The game Auto button diagnostic found `#af-onoff` but no `aria-pressed` state. Start now requires the user to ensure the game's Auto is OFF; if state is unknown, it asks for explicit confirmation before proceeding. It then tracks the helper-controlled state and checks for a DOM signature change after each toggle rather than blindly clicking from an unknown initial state.
- This is a best-effort DOM-state fallback, not live-game verified. If the game's button does not visibly change its DOM signature on toggle, helper reports that it could not verify the command and stops that action. Weapon-only durability extraction remains unresolved.
- Branch only: `work/v1.2.1-feature-parity`; do not merge PR or touch `main` without explicit user approval.


## Live Auto button discovery and fix (2026-12-13)
- User's live DevTools screenshot and console output identify the actual game toggle as `button[data-a="autoT"]`; `data-a="autoS"` is only the settings button and must not be clicked for farming.
- When Auto is ON, the live button is `class="ghost ay on"` and contains `<span data-f="afon">ON</span>`, with `aria-label="ออโต้ฟาร์ม (Z)"`.
- Updated `nightcamp-helper.user.js` on `work/v1.2.1-feature-parity`:
  - Prefer `[data-a="autoT"]` in `getGameAutoButton()`.
  - Read ON from the verified `on` class / ON label.
  - Treat the verified `autoT` toggle without `on` as OFF.
  - Start now refuses when Auto is ON and refuses if the button is missing; it no longer asks the user to guess/confirm the state.
  - After toggling, poll the actual game state and only report success when it matches the requested state.
- Commits: initial state-reader fix `ff6676df3b697410c75ab318eefe8d7a6b3e2e71`; OFF-state refinement `7f17620cae5073a5c084f408ed889dc3d6711128`.
- This is based on a real ON-state snapshot. The OFF interpretation (absence of the `on` class on the verified `autoT` toggle) is a code-level inference and still needs a live ON→OFF→ON test.
- Durability extraction remains speculative and weapon-only schema is not verified. Do not claim automatic weapon repair is live-tested.
- Branch only: `work/v1.2.1-feature-parity`; PR #2 remains unmerged; do not touch `main`.


## Confirmed durability API and weapon-only repair integration (2026-12-13)
- Live DevTools inspection confirmed `NC.game.player.dur` is the authoritative durability map keyed by equipment slot. `NC.DurWarn.lows()` reads `self().dur` and joins slot keys against `player.equip`; `NC.DurUI.rows()` returns equipped item rows including `slot`, `pct`, and copy `c.u`.
- `NC.DurUI.press(g, copyId)` is the supported repair action: when not near the forge it invokes the game's `walkForge('repair')` route and returns false; when near it sends a repair request for that exact item copy. `NC.DurUI.near(g)` confirms forge proximity.
- Updated helper durability detection to read only `player.dur.weapon` / the `DurUI.rows()` row with `slot === 'weapon'`. Removed guessed `dur/durability/maxDur` properties and generic warning-selector inference.
- Updated repair flow to identify the equipped weapon copy, use the game's walk-to-forge flow, wait for proximity, repair only that weapon via `DurUI.press(game, copyId)`, and verify the weapon durability reaches the configured threshold before returning to farming.
- Static/source-level change only. Must live-test one below-threshold weapon case, forge approach, repair request, and post-repair verification. No merge; main remains untouched.


## Current authoritative project status — 2026-12-13
Read `PROGRESS_REPORT.md` for the user-facing milestone report. This section supersedes older statements above wherever they conflict.

- Active branch: `work/v1.2.1-feature-parity`; PR #2 remains Open/Draft against `work/v1.2.0-security-hardening`. Never merge without explicit permission; `main` remains untouched.
- Latest source/test commit before the report-only documentation commits: `c6618bc75f143fc01b6267e37572cd6ee836f815`. GitHub Actions runs #101 and #102 passed on that commit. These validate syntax/static checks only, not live gameplay.
- HUD code currently supports translucent/blur styling, drag from header, resize, and persistence of panel bounds. The circular minimized/floating-dot mode still needs to be checked/completed.
- Auto: actual toggle is `button[data-a="autoT"]`; `data-a="autoS"` is settings. User supplied a live ON snapshot showing class `on` and `[data-f="afon"] = ON`. Current reader uses those signals and treats the verified toggle without `on` as OFF. ON has been observed; a full live OFF/ON transition test remains outstanding. Start checks Auto before preparation and defers enabling it until preparation and verified target-map return.
- Durability: live DevTools inspection confirmed `player.dur` and the `NC.DurUI` API. The current source reads only the equipped weapon row from `NC.DurUI.rows()`, walks to the forge using `NC.DurUI.press(game, copyId)`, repairs that weapon copy, and verifies the threshold. API structure is confirmed; actual travel/repair/completion is not yet live-tested.
- Preparation code includes map warp verification through `NC.MapWin.kit.warpOf/warpTo` and `game.mapId`, plus the Coco route and potion purchase flow. These require controlled live-game verification.
- Ground-drop pickup and dash remain intentionally unimplemented/paused pending narrow evidence for drop schema and dash API.
- Old notes above that say durability extraction is speculative, repair uses `NC.CraftGo.open('repair')` / `#cg-all`, or Auto depends on `aria-pressed` alone describe earlier revisions and are superseded by the current source/API findings. Do not repeat them as current behavior.
- Keep reports explicit about the distinction between code present, API observed, CI passed, and gameplay tested.


## Temporary durability-check bypass for live testing (2026-12-13)
- User requested temporarily bypassing durability detection at Start so the rest of the helper can be tested in-game while durability detection is investigated separately.
- Source commit: `a1ec3e611b11656871c1f84cb28489cb0d3f1f89` on `work/v1.2.1-feature-parity`.
- Removed the Start preflight hard-stop for `durabilityKnown === false` and removed durability from the camp readiness rejection condition. Character readiness/dead state, camp location, target map/warp API, Auto-OFF verification, and weight checks remain enforced.
- When durability is unknown, repair is not attempted because the helper cannot safely determine whether repair is needed or identify the equipped weapon. Other preparation/monitoring flows can proceed.
- This is an explicitly temporary test mode. Do not claim durability monitoring or automatic weapon repair works while the value is unreadable. Restore the durability gate after fixing the live read path.
- No live gameplay result is claimed yet. `main` remains untouched; PR #2 remains unmerged.

- Follow-up status-message fix: source commit `6992e85a7ec66bc512253ed0a682c9e6ba3ef756` changes the recurring unknown-durability warning to an explicit temporary-test-mode message. It is informational; routine continues, while repair is skipped when durability is unknown.


## 2026-12-13 — stale durability warning fix
- Found a second, older durability warning in the HUD refresh path (`durabilityEl && !data.durabilityKnown`) that still displayed the pre-test-mode wording even after the routine status was updated.
- Removed that stale status write. The temporary test-mode status remains responsible for explaining that durability checks/repair are skipped while other readiness and automation steps continue.
- Auto safety gate is unchanged: Start requires the in-game Auto toggle to be OFF and verified before preparation. This prevents the character from moving before readiness checks. User must turn Auto OFF in the game once before pressing Start.
- Commit: `9a2c77427d00e9e8dca05f30a6ced2d3e2415281`. Live gameplay still requires user verification.


## 2026-12-13 — HUD missing after test-mode warning edit
- Root cause: the previous edit removed the `if` condition but accidentally left an `else if` in `runRoutine()`, causing a JavaScript parse error. The whole userscript therefore failed to load, so the HUD disappeared.
- Fixed the conditional and suppressed the old durability warning during temporary test mode.
- Corrected `@updateURL` and `@downloadURL` to point to the active feature branch instead of `main`, preventing Tampermonkey update metadata from pulling the wrong branch.
- Fix commit: `8ad770148d10480cfa04c574cd6cc9609ba05b5c`.
- `main` remains untouched. Live browser/game verification is still pending.


## 2026-12-13 — HUD still missing: version bump and early initialization
- The prior syntax error is fixed in the branch source. The userscript metadata still said version `1.2.1`, however, so an update flow could retain the same-version installed script instead of replacing it.
- Bumped userscript version to `1.2.2` and added an explicit guarded `ensureUI()` call before the polling interval. HUD creation no longer waits for the first game-data polling cycle; initialization errors are logged clearly.
- Commit: `383c418484c752856e90bbfc14257e606a8cece0`.
- Test branch only; `main` untouched. No live browser verification yet.


## 2026-12-13 — HUD version label correction
- Confirmed script metadata was already `@version 1.2.2`, but the visible HUD title and Telegram test message still hard-coded `v1.2.1`.
- Updated both visible labels to `v1.2.2`. This is a display-label correction; gameplay behavior is unchanged.


## 2026-12-13 — Auto OFF false-positive fix
- Found `readGameAutoState()` checked the `on` CSS class before the game's explicit `[data-f="afon"]` label.
- Changed precedence: explicit `ON`/`OFF` label first; CSS class is only a fallback when the label is absent. This prevents a stale `on` class from blocking startup when the game label says `OFF`.
- No other routine behavior changed. Requires live-game verification.


## 2026-12-13 — Auto hidden-label false positive fix (v1.2.3)
- User-provided live DOM showed `data-a="autoT"`, class `ghost ay`, and `[data-f="afon"]` text `ON` with `hidden=""`.
- Root cause: `readGameAutoState()` read hidden label text as active ON. It now ignores hidden/invisible labels and uses the visible label or active class; for `autoT` with neither ON marker, state is OFF.
- Bumped userscript metadata to 1.2.3 so Tampermonkey can detect the update. Live test still pending.


## 2026-12-13 — Uncle Coco travel API correction (v1.2.4)
- Live DevTools evidence: `NC.QUI.press(ev, o)` is a pointer-drag handler; passing the string `'wc:coco:go'` was an invalid call. The visible `#qu-bcoco` element is a shop window, not proof that the player has reached the NPC.
- Live evidence confirms `NC.Shop.npc` is Uncle Coco at camp coordinates `(1604, 2562)`, `NC.Shop.talk === 240`, and `NC.Shop.canTrade(game)` is the authoritative range check. `NC.Travel.go(game, target)` accepts a target object and starts travel.
- v1.2.4 replaces the invalid Quick UI call with `NC.Travel.go(game, {map: game.mapId, x: npc.x, y: npc.y, r: talk - 20})`, waits up to 60 seconds for `NC.Shop.canTrade(NC.game)`, then buys and verifies potion counts. It refuses to start if Auto is on and aborts if the map changes or trade range is not reached.
- Static regression checks updated. This is based on observed API signatures/coordinates; actual walking, purchase, and return-to-farm still require live-game verification. No merge; `main` untouched.


## 2026-12-13 — Fix Coco potion purchase IDs and server confirmation (v1.2.5)
- User-provided live API inspection confirmed catalog item IDs are `red` and `blue`; `potion` and `sppotion` are inventory property names, not shop item IDs. Previous purchase calls could not select catalog items.
- Updated purchase calls to use `NC.Shop.buy(game, 'red', count)` and `NC.Shop.buy(game, 'blue', count)`.
- Purchases are serialized because the game rejects a second transaction while `shopBuy` is pending. Each batch is capped at the API limit of 100 and the helper waits for the authoritative inventory total to increase by the requested amount before sending the next batch.
- A `true` return from `Shop.buy` is treated only as request acceptance, not purchase success. If inventory does not confirm within 30 seconds, the helper stops without retrying to prevent duplicate purchases and does not return to farming.
- Bumped userscript version to 1.2.5. Static review only; actual server acknowledgement and inventory update still require in-game confirmation. `main` untouched; PRs not merged.


## 2026-12-13 — One-click shop confirmation after game update (v1.2.6)
- User confirmed the updated game no longer uses the former two-step OK + confirm flow; purchase now requires only one final confirmation click.
- Live DOM evidence identifies the purchase confirmation control as the visible, enabled `button[data-cgo="1"]` with exact text `ยืนยันซื้อ`.
- v1.2.6 waits for exactly one matching visible confirmation button after `NC.Shop.buy()`, clicks it once, then waits for the authoritative potion inventory increase before continuing. It stops safely if the button is missing or ambiguous and never retries a purchase automatically.
- Bumped userscript metadata and visible version labels to 1.2.6. Static review only; in-game purchase and server inventory update still require user verification. Branch `work/v1.2.1-feature-parity` only; `main` untouched and PRs not merged.


## 2026-12-13 — Shift dash cooldown and HUD version refresh (v1.2.7)
- User clarified that the in-game dash key is Shift and it must have a 3-second delay.
- Added guarded Shift keydown/keyup dispatch while the helper is enabled, the player is alive on the selected farm map, and the game's Auto control is confirmed ON. Dash requests are throttled to one every 3000 ms; the Shift key is released after 90 ms. It avoids dispatch while an input/select/textarea/contenteditable control has focus.
- Fixed stale HUD heading behavior: if an older `#nc-helper-ui` already exists when the new script initializes, its title is refreshed to v1.2.7 instead of returning without updating it. New HUD instances also show v1.2.7.
- Updated static checks for Shift/cooldown and HUD refresh. Synthetic keyboard events may be ignored by game code that requires trusted physical input; live dash behavior still needs in-game verification. Branch `work/v1.2.1-feature-parity` only; `main` untouched and PRs not merged.

- CI validation run 176 completed successfully: userscript syntax check and static security checks passed after removing two obsolete potion-target assertions from the test file. This is not a live-game dash test.


## 2026-12-13 — Shift dash clarified: distant loot only (v1.2.8)
- User clarified Shift is for running toward distant dropped items only, not continuous/periodic use during ordinary farming.
- Removed the unconditional dash invocation from the farming routine. The existing Shift dispatcher is now dormant; it must not be reconnected until the game's dropped-item target and distance can be identified reliably.
- The former 3-second cooldown is only a rate limit if/when a valid distant-loot target is detected; it is not a dash schedule.
- Bumped userscript/HUD version to 1.2.8 and updated static regression checks. No live-game test is claimed. `main` untouched; PRs not merged.


## 2026-12-13 — HUD collapse/expand and immediate farm Auto (v1.2.9)
- Added a header minimize control that hides the panel and leaves a floating circular ⛺ button; clicking the circle restores the panel. Collapse state persists in localStorage, and the existing draggable/resizable panel bounds remain unchanged.
- Fixed the post-preparation return sequence: after `warpToMap()` confirms the target farm `mapId`, the helper requests game Auto immediately. Removed the fixed 4.5-second wait that previously left the character idle and exposed on high-level maps.
- Auto is still held OFF during camp preparation; it is enabled only after the target map is confirmed. If the map is not confirmed, Auto is not enabled.
- Added static regression checks. GitHub Actions run #201 passed syntax and static security checks after the final source change; live gameplay verification is still pending. Branch `work/v1.2.1-feature-parity`; `main` untouched and PRs not merged.


## v1.3.0 — ขายวัสดุที่ขายได้ทุกครั้งที่กลับค่าย
- เพิ่มขั้นตอนขายวัสดุผ่านปุ่มเกม `button[data-sellall="1"]` ในแท็บขาย ก่อนซื้อยา ณ ลุงโกโก้
- ใช้ปุ่ม "ขายวัสดุทั้งหมด" ของเกม ซึ่งทำงานผ่านตัวกรองการขายของเกมเอง; ผู้ช่วยไม่กดปุ่มขายอุปกรณ์รายชิ้น `data-sellg` หรือ `data-sellk` เพื่อหลีกเลี่ยงการขายอุปกรณ์สำคัญ
- ย้ายการเรียกเดินไปลุงโกโก้ให้อยู่ทุกครั้งที่เตรียมตัวจากค่าย แม้ไม่ต้องเติมยา เพื่อให้ขายวัสดุที่ขายได้ก่อนวาร์ปกลับฟาร์ม
- หลังคลิกขาย รอการเปลี่ยนแปลงยอดเหรียญหรือจำนวนวัสดุ หากยังยืนยันผลไม่ได้จะหยุด ไม่ซื้อยา/ไม่วาร์ปกลับฟาร์ม
- เวอร์ชัน 1.3.0; static regression checks เพิ่มแล้ว; ต้องยืนยันผลขายจริงในเกมก่อนถือว่า live-tested. `main` ไม่ถูกแก้และ PRs ยังไม่ merge.

- GitHub Actions run #210 (`49013580566`) ผ่านทั้ง Check userscript syntax และ Run static security checks; ยังไม่มีผล live gameplay จากผู้ใช้


## v1.3.1 — ใช้แดชต่อเนื่องระหว่างฟาร์ม
- เรียก Shift dash ในรอบเฝ้าระวังฟาร์มทุกครั้งที่เข้าเงื่อนไข enabled, target map, alive และ Auto ON; ไม่ต้องตรวจระยะของตกใกล้/ไกล
- ลดคูลดาวน์ฝั่งผู้ช่วยจาก 3,000ms เป็น 1,500ms ให้ตรงกับรอบ polling; คูลดาวน์จริงของเกมยังเป็นตัวกำหนดการแดชที่ทำงานได้
- ตรวจโค้ดแล้ว userscript ไม่มีระบบออกคำสั่งโจมตีหรือสกิลแยก; การตี/สกิลทำโดย Auto ของเกม จึงไม่ปรับ delay ฝั่งเกมโดยเดา/ฝืนคูลดาวน์
- CI และ live gameplay verification สำหรับ v1.3.1 ยังรอผล; `main` ไม่ถูกแก้และ PR ยังไม่ merge.

- GitHub Actions run #226 (`49014237362`) ผ่าน Check userscript syntax และ Run static security checks; ยังไม่ได้ยืนยันผลในเกมจริง


## Emergency safety update — v1.3.2 (2026-12-13)
- Disabled helper-initiated synthetic Shift dash. The game-native dash activation path and target-direction semantics were not verified; the helper must not emit random dash inputs.
- Coco camp-return sale flow now fails closed if the sell tab cannot be uniquely located/opened, or if the sell-all-materials control cannot be uniquely located. Potion purchase is blocked on those failures; the routine returns false so the caller must not resume farming/warp.
- If the sell tab is confirmed open and the game's sell-all button explicitly reports value 0, the helper treats this as no currently sellable materials and proceeds with potion purchase.
- If a positive sale is shown, the helper clicks only the sell-all-materials control and requires authoritative coins increase or materials decrease before buying potions.
- CI/live gameplay verification pending. Do not claim the changes are tested in-game.


## 2026-12-13 — v1.3.2 CI verification update
- Latest source commit `3f0c36884db0092e869b11af249099d7a2b8a4b1` has a successful GitHub Actions push run: run #268 (`49025449200`), workflow “Validate userscript”, conclusion `success`.
- This supersedes the earlier failed validation runs (#254, #259, #263), which were caused by stale/mismatched static-test assertions; the latest run is green.
- v1.3.2 safety state remains: helper-generated Shift dash is disabled; camp return requires the game's sell tab and sell-all control to be uniquely identified; sale confirmation is required before potion purchase when a positive sale amount is shown; explicit zero sale amount is treated as no sellable materials.
- CI success confirms automated syntax/static checks only. Camp sale, potion purchase, return-to-farm flow, and HUD behavior still need live gameplay confirmation. `main` untouched; no PR merged.


## v1.3.2 hotfix follow-up — repair sell amount parsing
- Found a concrete regression in the sell-all UI parser: the regular expressions for digits and whitespace were double-escaped in the userscript source, so the displayed sale amount could not be parsed. The routine then returned false before potion purchases and the return-to-farm step.
- Corrected the expressions to use JavaScript regex digit/whitespace classes and added static regression assertions for both patterns.
- New source commit `1cc4e449d2f7dbd2f869411d57deaae223c259e6`; test commit `e2425217fdf4691096f55e425ffe6c1af6d9b4ba`. Awaiting CI and live in-game verification. This fix addresses the confirmed parser defect; it does not yet prove the sale UI's live text format matches the parser.
- `main` untouched; no PR merged.


## 2026-12-13 — v1.3.4 Coco failure diagnostics
- User reports the combined status “ขายวัสดุ/ซื้อยาไม่สำเร็จ”; user suspects the sale stage.
- Confirmed code defect: `visitUncleCocoAndBuy()` sets stage-specific failure messages, but `runRoutine()` overwrote them with one generic sale-or-potion error.
- v1.3.4 removes that overwrite. The HUD now retains the exact stage message (e.g. sell tab not opened, sell-all button missing, sale result unconfirmed, or potion confirmation failure).
- This is a diagnostics correction only. It does not prove the underlying sale action works. The sale flow still needs live-game evidence before claiming success.
- v1.3.3 already changed the sell-all activation to `realClick(sellAllButton)`; that behavior is not yet confirmed in live gameplay.
- Do not merge to main. Test only on `work/v1.2.1-feature-parity`.


## 2026-12-13 — v1.3.5 เข้าใกล้ลุงโกโก้มากขึ้น
- ผู้ใช้แจ้งว่าระยะยืนเดิมห่างลุงโกโก้เกินไป ต้องการให้เดินเข้าไปประชิดมากขึ้นก่อนคุย/ขาย
- ข้อมูล DevTools เดิม: `NC.Shop.talk = 240` คือระยะสูงสุดที่ `canTrade` ยอมรับ; `NC.Travel.go` ใช้ `target.r` เป็นเกณฑ์หยุดเดิน (ค่าเริ่มต้น 90; `clickMove` 12)
- v1.3.4 ตั้ง `r` เป็น `talk - 20` หรือประมาณ 220 หน่วย จึงยืนห่างเกินความต้องการ
- v1.3.5 ลดเกณฑ์หยุดเดินเป็น `r: 28` เพื่อให้เข้าใกล้จุด NPC มากขึ้น โดยยังใช้พิกัด NPC จาก `NC.Shop.npc` แบบไดนามิก ไม่ hard-code พิกัด
- เพิ่ม static assertion สำหรับระยะ 28; ยังต้องทดสอบการเดินจริงในเกมก่อนยืนยันว่าระยะเหมาะสมและไม่ติดการชน/เส้นทาง
- ไม่ได้แก้ลำดับเปิดบทสนทนา/แท็บขายใน commit นี้; `main` ไม่ถูกแก้และ PR ไม่ merge.


## 2026-12-13 — v1.3.6 Coco shop + two-click material sale
- User confirmed by live play that the game's **Sell all materials** action requires two clicks; this is separate from potion purchase, which still uses one explicit `ยืนยันซื้อ` click.
- Game source evidence in diagnostic `00012.txt`: first `data-sellall` click arms `allArmed`; the second click invokes `b.sellGoods(...)`. The shop refreshes after each click, so the helper must query a fresh DOM button before the second click.
- v1.3.6 now opens the shop with the same `NC.HUD.panel('shop', true)` call used by the game's native Uncle Coco talk handler, assigning its return value to `game.paused`. Proximity alone (`NC.Shop.canTrade`) is not treated as proof that the shop is open.
- Sale flow: open shop -> select Sell tab -> first click arms -> re-query the fresh sell-all button and verify tab + displayed amount -> second click -> verify coins increased or materials decreased. If any check fails, stop before buying potions or warping. No equipment-sale buttons are used.
- Source commit: `aa6decd9222edd26bd29b07e8483fe88191fc777`.
- Static/CI validation and live test of this exact version are pending. `main` untouched; no PR merged.


## Sell-all refresh regression — 2026-12-13
- Root cause confirmed in v1.3.6: after the first click, the fresh-button lookup used double-escaped regular expressions `/\\\\s+/g` and `/(\\\\d+)\\\\s*$/`. These match literal backslash sequences rather than whitespace/digits, so the refreshed sell-all button could not be recognized and the routine stopped with the refresh diagnostic.
- Fixed both expressions in v1.3.7. Added explicit regression assertions for the fresh button label normalization and fresh amount parser, plus negative checks against the double-escaped forms.
- Source commit: `522e71725eb753138879115d6ab6793eac78a086`; regression-test commit: `4b7614b18dfec7ca47e78fc5aac29bdab7325c9f`.
- Scope remains limited to the two regexes and test coverage. The sale still uses the game's two-click flow, re-queries the refreshed DOM, and verifies coin/material changes before continuing. No live-game verification has yet been performed.


## Emergency death recovery — v1.3.8 (2026-12-13)
- Death is now handled as a priority path: wait for the real visible #p3f-go control and click it exactly once as soon as it appears.
- Require the player to be alive and NC.game.mapId === 'camp' before proceeding.
- Resolve the saved STATE.targetMap through NC.MAPS, call the confirmed NC.MapWin.kit.warpOf/warpTo path, and require the exact target map ID before restoring Auto.
- This emergency path deliberately bypasses the normal camp repair / Uncle Coco sell / potion routine so the player can return to the previous farm map quickly after death. It does not claim repairs or potion supplies were refreshed.
- If respawn, target resolution, or warp verification fails, stop the helper rather than falling through into the normal camp routine.
- Added static regression assertions for one-click respawn, camp verification, direct farm warp, Auto restoration, and bypassing camp services.
- Live gameplay remains unverified until the owner tests death recovery in-game. main untouched; PRs not merged.


## Sale control selector + version refresh — v1.3.9 (2026-12-13)
- Confirmed from game diagnostic 00012.txt that the native handler resolves the sale-all action with [data-sellall], not the narrower button[data-sellall="1"].
- Updated helper lookup to use the game's exact [data-sellall] selector; only this native materials-sale control is clicked, not equipment/gift/kind sale controls.
- Waits 250 ms after the first arm click before re-querying the live sale control; reads the last numeric amount from the control text rather than requiring digits to be the final characters.
- Bumped metadata and HUD to v1.3.9 to force the userscript manager to recognize the new build.
- Sale still requires live-game verification; CI checks only static code. If HUD still reports 1.3.7 after installing v1.3.9, the browser is executing a stale/duplicate userscript copy.

- CI verification: GitHub Actions run #352 (`49030539250`) completed successfully; syntax and static security checks passed. This does not replace live-game sale testing.


## Experimental Attack Speed Booster — v1.4.2 (2026-12-13)
- Replaced the old always-on calibration hook with an opt-in booster toggle and 10 selectable levels (1.00× to 1.09×); default state is OFF and persists in localStorage.
- Hook returns the original game calculation unchanged while OFF; while ON it multiplies the numeric `NC.aspdOf` result by the selected factor. Turning OFF restores the original hook result without uninstalling the chain wrapper.
- The UI is created on both first HUD render and legacy HUD refresh. No changes were made to Auto Farm, movement, or death recovery.
- Important limitation: `aspdShown()` already clamps the displayed stat to 190, so the HUD value cannot verify real attack cadence. The `NC.aspdOf` result semantics and actual life-steal/attack-frequency effect are not yet confirmed. This build is experimental; start with a low level and turn it OFF immediately if attacks or movement behave abnormally.
- Source commits: `c3fe390b94a137806b3297017c277dd0b0331edd`, `aab4ab98362eec83157c4f72f5625884ad73f491`, `ad574171c23f47b8b8df4c4c64fac12bd90881b7`. CI run #387 passed syntax and static security checks (commit `df01f3668d856eba2f30c1a3e192a37be21f240d`). Live gameplay remains unverified. `main` untouched; no PR merged.


## Death-recovery warp investigation — 2026-12-13

- Owner reported: after returning to camp, the helper reports warp failure and `mapId` does not change. The helper must remain stopped on failure.
- Audited the current `warpToMap()` and confirmed it called the verified `NC.MapWin.kit.warpTo(id)` but discarded any returned Promise/result, then only polled `NC.game.mapId`. This could hide asynchronous request rejection or pending state.
- Updated userscript to v1.4.4 on `work/v1.2.1-feature-parity`:
  - preserve the verified `warpOf/warpTo` route; no speculative alternate warp API;
  - call methods with their owning `kit` context;
  - await a returned Promise (up to 8 seconds) while still supporting fire-and-forget game builds;
  - extend map transition observation to 20 seconds;
  - report origin/destination map IDs, warp cost, API return state, and current dead state when no transition is observed;
  - surface thrown/rejected errors and eligibility details in HUD;
  - reject ambiguous destination-name matches;
  - correct the doubled-backslash whitespace regex in return-to-camp button text matching.
- Updated static regression checks to match v1.4.4 and cover async warp result handling and diagnostics.
- Static syntax check and the security-check assertions passed in the editing session.
- **Not live-game verified.** The owner must keep the helper stopped until a controlled test is explicitly requested. This change improves async handling and diagnosis; it does not prove the game server accepts the warp request.


## 2026-12-17 — v1.4.5 static-test alignment and audit
- Audited the active implementation on `work/v1.2.1-feature-parity`; the current userscript is v1.4.5 (blob `e9474a5be9f43883e8b17a3c58d66e9d4a7111fa`). The separate movable HUD experiment on `fix/phase1-ready-gated` is read-only diagnostics and is not the main automation build.
- Found the static security test still pinned to v1.4.4 in two assertions (userscript metadata and refreshed HUD title), even though the source had already advanced to v1.4.5. This caused a false CI failure; no runtime defect was implicated by those two assertions.
- Updated only `tests/security-check.mjs` to assert v1.4.5. A follow-up source-vs-test audit found no remaining failing regex assertions.
- GitHub Actions run #49867885665 on commit `bcf0dfba3f559e1b195e8085f5c8389e4a6b95c4` completed successfully: userscript syntax and static security checks passed.
- This is static validation only. It does not prove the warp recovery, sale, potion purchase, repair, dash, or full farm loop works in a live game. Do not claim live-game success.
- `main` remains untouched; no PR was merged. Continue on this branch and preserve fail-safe behavior where game state/API is not verified.
