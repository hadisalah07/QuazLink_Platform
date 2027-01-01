# QuazLink AI Reel & Video Ad Node — Agent Knowledge Base

> **Owner:** `reel-video-lead` (`C:\Users\Mohamed\.gemini\config\plugins\QuazCode-CoWork\skills\reel-video-lead\SKILL.md`)  
> **Node ID:** `reel_video`  
> **Isolation Mandate:** Completely decoupled from `whatsapp`, `facebook`, `instagram`, and `tiktok` nodes.

## 1. Architecture Map

- **Backend Isolated Node:** `apps/api/src/services/nodes/reel-video-node.ts`
  - Clean contract wrapper over `videoAdService.ts` with validation, structured logging, and zero social-platform coupling.
- **Desktop Runner Isolated Node:** `apps/desktop-agent/src/executor/nodes/reel-video-node.ts`
  - Implements `IPlatformNode` (`platform = 'reel_video'`), registered in `node-registry.ts`.
  - Does NOT touch Playwright social tabs, cookies, or selectors belonging to WhatsApp/Facebook/Instagram/TikTok.
- **Script & Render Engine:** `apps/api/src/services/videoAdService.ts`
  - AI Director: `gemini-3.8-flash` (with deterministic fallback if key missing or transient `503`).
  - Renderer: Remotion CLI (`ProductAd10s`, `--codec=h264`, `--concurrency=2`, timeout `180s`).
  - Output dir: `/data/downloads/videos/` on VPS (`https://app.quazlink.site/downloads/videos/<filename>`), or `apps/remotion-video/out/` locally.
- **Video Template:** `apps/remotion-video/src/ProductAd10s/ProductAd10s.tsx`
  - 7 toggles: `showBadge`, `showBrandHeader`, `showPrice`, `showDiscount`, `showFeatures`, `showCtaButton`, `showWebsite`.

## 2. Current Status & Pending Items

- [x] `8e92075`: Remotion `ProductAd10s` template + Gemini AI direction + 7 toggles + `POST /api/ai/video-ad` + Workflow UI toggles.
- [x] Local demo rendered: `apps/remotion-video/out/RealProductAd10s_AI.mp4` (`6 MB`).
- [x] Isolated `reel_video` node wrappers created on both API and Desktop Runner + dedicated `reel-video-lead` agent assigned.
- [x] **Local-First Runner Rendering (v26.10.28):** Dedicated `render:*` WS protocol (`gateway.ts` + `ws-client.ts`), HMAC-signed HTTP binary upload (`POST /api/reel-video/upload/:renderId`), zero-bloat `VideoRenderWorker` (installed Chrome/Edge + lazy-downloaded `ffmpeg.exe` into `~/.quazlink/bin/`), and calm royalty-free product-mood ambient music synthesizer (`reel-audio.ts`: `warm` / `luxury` / `tech` / `upbeat`). Verified locally: 1080×1920 10s MP4 in 33.0s (`2.06 MB`).
- [ ] **Future Ideas:** Optional `local://render/<id>` zero-bandwidth handoff to downstream publishing jobs on the same PC, additional vertical templates, and self-hosted Cairo `.woff2` font embedding.

## 3. Lessons & Engineering Rules

1. Never couple video rendering or AI script logic inside social publishing nodes (`whatsapp-node.ts`, `facebook-node.ts`, `instagram-node.ts`, `tiktok-node.ts`).
2. Always return a structured `ReelVideoNodeResult` even when rendering fails or Remotion is unavailable (`REMOTION_UNAVAILABLE` / `RENDER_FAILED`), so upstream workflows never crash.
3. Always pass `--props=<tempFile>` and unlink the temp JSON in `finally` to prevent shell escaping bugs with Arabic text and disk clutter.
4. Keep `showPrice` / `showDiscount` enforcement both in the Gemini prompt AND in the returned script fields (defense in depth).
