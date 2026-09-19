# AetherFlow OS — Master State & System Blueprint

This master state file provides full architectural context of **AetherFlow OS**, owned and developed by **Amr Mohamed Mahmoud**.

---

## 1. Project Overview
AetherFlow OS is a unified creative workstation operating system interface. Its main creative tools offload heavy local model workflows (transcription, background removal, upscaling) to optimized asynchronous Python thread pools.

### Core Modules
1. **Kinetic & Batch Alpha:** Background removal using `rembg` (U2-Net).
2. **Aether Upscale:** 4x image upscaling using Real-ESRGAN / PyTorch.
3. **Aether Clean-Plate:** Interactive canvas inpainting using OpenCV algorithms.
4. **Sonic Edit:** Audio silence removal and crossfading using `pydub`.
5. **Aether Transcribe:** Speech-to-text using `openai-whisper`.
6. **Universal Media Downloader:** Multi-platform media extractor using `yt-dlp` and `FFmpeg`.
7. **Omni-Campaign:** Generative social media post creation using Google Gemini API.

---

## 2. Architecture & Stack
AetherFlow OS utilizes a decoupled async polling architecture:

- **Frontend:** Vanilla HTML5, CSS3, and JavaScript.
  - State polling: task status `/api/status/<task_id>` to present progress percentages and status logs.
  - Clipboard integration: auto-detect media links on paste.
- **Backend:** Python + Flask with a custom `ThreadPoolExecutor(max_workers=8)`.
  - Heavy tasks are delegated to worker threads asynchronously.
  - **yt-dlp Engine:** Cross-platform executable interface with fallback formats.
  - **FFmpeg & PyDub:** Audio conversions and segment trimming.

---

## 3. Design System & Cyber-Glassmorphism Rules
AetherFlow OS follows a custom **Cyber-Glassmorphism** aesthetic:

### Style Tokens
- `rgba(0, 255, 255, 1)` (Cyan Accent - `--acc`)
- `rgba(8, 8, 14, 0.82)` (Dark frosted panel background - `--panel`)
- Glassmorphic borders: `1px solid rgba(0, 255, 255, 0.12)` (`--border`)
- Outfit / Space Grotesk typography.

### Strict Interaction & Click Rules
- **Rule 1:** Interactive elements (`button`, `a`, `input`, `.cyber-switch`, `.format-pill`, `.nav-item`, `.pill`, `.drop-zone`, `.social-btn`) sit above canvas layers with `position: relative !important; z-index: 9999 !important;`.
- **Rule 2:** Global overlay layers such as `#cursor-dot`, `#cursor-ring`, `.burst`, and aesthetic pseudo-elements strictly have `pointer-events: none !important;`.
- **Rule 3:** Fallback `cursor: pointer !important;` on actionable items.

---

## 4. File Tree Map (Post-Cleanup Baseline)
- [AETHER_CONTEXT.md](file:///c:/Users/user/Desktop/aetherflow-os/AETHER_CONTEXT.md) - System Blueprint & Master State.
- [index.html](file:///c:/Users/user/Desktop/aetherflow-os/index.html) - Application UI shell and layout views.
- [app.js](file:///c:/Users/user/Desktop/aetherflow-os/app.js) - Application logic, state management, cursor tracking, and API polling.
- [styles.css](file:///c:/Users/user/Desktop/aetherflow-os/styles.css) - Cyber-Glassmorphism design tokens and layout rules.
- [server.py](file:///c:/Users/user/Desktop/aetherflow-os/server.py) - Flask API backend, ThreadPoolExecutor, ML model pipelines, and task manager.
- [requirements.txt](file:///c:/Users/user/Desktop/aetherflow-os/requirements.txt) - Python dependency specification.
- [AETHERFLOW_RUN.bat](file:///c:/Users/user/Desktop/aetherflow-os/AETHERFLOW_RUN.bat) - Smart Windows launcher.
- [Dockerfile](file:///c:/Users/user/Desktop/aetherflow-os/Dockerfile) & [docker-compose.yml](file:///c:/Users/user/Desktop/aetherflow-os/docker-compose.yml) - Container runtime environment.

---

## 5. Completed Baseline & Cleanup Milestones
- **Baseline Cleanup Executed:** Purged obsolete backup files (`*.bak`, `old styles.css`, `check_html.py`) and cleared temporary task outputs in `temp_workspace/`.
- **Branding Reconciliation:** Standardized project identity to Amr Mohamed Mahmoud and removed outdated organizational references.
- **Documentation Baseline:** Created `PROJECT_STATE.md`, `ARCHITECTURE.md`, and `CHANGELOG.md`.

---

## 6. Author & Maintainer
- **Owner & Developer:** Amr Mohamed Mahmoud
