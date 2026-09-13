<div align="center">
  <img src="https://raw.githubusercontent.com/google/material-design-icons/master/symbols/web/brightness_empty/materialsymbolsoutlined/brightness_empty_48px.svg" width="120" alt="Logo">
  <h1>AetherFlow OS v5.0 <br> <i>Azzrk Elite Edition</i></h1>
  <p>The Ultimate Cyber-Glassmorphism Neural Production Suite.</p>
</div>

---

## 🚀 Features

**AetherFlow OS** merges extreme AI automation with a luxury user experience, built specifically for the Azzrk Creative Team.

### 1. Kinetic & Batch Alpha
- **Zero-Fringe Matting:** Frame-by-frame background removal using `rembg` (U2-Net) over `ONNXRuntime-GPU`. 
- **Format Support:** Transparent WEBM (VP9), GIF, and Bulk Image processing.

### 2. Aether Upscale
- **CUDA-Powered Real-ESRGAN:** Instantly upscale any image 4x its original resolution using PyTorch hardware acceleration.

### 3. Aether Clean-Plate
- **LAMA Inpainting:** An interactive HTML5 canvas allows you to paint over unwanted objects, seamlessly reconstructing the background instantly.

### 4. Sonic Edit
- **Neural Silence Removal:** Broadcast-ready audio with precision millisecond-level crossfading using `pydub`. 

### 5. Aether Transcribe
- **Whisper large-v3:** Hyper-accurate, Saudi-dialect optimized transcription using `faster-whisper` on `float16` CUDA.

### 6. Media Fetcher
- **yt-dlp Engine:** Fetch high-res media (Video & Audio) and thumbnails from over 1,000+ platforms dynamically.

### 7. Omni-Campaign
- **Real Gemini 1.5 Flash Integration:** Bridge your transcripts directly to the Google Generative AI API to spin up 3 contextual, Saudi-targeted social media posts for Instagram, LinkedIn, and X.

## 💎 UI/UX & Hardware Optimization
- **Cyber-Glassmorphism:** Dark `#020205` theme with frosted glass panels, neon cyan `#00ffff` glow effects, and buttery 60fps physics (`cubic-bezier(0.23, 1, 0.32, 1)`).
- **Toast Notifications:** Zero native `alert()` boxes. All system feedback flows through dynamic toast popups.
- **Lazy Loading:** Massive ML models are lazy-loaded, ensuring the server boots in under 1 second. 
- **Memory Management:** `torch.cuda.empty_cache()` and strict garbage collection guarantee zero VRAM leakage post-task.

## 🛠️ Architecture
```mermaid
graph TD;
  UI[Glassmorphism UI] --> AppJS(app.js);
  AppJS -->|Async Polling| API[Flask API];
  API --> ThreadPool[ThreadPoolExecutor];
  ThreadPool --> U2Net[Kinetic/Batch Alpha];
  ThreadPool --> RealESRGAN[Aether Upscale];
  ThreadPool --> Whisper[Transcribe];
  ThreadPool --> LAMA[Clean-Plate];
  ThreadPool --> Gemini[Omni-Campaign];
  Gemini -->|JSON Response| UI;
```

## ⚙️ Installation & Boot
Launch effortlessly via the new `AetherFlow_Launcher.bat`.
```bat
AetherFlow_Launcher.bat
```
The script will silently verify your environment, dynamically navigate to the root directory, install any missing heavy dependencies (`google-generativeai`, `onnxruntime-gpu`, etc.), and instantly boot the local API server.

## 👤 Credits
- **Lead Software Engineer:** Amr Mohamed Mahmoud
- **Team Leader:** Yousef Hegazy
- **Chief Executive:** Mustafa Fawzy

*Engineered with passion for the Azzrk Creative Team. v5.0 Elite Edition.*
