# Android wrapper — next pass (NOT built yet, NOT proven on device)

- Same codebase: the web UI (`index.html`, `style.css`, `app.js`, `ballistic-math.js`, `version.json`) is bundled as Android assets and served through **WebViewAssetLoader's https `appassets.androidplatform.net` scheme — never `file:///android_asset`** (module/file-origin scripts silently fail in WebView).
- Boot-stage markers: `lib loaded → core opened → bridge ready → UI loaded`. The web UI already writes these stages to `localStorage bd_boot`; the Android shell must additionally write them to a plain file in the app's files dir (`files/boot-stages.txt`) from the native side, so a launch crash is diagnosable from the last stage reached. Native/JNI init failures degrade to a plain on-screen message, never a process crash.
- Signing: RELEASE builds only, signed with this app's own permanent keystore kept **outside the repo** at `~/workspace/ballistic-dope-keys/` (password in the file beside it, never in the repo). Do not ship a debug-signed build. (Keystore not yet generated — generate it in the Android pass and record the signer SHA-256 fingerprint in the release notes.)
- Update push: Android build checks the hosted `version.json`; the in-app banner shows ONLY that update's changelog.
- Status: **unproven-on-device.** Nothing is "done" for Android until it has cold-launched on Chad's Samsung Galaxy S23+.
