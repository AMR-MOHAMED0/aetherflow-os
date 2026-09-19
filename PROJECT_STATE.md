# AetherFlow OS — Authoritative Project State Baseline

**Document Version:** 1.0.0  
**Baseline Date:** 2026-09-13  
**Owner & Creator:** Amr Mohamed Mahmoud  
**Repository Remote:** `https://github.com/AMR-MOHAMED0/aetherflow-os.git`  
**Git Branch:** `main`  
**Git Commit:** `6f574ee4fde40f15ec716973b53f7fd2e2877430`

---

## 1. Project Identity
- **Project Name:** AetherFlow OS
- **Owner / Author:** Amr Mohamed Mahmoud
- **Current Development Stage:** Baseline Clean Workstation Suite (Post-Cleanup Baseline)
- **Purpose:** A high-performance local AI-assisted media production workstation suite combining video background removal, image upscaling, audio processing, canvas inpainting, multi-platform media downloading, speech transcription, and generative campaign drafting into a unified Cyber-Glassmorphism UI.

---

## 2. Current Architecture
AetherFlow OS relies on a decoupled async client-server model:
- **Frontend Layer:** Single-page Cyber-Glassmorphism UI built in Vanilla HTML5, CSS3, and modern JavaScript (`app.js`). Interacts asynchronously with Flask backend via REST endpoints and non-blocking task status polling (`/api/status/<task_id>`).
- **Backend Layer:** Flask server in Python (`server.py`) running a `ThreadPoolExecutor(max_workers=8)` async task processing engine.
- **Engine / ML Layer:**
  - **U2-Net / rembg:** Background matting via ONNX runtime execution.
  - **Real-ESRGAN:** 4x image upscaling accelerated by PyTorch CUDA (with CPU fallback).
  - **OpenCV TELEA / NS:** HTML5 canvas-driven image background reconstruction / inpainting.
  - **pydub & audioop-lts:** Millisecond-precision audio silence removal and crossfading.
  - **OpenAI Whisper:** Speech-to-text transcription engine (`openai-whisper`).
  - **yt-dlp Engine:** Multi-platform video/audio extraction with format downgrades, thumbnail acquisition, and segment slicing.
  - **Google Gemini API:** Optional campaign post generator for transcribed media.

---

## 3. Directory Structure
```
aetherflow-os/
├── _PROJECT_BACKUP_BEFORE_CLEANUP/  # Pre-cleanup snapshot (Git-ignored)
├── temp_workspace/                  # Runtime task storage (contains .gitkeep)
├── yt-dlp_win/                      # Bundled Windows binaries (ffmpeg.exe, yt-dlp.exe)
├── .dockerignore                    # Docker build exclusion rules
├── .gitignore                       # Git tracking exclusion rules
├── AETHERFLOW_RUN.bat              # Windows smart launcher script
├── AETHER_CONTEXT.md                # System Blueprint & Master State
├── ARCHITECTURE.md                  # Comprehensive Technical Architecture Specification
├── CHANGELOG.md                     # Revision and Cleanup Log
├── Dockerfile                       # Container build file (Python 3.11-slim + FFmpeg)
├── docker-compose.yml               # Container orchestrator specification
├── index.html                       # Workstation interface markup & view templates
├── app.js                           # Workstation state, UI interactions, and API driver
├── PROJECT_STATE.md                 # Authoritative baseline documentation (This file)
├── README.md                        # Primary project overview and setup instructions
├── README_DOCKER.md                 # Container deployment documentation
├── requirements.txt                 # Verified Python dependencies
├── server.py                        # Flask API server & ML pipeline task scheduler
├── styles.css                       # Cyber-Glassmorphism CSS design system
└── TODO.md                          # Project roadmap and cleanup verification checklist
```

---

## 4. File Inventory
| File / Path | Category | Role & Purpose | Status |
| :--- | :--- | :--- | :--- |
| `server.py` | Active | Flask API backend, ThreadPoolExecutor task engine, ML pipelines | ✅ Active |
| `app.js` | Active | UI logic, canvas interaction, clipboard handlers, API request driver | ✅ Active |
| `index.html` | Active | Application shell, glassmorphic layout, modals, dynamic panels | ✅ Active |
| `styles.css` | Active | Cyber-Glassmorphism styles, neon tokens, layout physics, responsive rules | ✅ Active |
| `AETHERFLOW_RUN.bat` | Active | Windows automated setup, venv activator, pip verifier, launcher | ✅ Active |
| `Dockerfile` | Active | Linux container specification (Python 3.11-slim + FFmpeg) | ✅ Active |
| `docker-compose.yml` | Active | Docker Compose orchestration file (Port 5000) | ✅ Active |
| `requirements.txt` | Active | Core Python package requirements | ✅ Active |
| `.gitignore` | Active | Git exclusion rules for backups, caches, venv, and binary tools | ✅ Active |
| `.dockerignore` | Active | Container build exclusion rules | ✅ Active |
| `README.md` | Documentation | Authoritative project description and setup instructions | ✅ Active |
| `README_DOCKER.md` | Documentation | Detailed Docker deployment and export guide | ✅ Active |
| `AETHER_CONTEXT.md` | Documentation | Master Blueprint for AI agents and maintainers | ✅ Active |
| `PROJECT_STATE.md` | Documentation | Authoritative state baseline (This Document) | ✅ Active |
| `ARCHITECTURE.md` | Documentation | System architectural specification and Mermaid flow diagrams | ✅ Active |
| `CHANGELOG.md` | Documentation | Revision history and cleanup records | ✅ Active |
| `TODO.md` | Documentation | Roadmap and development checklist | ✅ Active |

---

## 5. Runtime Flow
1. **User Launch:** User executes `AETHERFLOW_RUN.bat` (or `python server.py` / `docker compose up`).
2. **Environment Initialization:** Flask server starts up, verifies binary paths (`yt-dlp_win` or system PATH), creates `temp_workspace/`, and initializes the `ThreadPoolExecutor(max_workers=8)`.
3. **Browser Ignition:** Dashboard opens at `http://127.0.0.1:5000`. `app.js` initializes view state, attaches drop-zone handlers, attaches magnetic cursor loops, and prints system boot diagnostic log in the Terminal view.
4. **Task Dispatch:** User stages media (or submits URL) and clicks action button. `app.js` posts input payload to Flask backend endpoint (e.g. `/api/alpha`, `/api/upscale`, `/api/fetch`).
5. **Asynchronous Execution:** Flask generates a unique `task_id` (UUID), stores initial task state in `TASKS[task_id]`, submits task function to `ThreadPoolExecutor`, and returns `{ status: 'queued', task_id }` immediately to client.
6. **Polling Loop & Feedback:** `app.js` polls `/api/status/<task_id>` every 800ms. Server returns progress percentage, stage status, and logs.
7. **Task Completion:** When task completes, server saves output files to `temp_workspace/<task_id>/` and updates `TASKS[task_id]` status to `completed` with output URLs. Client UI renders download buttons or preview result.

---

## 6. Backend
- **Framework:** Flask 3.1.3 on Werkzeug
- **Concurrency Engine:** `concurrent.futures.ThreadPoolExecutor(max_workers=8)`
- **Task Registry:** Global in-memory dictionary `TASKS` mapping UUID -> Task Status Object
- **Endpoints Summary:**
  - `GET /` -> Serves `index.html`
  - `POST /api/alpha` -> Background removal (`rembg`)
  - `POST /api/upscale` -> 4x image upscaling (Real-ESRGAN)
  - `POST /api/clean-plate` -> Image inpainting (OpenCV TELEA/NS)
  - `POST /api/sonic` -> Silence removal & crossfade (`pydub`)
  - `POST /api/transcribe` -> Speech-to-text (`openai-whisper`)
  - `POST /api/fetch/resolve` -> Media metadata extraction (`yt-dlp`)
  - `POST /api/fetch/download` -> Media download & conversion (`yt-dlp` + FFmpeg)
  - `POST /api/omni-campaign` -> Social post generator (Google Gemini 1.5 Flash API)
  - `GET /api/status/<task_id>` -> Async task progress query
  - `GET /api/download/<task_id>/<filename>` -> Task output file delivery
  - `GET /api/stream/<task_id>` -> SSE progress stream fallback

---

## 7. Frontend
- **Tech Stack:** Vanilla JavaScript (ES6+), HTML5 Canvas, CSS3 Custom Properties.
- **Design System:** Cyber-Glassmorphism (`#020205` base, cyan `--acc: #00ffff`, frosted glass panels `--panel`).
- **Interactive Rules:** All actionable controls use `position: relative !important; z-index: 9999 !important;`. Overlay elements use `pointer-events: none !important;` to ensure clicks pass through.
- **Views:**
  1. `batch`: Kinetic & Batch Alpha
  2. `upscale`: Aether Upscale
  3. `clean-plate`: Canvas Inpainting Clean-Plate
  4. `sonic`: Sonic Edit Audio Engine
  5. `transcribe`: Aether Transcribe Speech-to-Text
  6. `downloader`: Universal Media Downloader
  7. `terminal`: System Status & Activity Terminal

---

## 8. AI / ML Components
| Model / Engine | Library / Framework | Purpose | Hardware Requirements | Loading Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **U2-Net** | `rembg` / `onnxruntime` | Background removal | CPU / CUDA | Lazy loaded on first request |
| **Real-ESRGAN** | `torch` / `RealESRGAN` | 4x Image Upscaling | PyTorch CUDA (CPU fallback) | Lazy loaded on first request |
| **Whisper Base/Large** | `openai-whisper` | Speech-to-Text | PyTorch CUDA / CPU | Lazy loaded on first request |
| **TELEA / NS Inpaint** | `opencv-python` | Canvas reconstruction | CPU | Instant (OpenCV core) |

---

## 9. Media Processing
- **yt-dlp Engine:** Dynamic URL resolution, playlist parsing, format selection (1080p, 4K, 320kbps MP3), TikTok hostname bypass, and quality fallback.
- **FFmpeg Codec Pipeline:** Cross-platform video/audio format conversion, segment extraction (`download_ranges`), stream merging, and thumbnail embedding.
- **PyDub Audio Engine:** Millisecond audio silence detection, chunk splicing, and crossfading (using `audioop-lts` on Python 3.13+).

---

## 10. Tools / Features Matrix
| Feature | Implementation File | Status | Dependencies | GPU / CPU | Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Batch Alpha** | `server.py` (`rembg`) | ✅ Implemented | `rembg`, `pillow` | CUDA / CPU | High resolution images require higher VRAM |
| **Aether Upscale** | `server.py` (`torch`) | ✅ Implemented | `torch`, `Pillow` | CUDA / CPU | Upscaling large batch images can be memory heavy |
| **Clean-Plate** | `server.py` (`cv2`) | ✅ Implemented | `opencv-python` | CPU | Mask must be painted accurately on canvas |
| **Sonic Edit** | `server.py` (`pydub`) | ✅ Implemented | `pydub`, `ffmpeg` | CPU | Requires FFmpeg binary on PATH |
| **Transcribe** | `server.py` (`whisper`) | ✅ Implemented | `openai-whisper` | CUDA / CPU | First run downloads model weights |
| **Media Downloader** | `server.py` (`yt-dlp`) | ✅ Implemented | `yt-dlp`, `ffmpeg` | CPU | Rate limiting by target sites (YouTube/TikTok) |
| **Omni-Campaign** | `server.py` (`requests`) | 🟡 Partial | `requests` | N/A | Requires user to supply `GEMINI_API_KEY` |
| **Universal Converter** | `server.py` (`Pillow`, `FFmpeg`) | ✅ Implemented | `Pillow`, `FFmpeg`, `pypdf`, `docx` | CPU | Lossless Any-to-Any format conversion for Image, Audio, Video, Document |

---

## 11. External Services
- **Google Gemini API:** Used optionally by Omni-Campaign to generate social posts from transcripts. Requires environment variable `GEMINI_API_KEY`. If unconfigured, returns placeholder posts.

---

## 12. Configuration
- **Flask Port:** 5000 (configurable in `server.py` / `AETHERFLOW_RUN.bat` / Docker environment)
- **Binary Directory:** `yt-dlp_win/` on Windows; system PATH on Linux/Docker
- **Task Workspace:** `temp_workspace/`

---

## 13. Environment Variables
- `GEMINI_API_KEY` (Optional): API Key for Google Gemini 1.5 Flash integration.
- `PORT` (Optional): Host listening port (default: 5000).
- `HOST` (Optional): Host listening interface (default: 127.0.0.1 locally, 0.0.0.0 in Docker).

---

## 14. Docker Configuration
- **Base Image:** `python:3.11-slim`
- **System Packages:** `ffmpeg`, `libgl1`, `libglib2.0-0`, `curl`, `git`, `build-essential`
- **Exposed Port:** 5000
- **Volume Mount:** `./temp_workspace:/app/temp_workspace`

---

## 15. Local Installation
```powershell
# 1. Clone repository
git clone https://github.com/AMR-MOHAMED0/aetherflow-os.git
cd aetherflow-os

# 2. Run Windows Smart Launcher
.\AETHERFLOW_RUN.bat
```

---

## 16. Local Launch
Launch via batch script `AETHERFLOW_RUN.bat` or run directly:
```powershell
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
python server.py
```

---

## 17. Development Workflow
1. Make changes to `server.py`, `app.js`, `index.html`, or `styles.css`.
2. Test backend API endpoints via `python server.py`.
3. Verify frontend UI rendering and button interactions in browser at `http://127.0.0.1:5000`.

---

## 18. Current Feature Status Matrix
- ✅ Kinetic & Batch Alpha (rembg)
- ✅ Aether Upscale (Real-ESRGAN / PyTorch)
- ✅ Clean-Plate Canvas Inpainting (OpenCV)
- ✅ Sonic Edit (PyDub silence removal)
- ✅ Aether Transcribe (Whisper Base)
- ✅ Universal Media Downloader (yt-dlp + FFmpeg)
- 🟡 Omni-Campaign (Gemini API integration optional)
- ✅ Universal File Converter (Lossless Any-to-Any CloudConvert Engine)

---

## 19. Known Issues
- `yt-dlp` requires periodic updating if target streaming sites update video extraction algorithms.
- High-VRAM PyTorch models require CUDA fallback handling on lower-end hardware.

---

## 20. Technical Debt
- Server tasks are stored in an in-memory dictionary `TASKS`; server restarts clear active task statuses.
- Binary executable dependency (`yt-dlp_win`) is bundled for Windows convenience; Linux/Docker relies on system PATH binaries.

---

## 21. Security Notes
- No hardcoded API keys or credentials exist in source code or tracked files.
- `temp_workspace/` task outputs are ignored by `.gitignore`.
- Local backup folder `_PROJECT_BACKUP_BEFORE_CLEANUP/` is explicitly ignored by `.gitignore`.

---

## 22. Cleanup Performed
- Removed obsolete backup files (`app.js.bak`, `index.html.bak`, `server.py.bak`, `styles.css.bak`, `old styles.css`).
- Removed single-use check script `check_html.py`.
- Cleared 79 temporary runtime task output subdirectories inside `temp_workspace/` while keeping `.gitkeep`.
- Reconciled branding and credits across all code and documentation to **Amr Mohamed Mahmoud**.
- Standardized documentation across `README.md`, `README_DOCKER.md`, `AETHER_CONTEXT.md`, `TODO.md`, `PROJECT_STATE.md`, `ARCHITECTURE.md`, and `CHANGELOG.md`.

---

## 23. Files Removed
- `app.js.bak` (Obsolete JS backup)
- `index.html.bak` (Obsolete HTML backup)
- `server.py.bak` (Obsolete Python backend backup)
- `styles.css.bak` (Obsolete CSS backup)
- `old styles.css` (Obsolete legacy CSS stylesheet)
- `check_html.py` (Temporary test verification script)

---

## 24. Files Archived
- All pre-cleanup files were safely archived into `_PROJECT_BACKUP_BEFORE_CLEANUP/` prior to deletion.

---

## 25. Open Questions
- None. All features in active source code have been reconciled against the documentation.

---

## 26. Next Development Priorities
- **P0:** Security audit, input sanitization, rate-limiting, and error handling hardening.
- **P1:** Refactor in-memory task dictionary to SQLite / persistent local state store if persistent task history is required.
- **P2:** Advanced terminal live log streaming via SSE / WebSocket.
- **P3:** UI micro-interaction animations and enhanced canvas brush controls for Clean-Plate.

---

## 27. Change History
- **2026-09-13:** Comprehensive baseline forensic audit, local snapshot creation, obsolete file cleanup, branding reconciliation, and authoritative documentation baseline established by Amr Mohamed Mahmoud.
