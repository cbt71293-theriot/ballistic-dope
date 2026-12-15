# Ballistic DOPE v0.1.0

Ballistic data logging (DOPE book) + ballistic formulas for hunting and long-range competition shooting. Single codebase, vanilla HTML/CSS/JS, no build step. The same files are the future Android WebView UI (see `docs/android.md`).

## Run it
- Web: `python3 -m http.server 8000` in this folder, open `http://localhost:8000/` — create an account, then sign in. (`admin` bootstraps an admin account on first sign-in with whatever password you set then; admin sees only the back end: user list, system log, audit trail, password-reset trigger.)
- Tests: `node tests/run-tests.js` → **17 passed, 0 failed**.
- MCP server (stdio): `node mcp-server.js` — tools: `zero_calculator`, `trajectory`, `convert_angle`, `energy`, `list_profiles`. Env: `BALLISTIC_USER`, `BALLISTIC_DATA_FILE` (per-user data JSON), `BALLISTIC_AUDIT_FILE`.
- HTTP API: `node api.js` (PORT env, default 8787) — `POST /api/zero | /api/trajectory | /api/energy | /api/convert`, `GET /api/version`. Optional Bearer tokens via `BALLISTIC_TOKENS`.

## What's in it
- **Short-range zero calculator (headline):** sight height, short distance, true zero distance, MV, BC (G1), scope click value/units, measured group offset → predicted print point at the short distance + exact correction in clicks and direction ("Dial UP 38 clicks, LEFT 19 clicks"), with every math step shown.
- **Trajectory table:** path, retained velocity, retained energy, wind drift (lag-time rule), dial MOA/MIL, 25/50/100 yd steps to 1,000 yd.
- **MOA ↔ MIL + click-value math**, **energy calculator** — every calculator follows Chad's DETAIL STANDARD: plain-English definitions, formula as actual math, worked example carried to the answer, how to track it.
- **Rifle profiles** (caliber, barrel, scope + click value, sight height), **load profiles** (bullet, weight, BC, MV, powder/charge), **stored zeros** per rifle+load, **DOPE session log** (date, distance, temp, wind, altitude, group, impact vs aim, corrections dialed, zero confirmation).
- **Stretch panel:** spin drift + Coriolis — clearly flagged APPROXIMATE / informational, not part of the core solver.
- **House standards scaffold, visible in the UI:** per-user logins with sealed per-user data namespaces; separate admin level; user profile screen (edit, change password, settings); API tokens create/revoke in profile (agent acts as that user, scoped to their data, agent actions audit-trailed); capped system log (200) + audit trail (who/what/when, field names only) viewable in-app and exportable in one tap (JSON download); in-app update check against `version.json` with a banner showing ONLY that update's changelog; boot-stage markers (`lib loaded → core opened → bridge ready → UI loaded`) with a plain-language error screen on failure, never a blank page.

## Ballistic model & the worked example (actual model output, not a rule of thumb)
Point-mass numeric integration (dt 0.0005 s), gravity 32.174 ft/s², G1 drag from BC via a Cd_G1(v) table; launch angle is solved by bisection so the bullet crosses the line of sight exactly at the zero distance.

Shipped worked example — sight height 1.5 in, shoot at 10 yd, true zero 100 yd, MV 2700 fps, BC 0.475, 150 gr:
- Launch angle solved: **0.0632°**
- **Group should print 1.12 in LOW at 10 yd** (predicted impact −1.12 in)
- Sample measured group 1.00 in below that print point and 0.50 in right → **Dial UP 38 clicks, LEFT 19 clicks** (1/4 MOA clicks = 0.0262 in each at 10 yd)
- Trajectory sanity: 2,153 fps retained at 500 yd, 10 mph full-value wind drift 11.78 in at 500 yd, muzzle energy 2,429 ft-lb.

Honest geometry note: the pure-geometry rule of thumb (sight height × (1 − short/zero) = 1.35 in low) overstates the drop because it ignores the launch angle needed to offset gravity drop at 100 yd (~2.5 in). The integrated −1.12 in is the physically consistent number; the app shows both and says which to trust. (An earlier 25 ft question Chad asked is the same geometry: a 100 yd zero prints low at closet distance, roughly sight-height low, corrected with clicks scaled by the distance ratio.)

## Limitations / not yet done
- **Local demo auth only:** passwords are SHA-256-hashed in browser localStorage and data is per-device. Production server-side auth, server-enforced scoping, and sync are the next pass. No secrets are in the code or repo.
- Drag uses a tabulated Cd_G1 approximation and standard sea-level air — no temperature/altitude density correction yet (conditions are logged in sessions; density correction is a planned pass).
- Wind drift is the lag-time approximation, standard for this class of solver, labelled as such.
- **Android: NOT built and unproven-on-device.** No APK in this pass. Plan, WebViewAssetLoader scheme, boot-marker file, and permanent-keystore discipline (keystore outside the repo, not yet generated) are in `docs/android.md`. Nothing here has cold-launched on Chad's S23+.

## Files
`index.html`, `style.css`, `app.js` (UI + auth + logging), `ballistic-math.js` (shared UMD math: web + Node), `mcp-server.js`, `api.js`, `version.json` (update manifest + changelog), `tests/run-tests.js`, `docs/android.md`.
