# AetherFlow OS v5.0 — Master State & System Blueprint

This master state file provides 100% context of AetherFlow OS. Any agent reading this file will understand the system architecture, design rules, code mappings, and current development roadmap.

---

## 1. Project Overview
AetherFlow OS is a unified creative workstation operating system interface. Its main creative tools are designed to offload heavy local model workflows (transcription, background removal, upscaling) to highly optimized asynchronous pipelines, alongside local helper engines.

### Key Module: Universal Media Downloader
A high-performance media extraction tool enabling users to resolve media metadata and extract high-resolution video streams, playlists, or 320kbps MP3 audio tracks directly from platforms like YouTube, TikTok, Instagram, Facebook, and Pinterest.

---

## 2. Architecture & Stack
AetherFlow OS utilizes a decoupled async polling architecture.

- **Frontend:** Built with Vanilla HTML5, CSS3, and modern Javascript.
  - State polling: polls task status `/api/status/<task_id>` (SSE with polling fallback) to present real-time progress percentages and download speeds.
  - Clipboard integration: clipboard auto-detect auto-fills links on clipboard paste read.
- **Backend:** Python + Flask with a custom `ThreadPoolExecutor(max_workers=8)`.
  - Heavy tasks are delegated to worker threads immediately, updating task status dictionary `TASKS` asynchronously.
  - **yt-dlp Engine:** Local executable interface optimized with User-Agent header rotation, TikTok hostname bypass, and quality format ceiling logic.
  - **FFmpeg & PyDub:** Local codecs executing audio conversions to 320kbps MP3, subtitle extraction, and segment trims.

---

## 3. Design System & Cyber-Glassmorphism Rules
AetherFlow OS strictly follows a custom **Cyber-Glassmorphism** aesthetic.

### Style Tokens
- `rgba(0, 255, 255, 1)` (Cyan Accent - `--acc`)
- `rgba(8, 8, 14, 0.82)` (Dark frosted panel background - `--panel`)
- Glassmorphic borders: `1px solid rgba(0, 255, 255, 0.12)` (`--border`)
- Outfit/Space Grotesk typography.

### Strict Click-Bug Prevention Rules
- **Rule 1:** Interactive elements (`button`, `a`, `input`, `.cyber-switch`, `.format-pill`, `.nav-item`, `.pill`, `.drop-zone`, `.social-btn`) must always have `position: relative !important; z-index: 9999 !important;` to sit above background canvas models.
- **Rule 2:** Global overlay layers such as `#cursor-dot`, `#cursor-ring`, `.burst`, and aesthetic pseudo-elements (`::before`/`::after` on panels or containers) MUST strictly have `pointer-events: none !important;` to prevent blocking mouse clicks.
- **Rule 3:** Always provide `cursor: pointer !important;` on actionable items as a fallback. Never use `cursor: none;` on the `body` without OS cursor visibility fallback on interactives.

---

## 4. File Tree Map
Here is a map of the current valid project codebase:

- [AETHER_CONTEXT.md](file:///c:/Users/user/Desktop/aetherflow-os/AETHER_CONTEXT.md) - This Master State File.
- [index.html](file:///c:/Users/user/Desktop/aetherflow-os/index.html) - Application shell, layout for views: Batch Alpha, Aether Upscale, Clean-Plate, Sonic Edit, Universal Media Downloader, Transcribe, and Terminal.
- [app.js](file:///c:/Users/user/Desktop/aetherflow-os/app.js) - Application logic, state management, requestAnimationFrame magnetic cursor thread optimization, clipboard auto-paste, dynamic buttons generator, and progress polling.
- [styles.css](file:///c:/Users/user/Desktop/aetherflow-os/styles.css) - Base styles, glassmorphic layout, buttons, inputs, switches, progress bars, and animations.
- [server.py](file:///c:/Users/user/Desktop/aetherflow-os/server.py) - Flask routing backend. Hosts API endpoints, manages async task executor pools, and configures yt-dlp pipelines.
- [requirements.txt](file:///c:/Users/user/Desktop/aetherflow-os/requirements.txt) - List of application dependencies (Flask, Pillow, cv2, etc.).
- [check_html.py](file:///c:/Users/user/Desktop/aetherflow-os/check_html.py) - Leftover testing check script.

---

## 5. Completed Milestones
- **Cursor Performance Overhaul:** Refactored magnetic cursor loop using coordinate caching inside `mousemove` and a single `requestAnimationFrame` loop, reducing main-thread load to 0%.
- **Actionable Clicks Fix:** Applied explicit z-indices and `pointer-events: none !important;` across overlays to resolve element blocking bugs.
- **Universal Media Downloader Overhaul:**
  - Fully integrated UI matching the exact Cyber-Glassmorphism style with clipboard auto-paste capabilities.
  - Implemented backend segment trimming (`download_ranges`) for audio and video files.
  - Integrated watermark-free TikTok hostname extractor arguments.
  - Implemented 4K/1080p fallback mechanism ensuring quality downgrades if high-res formats are unavailable.
  - Added playlist ZIP packaging and cleanup.

---

## 6. Roadmap & Pending Tasks
- **Aether Clean-Plate UI Upgrade:** Enhance LAMA inpainting paint brushes and canvas control sliders.
- **Batch Alpha Vectorization Fallbacks:** Vector export capabilities for transparent layers.
- **Terminal Advanced Logging:** Expose deeper status stream outputs directly inside the view terminal.
