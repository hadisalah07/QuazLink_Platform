# QuazLink Platform — Mandatory System-Wide Agent Rules

## 🚨 MANDATORY RULE #1: ZERO-FORGET LIVE PLATFORM DEPLOYMENT AFTER EVERY RELEASE / UPDATE

> **STRICT SYSTEM-WIDE DIRECTIVE (APPLIES TO EVERY AGENT, SUBAGENT, AND SKILL IN QUAZLINK PLATFORM — NO EXCEPTIONS):**
> Pushing code to GitHub or creating a GitHub Release is **NEVER** considered "done".
> Whenever ANY application or component in `QuazLink_Platform` is updated or released (`Desktop Runner`, `QuazLink POS & ERP`, `QuazHome TV`, `Web Dashboard`, or `API`), the agent **MUST IMMEDIATELY DEPLOY THE NEW VERSION TO THE LIVE PRODUCTION PLATFORM (`164.68.115.239` / `https://app.quazlink.site`)** before reporting completion to the user!

### Mandatory Post-Update Release Pipeline (ALL 6 Steps Required — Never Skip Any Step):
1. **Sync All Version References Across the Monorepo:**
   - Update version numbers and download links in the app itself (`package.json` / `build.gradle.kts`, UI badges), `apps/api/src/routes/downloads.ts`, `apps/web/src/app/(dashboard)/download/page.tsx`, `apps/web/src/app/(marketing)/page.tsx`, `apps/web/src/app/downloads/[filename]/route.ts`, **AND BOTH POS update endpoints**: `apps/api/src/routes/pos.ts` (`api.quazlink.site`) **AND `apps/web/src/app/api/pos/updates/route.ts` (`app.quazlink.site` — primary endpoint polled by desktop POS clients!)** including exact `setupFileSize`, `portableFileSize`, `POS_RELEASE_DATE`, `POS_RELEASE_NOTES`, and `supportsSafeFastPatch`.
2. **Commit & Push to `main`:**
   - Commit and push all updated source & route files to `origin/main`.
3. **Publish GitHub Release (with Both Versioned & Canonical Filenames):**
   - Example for Desktop Runner: `QuazLink-Runner-Setup-vX.Y.Z.exe` + `QuazLink-Runner-Setup.exe`.
   - Example for POS: `QuazLink-POS-Setup-vX.Y.Z.exe` + `QuazLink-POS-Setup.exe` (+ Portable/Win7/Patch assets).
   - Example for QuazHome TV: `QuazHomeTV.apk` (+ versioned tag).
4. **Upload Binary Assets Directly to Live Production VPS (`/data/downloads/` on `164.68.115.239`):**
   - Upload via SFTP (atomic temp file -> `mv`) to `/data/downloads/` with BOTH the versioned filename and canonical filename.
5. **Sync Repo & Rebuild/Restart Live Production Containers (`web` & `api`) on `164.68.115.239`:**
   - `cd /data/quazlink-repo && git fetch origin main && git reset --hard origin/main`
   - `cd /data/coolify/services/n7serqao6hoykbzgragyiiif && docker compose build web api && docker compose up -d web api`
6. **End-to-End Live Verification on `https://app.quazlink.site`:**
   - Verify live marketing/download pages render the **new version string** (`curl -s https://app.quazlink.site/ | grep vX.Y.Z`).
   - Verify direct download URL returns **`HTTP 200 OK`** with exact matching `Content-Length` (`curl -sI https://app.quazlink.site/downloads/<filename>`).
   - Verify OTA update endpoint on **BOTH** `https://app.quazlink.site/api/pos/updates?currentVersion=<prev>` (the primary endpoint polled by desktop POS clients) **AND** `https://api.quazlink.site/api/pos/updates?currentVersion=<prev>` detects `hasUpdate: true` for older versions and `hasUpdate: false` for the new version with matching `latestVersion` and exact `assetSize`.
   - If the OTA JSON includes `patchUrl`, verify `curl -sI https://app.quazlink.site<patchUrl>` returns **`HTTP 200 OK`**; otherwise raise `supportsSafeFastPatch` threshold to the new version so older clients download the full sealed `Setup.exe`.

**VIOLATION POLICY:** Never tell the user an update/release is published until Step 4, Step 5, and Step 6 have succeeded on the live production platform `https://app.quazlink.site`.
