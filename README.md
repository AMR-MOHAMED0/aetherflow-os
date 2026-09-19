<div align="center">
  <img src="https://raw.githubusercontent.com/google/material-design-icons/master/symbols/web/brightness_empty/materialsymbolsoutlined/brightness_empty_48px.svg" width="120" alt="Logo">
  <h1>AetherFlow OS</h1>
  <p>The Ultimate Cyber-Glassmorphism Neural Production Suite.</p>
</div>

---

## 🚀 Features

**AetherFlow OS** merges extreme AI automation with a luxury workstation user experience, created and developed by **Amr Mohamed Mahmoud**.

### 1. Kinetic & Batch Alpha
- **Zero-Fringe Matting:** Frame-by-frame background removal using `rembg` (U2-Net) over `ONNXRuntime`. 
- **Format Support:** Transparent WEBM, GIF, and Bulk Image processing.

### 2. Aether Upscale
- **CUDA-Powered Real-ESRGAN:** Upscale images 4x resolution using PyTorch hardware acceleration (with CPU fallback).

### 3. Aether Clean-Plate
- **Canvas Inpainting:** Interactive HTML5 canvas for background reconstruction using OpenCV TELEA/NS inpainting algorithms.

### 4. Sonic Edit
- **Neural Silence Removal:** Broadcast-ready audio with precision millisecond-level crossfading using `pydub` and `audioop-lts`. 

### 5. Aether Transcribe
- **Whisper Speech-to-Text:** Accurate transcription using OpenAI Whisper (`openai-whisper` engine).

### 6. Universal Media Downloader
- **yt-dlp Engine:** Fetch high-res media (Video & Audio) and thumbnails from 1,000+ platforms dynamically with quality downgrades and trim options.

### 7. Omni-Campaign
- **Gemini AI Integration:** Transform transcripts into contextual social media posts for Instagram, LinkedIn, and X via Google Generative AI API (when configured).

## 💎 UI/UX & Hardware Optimization
- **Cyber-Glassmorphism:** Dark `#020205` theme with frosted glass panels, neon cyan `#00ffff` glow effects, and smooth physics.
- **Toast Notifications:** Dynamic non-blocking toast notifications.
- **Lazy Loading:** ML models lazy-loaded on request to ensure sub-second startup.
- **Memory Management:** Garbage collection and memory safety post-task execution.

## 🛠️ Architecture
```mermaid
graph TD;
  UI[Glassmorphism UI] --> AppJS(app.js);
  AppJS -->|Async Polling| API[Flask API];
  API --> ThreadPool[ThreadPoolExecutor];
  ThreadPool --> U2Net[Kinetic/Batch Alpha];
  ThreadPool --> RealESRGAN[Aether Upscale];
  ThreadPool --> Whisper[Transcribe];
  ThreadPool --> CleanPlate[Clean-Plate];
  ThreadPool --> MediaFetcher[Universal Media Downloader];
  ThreadPool --> Gemini[Omni-Campaign];
  Gemini -->|JSON Response| UI;
```

## ⚙️ Installation & Boot
Launch effortlessly via `AETHERFLOW_RUN.bat`.
```bat
AETHERFLOW_RUN.bat
```
The script will verify your Python environment, create a virtual environment if needed, install dependencies, launch the Flask API server, and open `http://127.0.0.1:5000`.

## 👤 Author & Developer
- **Owner & Developer:** Amr Mohamed Mahmoud
- **GitHub:** [AMR-MOHAMED0](https://github.com/AMR-MOHAMED0)

*Engineered with passion by Amr Mohamed Mahmoud.*
