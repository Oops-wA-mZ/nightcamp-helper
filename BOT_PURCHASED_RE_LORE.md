# NightCamp Bot — Reverse Engineering Handoff

Updated: 2026-12-22
Repository: Oops-wA-mZ/nightcamp-helper
Working branch: work/v1.2.1-feature-parity

## Mission

Analyze the NightCamp bot the user purchased, identify its real control architecture, and develop an independently maintainable implementation. The GitHub project `nightcamp-helper` is an experimental project only; it is NOT the purchased bot and must not be treated as its source code.

The only file supplied by the seller so far is `LOADER_FOR_REVIEW.txt`, also previously surfaced as `Pasted text.txt`. The current conversation's materialized copy was confirmed to be 58,741 bytes and begins with a Tampermonkey userscript header:
- name: NightCamp Bot Loader
- version: 1.12.10
- update URL: `https://ncbot-test.onrender.com/loader/nightcamp-loader.user.js`

Do not upload the seller's loader, license material, tokens, cookies, or session credentials to this repository. Keep the original file private.

## Findings recorded from static analysis

### Loader / decoding
- Prior static analysis reported a decoding pipeline involving Base64, data-chunk reordering, and an RC4-like XOR stream transform.
- The decoded JavaScript is inspected as text; do NOT execute it, call `eval()`, inject it into a page, or run the userscript.
- Previous analysis reported two principal encoded data sets in Normal mode and a separate Classic-mode data set.
- Previous analysis reported decoded output sizes of approximately 34,171 bytes (Normal) and 1,563 bytes (Classic), and 103 decoded string-table entries. These measurements and extraction should be independently rechecked from the original file before relying on them as final facts.

### Server communication
Previously identified endpoints:
- `/api/public-info`
- `/api/auth`
- `/api/heartbeat`
- `/api/logout`
- `/api/party/sync`
- `/api/respawn/report`
- `/api/respawn/list`

The auth flow was observed to accept or return payload-related fields such as `encPayload`, `payload`, or `payloadGzip`. The loader has a function/path described as `decryptSessionPayload()` and a payload injection path described as `injectPayload()`. This indicates that the principal bot implementation may be delivered by the server rather than embedded in the supplied loader.

The loader also uses session/device/license-related values. Never expose or commit actual values.

### Remote command path
A previously inspected `/api/party/sync` response handler checks for `d.cmds`, then passes each command to `window.__ncEnqueueCmd(c)` and calls `window.__ncFlushCmds()` when available. It may also set `window.__ncPartyLeaderHint`.

This proves a command handoff point exists in the loader. It does NOT yet prove the command schema, dispatcher implementation, or that arbitrary code execution is possible through command objects. The definitions of `__ncEnqueueCmd` and `__ncFlushCmds` have not yet been located in the supplied loader.

### Other previously observed loader features
- `attemptAuth()` was identified as an authentication/payload acquisition path.
- `stopBot()` was identified as a shutdown path.
- `syncPartyNow()` was identified as a party synchronization path.
- `ensureRespawnApi()` was identified as a respawn-related setup path.
- The loader reports operational telemetry and device/session/environment metadata. Treat all such data as sensitive.

### Classic-mode snippet
A small Classic-mode decoded snippet was previously described as polling for `window.NC && NC.Mobile` and calling `NC.Mobile.set` when available. The snippet alone is not sufficient to characterize the full Classic payload or all its behavior.

## What is NOT yet obtained or proven

- The server-delivered bot Payload itself has NOT been obtained as a separate file.
- No verified full implementation of the command dispatcher has been found.
- No verified independent Movement engine has been found.
- No verified Combat / target-selection / attack engine has been found.
- No verified Skill/Item controller or complete Travel controller from the purchased bot has been extracted.
- Do not describe the decoded loader/bootstrap code as the complete bot or Combat Engine.

## Important separation

1. **Purchased bot:** the seller-provided loader described above; primary reverse-engineering target.
2. **Server-delivered Payload:** likely fetched after authentication; still missing.
3. **GitHub `nightcamp-helper`:** user's experimental helper code only. It may be useful as a future development workspace, but is not evidence of the purchased bot's implementation.

## Next investigation steps

1. Re-open the private original `Pasted text.txt` / `LOADER_FOR_REVIEW.txt` and reproduce the decoding statically. Record exact encoded blob boundaries, transform order, key/nonce derivation inputs, and decoded output hashes/sizes. Never publish secret values.
2. Map every call site and definition related to `decryptSessionPayload`, `injectPayload`, `attemptAuth`, `__ncEnqueueCmd`, and `__ncFlushCmds`.
3. Inspect the Classic snippet completely and document exactly what it does, without assuming it represents the full bot.
4. Determine whether the purchased loader contains any controller logic beyond bootstrap, licensing, telemetry, party sync, and payload loading.
5. If the Payload is not embedded locally, continue only with authorized local copies or test captures that the user is entitled to inspect. Do not bypass server authentication or extract another party's secrets.
6. Once legitimate Payload source is available, map modules in this order: Bot Controller; Movement; Combat/target selection; Skill/Item; Map/Travel; recovery/respawn.
7. Keep findings evidence-based. Mark each claim as verified, probable, or unknown.

## Handoff instruction for the next chat

Start by reading this file. Continue analyzing the purchased bot's private loader, not the experimental helper. The immediate target is to trace the payload decrypt-and-inject boundary and locate the command dispatcher or determine whether those definitions exist only in the missing server payload. Ask the user for the original file only if it is not available in the new conversation/library; do not ask them to contact the seller as the default next step.

