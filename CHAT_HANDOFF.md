# NightCamp Helper — Chat Handoff

Last updated: 2026-12-15

Repository: https://github.com/Oops-wA-mZ/nightcamp-helper

> New ChatGPT sessions: read this file before making changes. Continue from the existing project and evidence; do not restart discovery or assume that static checks prove live-game behavior.

## 1. Project goal

Build a userscript for NightCamp with this intended workflow:

1. Monitor character and inventory state.
2. Return to camp when needed.
3. Navigate to NPCs dynamically.
4. Sell items.
5. Buy small HP/SP potions to target inventory quantities.
6. Repair equipment.
7. Craft potions.
8. Warp back to the farming map.
9. Resume farming.

## 2. GitHub files by phase

### Phase 1 — Ready Gated
Branch: `fix/phase1-ready-gated`

https://github.com/Oops-wA-mZ/nightcamp-helper/blob/fix/phase1-ready-gated/nightcamp-phase1-ready-gated.user.js

### Phase 2 — Basic Controls
Branch: `feature/phase2-basic-controls`

https://github.com/Oops-wA-mZ/nightcamp-helper/blob/feature/phase2-basic-controls/nightcamp-helper-phase2.user.js

### Phase 3A — Live Inspector
Branch: `feature/phase3a-live-inspector`

https://github.com/Oops-wA-mZ/nightcamp-helper/blob/feature/phase3a-live-inspector/nightcamp-live-inspector-phase3a.user.js

### Phase 3B — Auto Buy Potions
Branch: `feature/phase3b-auto-buy-potions`

https://github.com/Oops-wA-mZ/nightcamp-helper/blob/feature/phase3b-auto-buy-potions/nightcamp-helper-phase3b-auto-buy-potions.user.js

### Phase 3C — Dynamic NPC Tracker
Branch: `feature/phase3c-dynamic-npc-tracker`

https://github.com/Oops-wA-mZ/nightcamp-helper/blob/feature/phase3c-dynamic-npc-tracker/nightcamp-helper-phase3c-dynamic-npc-tracker.user.js

### Phase 3D — Navigation Engine
Branch: `feature/phase3d-navigation-engine`

https://github.com/Oops-wA-mZ/nightcamp-helper/blob/feature/phase3d-navigation-engine/nightcamp-helper-phase3d-navigation-engine.user.js

These files exist on their respective branches. Their presence on GitHub does not mean all phases are merged into `main` or that every feature has passed live-game testing.

## 3. Current status

| Phase | Purpose | Status |
|---|---|---|
| 1 | Ready Gated | File exists on GitHub; consult its branch and handoff notes for detailed verification status. |
| 2 | HUD + Basic Controls | File exists on GitHub; do not assume every control is verified in live gameplay. |
| 3A | Live Inspector | Built and used for inspecting game DOM, events, canvas, and game state. |
| 3B | Auto Buy Potions | Small red/HP and blue/SP potion purchasing works in the user's test. **Do not modify this phase unnecessarily.** |
| 3C | Dynamic NPC Tracker | User confirmed it detects all NPCs. Actual NPC-movement change detection has not yet been tested because the game had not updated NPC positions. |
| 3D | Navigation Engine | Prototype exists, but the character did not move in the user's test. Movement integration is unresolved. |

## 4. Critical project rules

- Never hard-code NPC world coordinates. The game developer frequently changes NPC positions.
- Read current NPC objects and coordinates dynamically from `window.__nc.game.world`.
- Keep phases isolated. Do not modify a working phase unless required and agreed.
- **Do not modify Phase 3B** while investigating Phase 3D.
- Do not connect automatic potion buying to navigation until Phase 3D has demonstrated reliable movement in the live game.
- Navigation must have an immediate STOP control.
- Do not claim runtime success based only on syntax checks, static assertions, or successful GitHub commits.
- Work incrementally and ask for one small diagnostic at a time.

## 5. Phase 3B potion behavior to preserve

The potion system uses target inventory quantities: for example, if the target is 100 small red potions and 50 small blue potions, it buys only the shortage rather than buying the full target quantity repeatedly.

Only small potions are in scope:
- Small red potion asset: `assets/ic_potion.png`
- Small blue potion asset: `assets/ic_sppotion.png`

Do not buy medium or large potions. Keep the design extensible for other item types later, but do not disturb the working Phase 3B implementation.

## 6. Phase 3C NPC findings

The tracker reads `window.__nc.game.world` dynamically and was confirmed by the user to find all NPCs.

Previously observed world objects:
- Shop NPC Uncle Coco: `game.world.shop`
- Forge NPC: `game.world.forge`
- Cook NPC: `game.world.cook`

Previously observed coordinates are historical diagnostic values only. **Never use them as constants or fallback coordinates.** Always read the live object's current `x/y`.

## 7. Phase 3D — current movement investigation

### What was tried
The Phase 3D prototype scans NPC targets, computes a direction vector, writes `game.input.mx/my`, and provides a STOP button and a provider-oriented navigation API.

The user tested it and confirmed that the character did not walk. Do not ask the user to retry the same non-working prototype as if it were fixed.

### Evidence collected
- Right-click on the game canvas generated trusted pointer events.
- A diagnostic log showed that at the observed `pointerup` capture point, `input.mx/my` had changed and `player.moving` was true. This does not by itself prove which exact handler caused movement.
- Synthetic pointer events were untrusted and did not move the character. JavaScript-created events cannot be made trusted.
- Inspection of `pointer-listeners.txt` found a window `keydown` listener that adds pressed keys to a closure-local `held` Set, and a `keyup` listener that calls `held.delete(e.code)`.
- The user manually walked with WASD while watching Phase 3D diagnostics and confirmed that `input.mx/my` changes in response to key presses.

### Current hypothesis — not yet proven
The game likely derives movement input from the held-key state; directly assigning `input.mx/my` may only change a downstream value and may not initiate movement. The exact `held` mapping, update loop, and safe way (if any) to invoke movement from a userscript remain unknown.

### Next investigation
1. Continue from the existing listener evidence and inspect the relevant code path more completely.
2. Determine how the game maps held keys to movement input and whether there is a supported/accessible game API.
3. Test the smallest safe movement command.
4. Verify immediate STOP behavior.
5. Only then implement dynamic NPC navigation.
6. Keep the navigation controller generic so a future Party Target Provider can follow a moving party member after teleporting to them.

Do not assume synthetic keyboard events will work. Do not claim that direct mutation of the closure-local `held` Set is possible until proven.

## 8. Intended reusable navigation architecture

Use one shared navigation engine with pluggable target providers:

- NPC Target Provider
- Party Target Provider (future)
- Shared Movement Controller
- Arrival Detection
- Stop Controller

The target provider must supply a live target identity, current world coordinates, and map ID. Re-read moving targets dynamically rather than navigating to stale coordinates.

## 9. Immediate next task for the next chat

Start with Phase 3D. Review the existing Phase 3D source and the pointer/keyboard listener evidence already committed to the repository. Focus on understanding the game's actual keyboard movement path and the closure-local `held` Set.

Do not restart the project, repeat broad scans, or rewrite unrelated phases. Do not change Phase 3B. Make a small evidence-based change only after the movement mechanism is understood, then ask the user to test that specific change.

## 10. Repository workflow and safety

- Before editing a file, fetch its latest content and blob SHA from the correct branch.
- Make a targeted patch on the intended phase branch.
- Read the file back after writing and run a syntax check where applicable.
- Keep documentation and implementation status accurate.
- Do not merge branches or change `main` without the user's explicit approval.
- Do not commit credentials, bot tokens, or secrets.

---
This handoff summarizes the known project state as of 2026-12-15. If later code or test evidence conflicts with this document, inspect the newer evidence and update this file rather than blindly following stale notes.
