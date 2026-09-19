# AetherFlow OS — Technical Architecture Specification

**Author & Developer:** Amr Mohamed Mahmoud  
**Document Version:** 1.0.0  
**Baseline Date:** 2026-09-13

---

## 1. Executive System Overview

**AetherFlow OS** is designed as a high-throughput, local-first media production workstation. It integrates multi-modal AI processing models (background matting, upscaling, speech-to-text, canvas inpainting, and generative text synthesis) with an asynchronous client-server pipeline.

```mermaid
graph TD;
  Client[Cyber-Glassmorphism UI app.js] -->|HTTP REST POST /api/*| FlaskServer[Flask API Engine server.py];
  Client -->|Async Polling GET /api/status/:id| FlaskServer;
  
  subgraph Backend Runtime
    FlaskServer --> TaskRegistry[In-Memory Task Registry TASKS];
    FlaskServer --> ThreadPool[ThreadPoolExecutor max_workers=8];
    
    ThreadPool --> EngineAlpha[rembg U2-Net ONNX Engine];
    ThreadPool --> EngineUpscale[Real-ESRGAN PyTorch CUDA];
    ThreadPool --> EngineCleanPlate[OpenCV Canvas Inpainter];
    ThreadPool --> EngineSonic[PyDub & audioop-lts Audio Engine];
    ThreadPool --> EngineTranscribe[OpenAI Whisper Engine];
    ThreadPool --> EngineDownloader[yt-dlp & FFmpeg Codec Pipeline];
    ThreadPool --> EngineGemini[Google Gemini 1.5 Flash API];
  end
  
  EngineAlpha --> Workspace[temp_workspace/ Task Artifacts];
  EngineUpscale --> Workspace;
  EngineCleanPlate --> Workspace;
  EngineSonic --> Workspace;
  EngineTranscribe --> Workspace;
  EngineDownloader --> Workspace;
  
  Workspace -->|Static Serve GET /api/download/*| Client;
```

---

## 2. Layered Architecture

### 2.1 Frontend View Layer (`index.html` + `styles.css`)
- Single Page Workstation Interface adhering to the **Cyber-Glassmorphism** design system.
- Strict interaction rules enforced:
  - Interactive controls assigned `z-index: 9999 !important; position: relative !important;`.
  - Decorative overlay elements assigned `pointer-events: none !important;`.

### 2.2 Client Controller Layer (`app.js`)
- Manages view switching (`batch`, `upscale`, `clean-plate`, `sonic`, `transcribe`, `downloader`, `terminal`).
- Handles drag-and-drop file staging, clipboard auto-detection, and canvas mask painting.
- Non-blocking task loop: submits payload to backend, receives `task_id`, and polls `/api/status/<task_id>` at 800ms intervals.

### 2.3 Application Server Layer (`server.py`)
- Built on **Flask 3.1.3** and **Werkzeug**.
- Implements async thread pooling via `concurrent.futures.ThreadPoolExecutor(max_workers=8)`.
- Implements cross-platform executable path resolution for `FFmpeg` and `yt-dlp` (checking `yt-dlp_win` on Windows or system `PATH` on Linux/Docker).

---

## 3. Data & Task Flow Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as app.js (Client)
    participant Server as server.py (Flask)
    participant Pool as ThreadPoolExecutor
    participant Storage as temp_workspace/

    User->>UI: Select Media & Click Execute
    UI->>Server: POST /api/{feature} (Multipart / JSON)
    Server->>Server: Generate Task UUID & Save Staged File
    Server->>Pool: Submit Work Function to ThreadPool
    Server-->>UI: Return HTTP 200 { task_id, status: "queued" }
    
    loop Every 800ms Polling
        UI->>Server: GET /api/status/{task_id}
        Server-->>UI: Return { status, progress, stage_log }
    end
    
    Pool->>Storage: Process Task & Save Result Artifacts
    Pool->>Server: Update TASKS[task_id] -> "completed"
    UI->>Server: GET /api/status/{task_id}
    Server-->>UI: Return { status: "completed", result_url }
    UI->>User: Render Result Preview & Download Button
```

---

## 4. Hardware Acceleration & Memory Management Flow

1. **CUDA Acceleration:**
   - PyTorch models (`Real-ESRGAN`, `Whisper`) automatically attempt to allocate CUDA VRAM.
   - If CUDA is unavailable, models seamlessly fall back to CPU execution.
2. **Memory Safety & Garbage Collection:**
   - Post-task execution invokes `gc.collect()` and `torch.cuda.empty_cache()` (if PyTorch is active) to prevent VRAM leakage.
3. **Lazy Loading:**
   - ML model instances are loaded into memory on initial request rather than application boot time, ensuring sub-second server startup.

---

## 5. Docker Architecture

```dockerfile
Container (aetherflow-os:latest)
├── OS: Debian Slim (Python 3.11-slim)
├── Installed System Codecs: ffmpeg, libgl1, libglib2.0-0, curl
├── Workspace Directory: /app/temp_workspace (Mounted Volume)
├── Network Binding: 0.0.0.0:5000
└── Entrypoint: CMD ["python", "server.py"]
```
