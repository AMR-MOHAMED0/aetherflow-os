"""
AetherFlow OS v5.0  |  server.py
Lead Software Engineer : Amr Mohamed Mahmoud
Team Leader           : Yousef Hegazy
Chief                 : Mustafa Fawzy
"""

# ═════════════════════════════════════════════════════════════════════════════
# [1]  IMPORTS & CONFIG
# ═════════════════════════════════════════════════════════════════════════════

import base64
import gc
import io
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import requests as _requests
from flask import Flask, request, jsonify, send_file, Response
from PIL import Image

try:
    import cv2
    cv2.setNumThreads(0)
except ImportError:
    cv2 = None

# ── Binary paths (Cross-Platform Windows / Linux / Docker) ───────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if sys.platform == "win32" and os.path.isfile(os.path.join(BASE_DIR, "yt-dlp_win", "ffmpeg.exe")):
    FFMPEG_EXE  = os.path.join(BASE_DIR, "yt-dlp_win", "ffmpeg.exe")
    FFMPEG_DIR  = os.path.join(BASE_DIR, "yt-dlp_win")
    YTDLP_EXE   = os.path.join(BASE_DIR, "yt-dlp_win", "yt-dlp.exe")
else:
    FFMPEG_EXE  = shutil.which("ffmpeg") or "ffmpeg"
    FFMPEG_DIR  = os.path.dirname(FFMPEG_EXE) if shutil.which("ffmpeg") else ""
    YTDLP_EXE   = shutil.which("yt-dlp") or "yt-dlp"

if FFMPEG_DIR:
    os.environ["PATH"] = FFMPEG_DIR + os.pathsep + os.environ.get("PATH", "")

# ── Flask app & workspace ──────────────────────────────────────────────────
app      = Flask(__name__)
WORK_DIR = os.path.join(BASE_DIR, "temp_workspace")
os.makedirs(WORK_DIR, exist_ok=True)

TASKS: dict = {}
pool = ThreadPoolExecutor(max_workers=8)

# ── rembg session caching and lock ──────────────────────────────────────────
_REMBG_SESSION = None
_REMBG_LOCK = threading.Lock()

def get_rembg_session():
    global _REMBG_SESSION
    if _REMBG_SESSION is None:
        with _REMBG_LOCK:
            if _REMBG_SESSION is None:
                try:
                    from rembg import new_session
                    providers = ["CPUExecutionProvider"]
                    try:
                        import torch
                        if torch.cuda.is_available():
                            providers = ["CUDAExecutionProvider", "CPUExecutionProvider"]
                    except Exception:
                        pass
                    
                    try:
                        _log("INFO", "SYSTEM", "Initializing rembg session with 'bria-rmbg'...")
                        _REMBG_SESSION = new_session("bria-rmbg", providers=providers)
                        _log("INFO", "SYSTEM", "rembg session initialized successfully with 'bria-rmbg'")
                    except Exception as e:
                        _log("WARN", "SYSTEM", f"Failed to initialize 'bria-rmbg': {e}. Falling back to 'isnet-general-use'...")
                        _REMBG_SESSION = new_session("isnet-general-use", providers=providers)
                        _log("INFO", "SYSTEM", "rembg session initialized successfully with 'isnet-general-use'")
                except (ImportError, SystemExit) as e:
                    raise RuntimeError(f"rembg backend (onnxruntime) failed to initialize: {e}")
    return _REMBG_SESSION

# ═════════════════════════════════════════════════════════════════════════════
# [2]  SYSTEM UTILITIES
# ═════════════════════════════════════════════════════════════════════════════

_ANSI_RE = re.compile(r'\x1b\[[0-9;]*[a-zA-Z]')

def clean_error_msg(msg: str) -> str:
    return _ANSI_RE.sub('', msg).strip()

_YTDLP_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
}

def _log(level: str, tid: str, msg: str):
    ts = datetime.now().strftime("%H:%M:%S")
    safe = msg.encode("ascii", errors="replace").decode("ascii")
    print(f"[{ts}] [{level}] [{tid[:8]}] {safe}")

def sanitize_filename(name):
    return re.sub(r'[\\/*?:"<>|]', "", name).strip()

def _fmt_name(ext, prefix=""):
    dstr = datetime.now().strftime("%Y%m%d_%H%M%S")
    return f"{prefix}{dstr}.{ext}"

def _free_gpu():
    gc.collect()
    try:
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass

def _aggressive_gc(*vars_to_del):
    for v in vars_to_del:
        try:
            del v
        except Exception:
            pass
    gc.collect()
    try:
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass

def write_task_status(tid: str, status_dict: dict):
    TASKS.setdefault(tid, {}).update(status_dict)
    task_dir = os.path.join(WORK_DIR, tid)
    os.makedirs(task_dir, exist_ok=True)
    status_path = os.path.join(task_dir, "status.json")
    try:
        safe = {k: v for k, v in status_dict.items() if not k.startswith("_")}
        tmp = status_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(safe, f, ensure_ascii=False)
        os.replace(tmp, status_path)
    except Exception as exc:
        _log("WARN", tid, f"write_task_status failed: {exc}")

def _upd(tid: str, **kw):
    write_task_status(tid, kw)

def _cleanup_tid_dir(tid: str, keep_exts: set = None):
    if keep_exts is None:
        keep_exts = set()
    tdir = os.path.join(WORK_DIR, tid)
    if not os.path.isdir(tdir):
        return
    for fname in os.listdir(tdir):
        ext = os.path.splitext(fname)[1].lower()
        if ext in keep_exts or fname == "status.json":
            continue
        fpath = os.path.join(tdir, fname)
        try:
            if os.path.isfile(fpath):
                os.remove(fpath)
            elif os.path.isdir(fpath):
                shutil.rmtree(fpath, ignore_errors=True)
        except Exception:
            pass

def _gc_loop():
    while True:
        time.sleep(3600)
        cutoff = time.time() - 3600
        for tid in list(TASKS):
            if TASKS[tid].get("_t", 0) < cutoff:
                shutil.rmtree(os.path.join(WORK_DIR, tid), ignore_errors=True)
                TASKS.pop(tid, None)

threading.Thread(target=_gc_loop, daemon=True).start()

# ═════════════════════════════════════════════════════════════════════════════
# [3]  SHARED HELPERS
# ═════════════════════════════════════════════════════════════════════════════

def _tdir(tid: str) -> str:
    d = os.path.join(WORK_DIR, tid)
    os.makedirs(d, exist_ok=True)
    return d

def _b64(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.thumbnail((900, 900), Image.LANCZOS)
    img.save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

def _pil_to_bytes(pil_img: Image.Image) -> bytes:
    buf = io.BytesIO()
    pil_img.save(buf, "PNG")
    return buf.getvalue()

def _is_video_file(path: str) -> bool:
    return os.path.splitext(path)[1].lower() in ('.mp4', '.mkv', '.webm', '.avi', '.mov', '.m4v')

# ═════════════════════════════════════════════════════════════════════════════
# [4]  AI / MEDIA WORKERS
# ═════════════════════════════════════════════════════════════════════════════

# ── 4a. Batch Image Alpha (Hugging Face Serverless → rembg fallback + Vectorizer) ─
def _rmbg_local(image_bytes: bytes) -> bytes:
    """Remove background using local rembg with advanced alpha matting, edge refinement, and session caching."""
    import numpy as np
    import cv2
    import gc

    inp_img = None
    mask_pil = None
    out_pil = None
    
    try:
        try:
            from rembg import remove as _remove
            session = get_rembg_session()
        except (ImportError, SystemExit) as e:
            raise RuntimeError(f"Local rembg package or backend (onnxruntime) is missing: {e}")
            
        # Load input image and convert to RGB (gives original colors without alpha premultiplication side effects)
        inp_img = Image.open(io.BytesIO(image_bytes))
        if inp_img.mode != "RGB":
            inp_img = inp_img.convert("RGB")
        img_np = np.array(inp_img)
        
        # Segmenting background - retrieve the raw grayscale mask
        mask_pil = _remove(inp_img, session=session, only_mask=True)
        mask_np = np.array(mask_pil)
        
        # --- Advanced OpenCV Edge Refinement ---
        # 1. Smart Morphological Operations (Erosion) to shave off background fringe/halos
        # Using an elliptical structuring element for natural, curved edges
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        
        h, w = mask_np.shape[:2]
        max_dim = max(h, w)
        # Dynamically determine the erosion iterations based on image dimensions
        # 1 iteration (1px shave) for small/medium, 2 iterations (2px shave) for high-res
        iterations = 1 if max_dim < 1200 else 2
        
        eroded_mask = cv2.erode(mask_np, kernel, iterations=iterations)
        
        # 2. Subtle Gaussian Blur to anti-alias and smooth the mask edges
        # We adjust the kernel size to match the erosion strength
        blur_ksize = (3, 3) if iterations == 1 else (5, 5)
        blurred_mask = cv2.GaussianBlur(eroded_mask, blur_ksize, 0)
        
        # 3. Apply the smooth mask as the alpha channel of the original image
        rgba_np = np.empty((h, w, 4), dtype=np.uint8)
        rgba_np[:, :, :3] = img_np
        rgba_np[:, :, 3] = blurred_mask
        
        # 4. Save to PNG bytes
        out_pil = Image.fromarray(rgba_np, "RGBA")
        buf = io.BytesIO()
        out_pil.save(buf, "PNG")
        res_bytes = buf.getvalue()
        
        return res_bytes
        
    except Exception as e:
        raise RuntimeError(f"Local rembg advanced processing failed: {e}")
        
    finally:
        # Aggressive memory management to prevent leaks
        if inp_img is not None:
            try:
                inp_img.close()
            except Exception:
                pass
        if mask_pil is not None:
            try:
                mask_pil.close()
            except Exception:
                pass
        if out_pil is not None:
            try:
                out_pil.close()
            except Exception:
                pass
                
        # Delete large arrays from memory
        try:
            del img_np
        except NameError:
            pass
        try:
            del mask_np
        except NameError:
            pass
        try:
            del eroded_mask
        except NameError:
            pass
        try:
            del blurred_mask
        except NameError:
            pass
        try:
            del rgba_np
        except NameError:
            pass
            
        gc.collect()

def _batch_worker(tid: str, idir: str):
    import numpy as np
    previews = []
    failures = []
    success_count = 0
    fail_count = 0
    
    HF_TOKEN = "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"
    HF_API_URL = "https://api-inference.huggingface.co/models/briaai/Rembg-1.5"
    headers = {"Authorization": f"Bearer {HF_TOKEN}"}
    
    try:
        files = [f for f in os.listdir(idir) if f.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))]
        if not files:
            _upd(tid, status="error", error="No valid images")
            return
        
        rdir = os.path.join(_tdir(tid), "results")
        os.makedirs(rdir, exist_ok=True)
        total = len(files)
        
        # Set initial status
        _upd(tid, success_count=0, fail_count=0, failures=[])

        for i, fname in enumerate(files):
            progress_base = int((i / total) * 95)
            _upd(tid, stage=f"Processing {fname} ({i+1}/{total})", progress=progress_base)
            
            img_path = os.path.join(idir, fname)
            img_data = None
            raw_out = None
            
            try:
                # 1. Read file with timeout/corruption check
                if not os.path.exists(img_path) or os.path.getsize(img_path) == 0:
                    raise FileNotFoundError("File is empty or does not exist")
                
                with open(img_path, "rb") as f:
                    img_data = f.read()
                
                # Verify that it is a valid image using Pillow
                try:
                    with Image.open(io.BytesIO(img_data)) as test_img:
                        test_img.verify()
                except Exception as img_err:
                    raise ValueError(f"Corrupted or invalid image file: {img_err}")
                
                # 2. Segmenting background
                _upd(tid, stage=f"Segmenting {fname} via Hugging Face ({i+1}/{total})", progress=int(((i + 0.25) / total) * 95))
                
                try:
                    # Hugging Face call with timeout
                    resp = _requests.post(HF_API_URL, headers=headers, files={"image": (fname, img_data)}, timeout=15)
                    if resp.status_code != 200:
                        raise RuntimeError(f"Hugging Face API returned status code {resp.status_code}")
                    raw_out = resp.content
                except Exception as hf_err:
                    _log("WARN", tid, f"HF API failed for {fname}: {hf_err}. Falling back to local rembg.")
                    _upd(tid, stage=f"Segmenting {fname} via local rembg ({i+1}/{total})", progress=int(((i + 0.5) / total) * 95))
                    raw_out = _rmbg_local(img_data)
                
                # 3. Save transparent PNG at 100% original size
                stem = os.path.splitext(fname)[0]
                png_path = os.path.join(rdir, f"{stem}_AetherFlow.png")
                with open(png_path, "wb") as f:
                    f.write(raw_out)
                
                # 5. Preview generation
                if len(previews) < 8:
                    with Image.open(io.BytesIO(raw_out)) as pil_out:
                        previews.append({"name": fname, "preview": _b64(pil_out.convert("RGBA"))})
                
                success_count += 1
                _upd(tid, success_count=success_count)
                
            except Exception as item_err:
                # Catch per-item exceptions: log error, update failures list, and continue
                fail_msg = clean_error_msg(str(item_err))
                _log("ERROR", tid, f"Failed to process image {fname}: {fail_msg}")
                fail_count += 1
                failures.append({"name": fname, "error": fail_msg})
                _upd(tid, fail_count=fail_count, failures=failures)
                
            finally:
                # Strict memory clean up after each image
                _aggressive_gc(img_data, raw_out)
                
        # Zip successfully processed files if any
        processed_files = [f for f in os.listdir(rdir) if f.lower().endswith(".png")]
        if success_count > 0 and processed_files:
            zname = _fmt_name("zip", "Batch_")
            shutil.make_archive(os.path.join(_tdir(tid), zname.replace(".zip", "")), "zip", rdir)
            _upd(tid, status="done", progress=100, stage="Batch Complete ✓",
                 download_url=f"/download/{tid}/{zname}", previews=previews,
                 success_count=success_count, fail_count=fail_count, failures=failures)
        else:
            # All files in the batch failed
            _upd(tid, status="error", error="All images in the batch failed to process",
                 success_count=0, fail_count=fail_count, failures=failures)
            
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)), success_count=success_count, fail_count=fail_count, failures=failures)
    finally:
        _aggressive_gc(previews, failures)
        _free_gpu()

# ── 4b. Sonic Edit ─────────────────────────────────────────────────────────
# ── 4b. Sonic Edit (Audio & Video Dual Engine) ─────────────────────────────
def _sonic_worker(tid: str, src: str, voice_tools: list,
                  threshold_db: str, min_silence_ms: str, padding_ms: int,
                  mode: str = 'audio', silence_action: str = 'cut'):
    intermediate_files = []
    original = None
    combined = None
    try:
        odir = _tdir(tid)
        _upd(tid, stage=f"Processing {mode} track…", progress=10)
        _log("INFO", tid, f"Sonic Edit ({mode} mode) started: action={silence_action}")

        try:
            from pydub import AudioSegment
            from pydub.silence import split_on_silence, detect_nonsilent
            AudioSegment.converter = FFMPEG_EXE
            _ffprobe = os.path.join(FFMPEG_DIR, "ffprobe.exe")
            if not os.path.isfile(_ffprobe):
                _ffprobe = os.path.join(FFMPEG_DIR, "ffprobe")
            AudioSegment.ffprobe = _ffprobe
        except ImportError:
            raise RuntimeError("pydub is required for Sonic Edit — run: pip install pydub")

        thresh_db = int(threshold_db)
        dur_ms = int(min_silence_ms)
        pad_ms = int(padding_ms)

        if mode == 'video':
            # 🎬 VIDEO STUDIO PROCESSING
            _upd(tid, stage="Extracting audio track for silence detection…", progress=15)
            temp_wav = os.path.join(odir, "_temp_voice.wav")
            intermediate_files.append(temp_wav)

            cmd_ext = [FFMPEG_EXE, "-y", "-threads", "0", "-i", src, "-vn", "-acodec", "pcm_s16le", "-ar", "44100", "-ac", "2", temp_wav]
            res_ext = subprocess.run(cmd_ext, capture_output=True, timeout=300)
            if res_ext.returncode != 0:
                raise RuntimeError(f"Could not extract audio track from video: {res_ext.stderr.decode(errors='replace')[:400]}")

            audio_track = AudioSegment.from_file(temp_wav)
            total_duration_ms = len(audio_track)
            original_duration = total_duration_ms / 1000.0

            # Detect non-silent ranges if silence removal is selected
            if 'silence' in voice_tools and total_duration_ms > 1000:
                _upd(tid, stage="Detecting silence intervals in video…", progress=25)
                raw_ranges = detect_nonsilent(audio_track, min_silence_len=dur_ms, silence_thresh=thresh_db, seek_step=10)
            else:
                raw_ranges = [(0, total_duration_ms)]

            if not raw_ranges:
                raw_ranges = [(0, total_duration_ms)]

            # Pad & merge overlapping non-silent ranges
            merged_ranges = []
            for s_ms, e_ms in raw_ranges:
                s = max(0, s_ms - pad_ms)
                e = min(total_duration_ms, e_ms + pad_ms)
                if merged_ranges and s <= merged_ranges[-1][1]:
                    merged_ranges[-1] = (merged_ranges[-1][0], max(merged_ranges[-1][1], e))
                else:
                    merged_ranges.append((s, e))

            _upd(tid, stage="Building precision video filter graph…", progress=40)
            filter_script_path = os.path.join(odir, "_filter.txt")
            intermediate_files.append(filter_script_path)

            filter_lines = []
            v_outs = []
            a_outs = []

            if silence_action == 'speedup' and 'silence' in voice_tools:
                # Interleave non-silent (1x) and silent gap (4x)
                all_segments = []
                curr_ms = 0
                for s_ms, e_ms in merged_ranges:
                    if s_ms > curr_ms:
                        all_segments.append({'type': 'gap', 'start': curr_ms / 1000.0, 'end': s_ms / 1000.0})
                    all_segments.append({'type': 'speech', 'start': s_ms / 1000.0, 'end': e_ms / 1000.0})
                    curr_ms = e_ms
                if curr_ms < total_duration_ms:
                    all_segments.append({'type': 'gap', 'start': curr_ms / 1000.0, 'end': total_duration_ms / 1000.0})

                for idx, seg in enumerate(all_segments):
                    s_sec, e_sec = seg['start'], seg['end']
                    v_name, a_name = f"v{idx}", f"a{idx}"
                    if seg['type'] == 'speech':
                        filter_lines.append(f"[0:v]trim=start={s_sec:.3f}:end={e_sec:.3f},setpts=PTS-STARTPTS[{v_name}];\n")
                        filter_lines.append(f"[0:a]atrim=start={s_sec:.3f}:end={e_sec:.3f},asetpts=PTS-STARTPTS[{a_name}];\n")
                    else:
                        # 4x speed for silent gaps
                        filter_lines.append(f"[0:v]trim=start={s_sec:.3f}:end={e_sec:.3f},setpts=0.25*(PTS-STARTPTS)[{v_name}];\n")
                        filter_lines.append(f"[0:a]atrim=start={s_sec:.3f}:end={e_sec:.3f},asetpts=PTS-STARTPTS,atempo=2.0,atempo=2.0[{a_name}];\n")
                    v_outs.append(f"[{v_name}]")
                    a_outs.append(f"[{a_name}]")
                
                new_duration = sum((seg['end'] - seg['start']) if seg['type'] == 'speech' else (seg['end'] - seg['start']) / 4.0 for seg in all_segments)
            else:
                # Cut silent pauses completely
                for idx, (s_ms, e_ms) in enumerate(merged_ranges):
                    s_sec = s_ms / 1000.0
                    e_sec = e_ms / 1000.0
                    v_name, a_name = f"v{idx}", f"a{idx}"
                    filter_lines.append(f"[0:v]trim=start={s_sec:.3f}:end={e_sec:.3f},setpts=PTS-STARTPTS[{v_name}];\n")
                    filter_lines.append(f"[0:a]atrim=start={s_sec:.3f}:end={e_sec:.3f},asetpts=PTS-STARTPTS[{a_name}];\n")
                    v_outs.append(f"[{v_name}]")
                    a_outs.append(f"[{a_name}]")

                new_duration = sum((e - s) for s, e in merged_ranges) / 1000.0

            # Concat streams
            num_segs = len(v_outs)
            concat_str = "".join([f"{v_outs[i]}{a_outs[i]}" for i in range(num_segs)])
            filter_lines.append(f"{concat_str}concat=n={num_segs}:v=1:a=1[concatv][concata];\n")

            # Apply audio tools to video audio stream
            audio_fx = []
            if 'noise' in voice_tools:
                audio_fx.append("afftdn=nf=-25")
            if 'enhance' in voice_tools:
                audio_fx.append("treble=g=5,bass=g=-2,compand=attacks=0:points=-80/-80|-15/-15|0/-10.8|20/-5.2,loudnorm=I=-16:TP=-1.5:LRA=11")

            if audio_fx:
                filter_lines.append(f"[concata]{','.join(audio_fx)}[finala]")
                final_a_map = "[finala]"
            else:
                final_a_map = "[concata]"

            with open(filter_script_path, "w", encoding="utf-8") as fscript:
                fscript.writelines(filter_lines)

            out_name = _fmt_name("mp4", "Sonic_Video_")
            out_path = os.path.abspath(os.path.join(odir, out_name))

            _upd(tid, stage="Rendering high-quality video (CRF 17, 320k AAC)…", progress=60)
            cmd_v = [
                FFMPEG_EXE, "-y", "-threads", "0", "-i", src,
                "-filter_complex_script", filter_script_path,
                "-map", "[concatv]", "-map", final_a_map,
                "-c:v", "libx264", "-crf", "17", "-preset", "fast", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart",
                out_path
            ]
            res_v = subprocess.run(cmd_v, capture_output=True, timeout=900)
            if res_v.returncode != 0:
                raise RuntimeError(f"Video rendering failed:\n{res_v.stderr.decode(errors='replace')[:600]}")

            if not os.path.isfile(out_path):
                raise FileNotFoundError(f"Rendered video output not found at {out_path}")

            _upd(tid, status="done", progress=100, stage="Sonic Video Master Ready ✓",
                 download_url=f"/download/{tid}/{out_name}", filepath=out_path,
                 title=os.path.splitext(os.path.basename(src))[0],
                 mode="video",
                 original_duration=original_duration, new_duration=new_duration)

        else:
            # 🎧 AUDIO STUDIO PROCESSING
            original = AudioSegment.from_file(src)
            original_duration = len(original) / 1000.0

            cleaned_src = src
            if 'silence' in voice_tools:
                _upd(tid, stage=f"Removing audio silence (crossfade={pad_ms}ms)…", progress=20)
                if len(original) < 1000:
                    chunks = [original]
                else:
                    chunks = split_on_silence(
                        original,
                        min_silence_len=dur_ms,
                        silence_thresh=thresh_db,
                        keep_silence=100,
                    )
                combined = chunks[0] if chunks else original
                for ch in chunks[1:]:
                    combined = combined.append(ch, crossfade=pad_ms)
                combined = combined.set_channels(2)
                cleaned_path = os.path.join(odir, "_cleaned.wav")
                combined.export(cleaned_path, format="wav")
                cleaned_src = cleaned_path
                intermediate_files.append(cleaned_path)

            new_duration = len(AudioSegment.from_file(cleaned_src)) / 1000.0

            filters = []
            if 'noise' in voice_tools:
                filters.append("afftdn=nf=-25")
            if 'enhance' in voice_tools:
                filters.append("treble=g=5,bass=g=-2,compand=attacks=0:points=-80/-80|-15/-15|0/-10.8|20/-5.2,loudnorm=I=-16:TP=-1.5:LRA=11")

            filter_str = ",".join(filters)
            out_name = _fmt_name("mp3", "Sonic_Audio_")
            out_path = os.path.abspath(os.path.join(odir, out_name))

            _upd(tid, stage="Exporting 320kbps MP3 master…", progress=50)
            cmd = [FFMPEG_EXE, "-y", "-threads", "0", "-i", cleaned_src]
            if filter_str:
                cmd.extend(["-af", filter_str])
            cmd.extend(["-codec:a", "libmp3lame", "-b:a", "320k", "-ac", "2", out_path])

            result = subprocess.run(cmd, capture_output=True, timeout=600)
            if result.returncode != 0:
                raise RuntimeError(f"FFmpeg audio export failed:\n{result.stderr.decode(errors='replace')[:500]}")
            if not os.path.isfile(out_path):
                raise FileNotFoundError(f"FFmpeg did not produce audio output at {out_path}")

            _upd(tid, status="done", progress=100, stage="Sonic Audio Master Ready ✓",
                 download_url=f"/download/{tid}/{out_name}", filepath=out_path,
                 title=os.path.splitext(os.path.basename(src))[0],
                 mode="audio",
                 original_duration=original_duration, new_duration=new_duration)

    except Exception as e:
        err_msg = clean_error_msg(str(e))
        _upd(tid, status="error", error=err_msg)
    finally:
        for ipath in intermediate_files:
            try:
                if os.path.isfile(ipath): os.remove(ipath)
            except: pass
        _aggressive_gc(original, combined)
        _free_gpu()

# ── 4c. Media Fetcher ──────────────────────────────────────────────────────
def _quality_ceiling_fmt(ceiling: str) -> str:
    if ceiling == "best":
        return "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best"
    heights = {"2160": 2160, "1440": 1440, "1080": 1080, "720": 720}
    h = heights.get(ceiling, 1080)
    return f"bestvideo[height<={h}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={h}]+bestaudio/best[height<={h}]/best"

def _fetch_best_thumb(entry: dict) -> str | None:
    if entry.get("thumbnails"):
        sorted_t = sorted(entry["thumbnails"], key=lambda t: (t.get("width") or 0) * (t.get("height") or 0), reverse=True)
        return sorted_t[0].get("url") if sorted_t else None
    return entry.get("thumbnail")

def _dl_thumb(url: str, path: str) -> bool:
    try:
        r = _requests.get(url, timeout=30)
        r.raise_for_status()
        img = Image.open(io.BytesIO(r.content))
        if img.format == 'WEBP':
            img = img.convert('RGB')
            path = os.path.splitext(path)[0] + '.jpg'
            img.save(path, 'JPEG', quality=95)
        else:
            with open(path, "wb") as f:
                f.write(r.content)
        return True
    except Exception:
        return False

def _embed_cover_art(video_path: str, thumb_path: str, output_path: str) -> bool:
    cmd = [FFMPEG_EXE, "-y", "-threads", "0", "-i", video_path, "-i", thumb_path, "-map", "0", "-map", "1", "-c", "copy", "-c:v:1", "mjpeg", "-disposition:v:1", "attached_pic", output_path]
    try:
        res = subprocess.run(cmd, capture_output=True, timeout=300)
        return res.returncode == 0
    except:
        return False

def _make_progress_hook(tid, start_pct=10, end_pct=95):
    def hook(d):
        if not isinstance(d, dict): return
        if d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            dl = d.get("downloaded_bytes")
            speed = d.get("speed")
            if total and dl:
                pct = start_pct + int(dl / total * (end_pct - start_pct))
                pct = max(start_pct, min(end_pct, pct))
                speed_str = ""
                if speed:
                    if speed >= 1_048_576:
                        speed_str = f" · {speed/1_048_576:.1f} MB/s"
                    elif speed >= 1024:
                        speed_str = f" · {speed/1024:.0f} KB/s"
                _upd(tid, progress=pct, stage=f"Downloading… {pct}%{speed_str}", status_text=f"📥 {pct}%{speed_str}")
    return hook

def _detect_available_formats(info: dict) -> dict:
    """Parse yt-dlp format list and return a dict of available quality flags."""
    formats = info.get('formats') or []
    available = {'has_4k': False, 'has_1440p': False, 'has_1080p': False, 'has_720p': False, 'has_audio': True}
    for f in formats:
        h = f.get('height') or 0
        if h >= 2160: available['has_4k'] = True
        elif h >= 1440: available['has_1440p'] = True
        elif h >= 1080: available['has_1080p'] = True
        elif h >= 720: available['has_720p'] = True
    return available

def _parse_mm_ss(time_str: str) -> float | None:
    """Parse MM:SS or HH:MM:SS string to seconds. Returns None if invalid."""
    if not time_str: return None
    parts = time_str.strip().split(':')
    try:
        parts = [int(p) for p in parts]
        if len(parts) == 2: return parts[0] * 60 + parts[1]
        if len(parts) == 3: return parts[0] * 3600 + parts[1] * 60 + parts[2]
    except Exception:
        pass
    return None

def _find_output_file(tid: str, fname: str = None) -> tuple[str, str] | None:
    """Robust file finder searching WORK_DIR/tid for non-temporary media files."""
    tdir = os.path.join(WORK_DIR, tid)
    if not os.path.isdir(tdir):
        return None

    task = TASKS.get(tid)
    if task and task.get("filepath") and os.path.isfile(task["filepath"]):
        fp = os.path.abspath(task["filepath"])
        return fp, os.path.basename(fp)

    if fname:
        target = os.path.abspath(os.path.join(tdir, os.path.basename(fname)))
        if os.path.isfile(target):
            return target, os.path.basename(target)

    MEDIA_EXTS = {'.mp4', '.mkv', '.webm', '.avi', '.mov', '.m4v', '.mp3', '.m4a', '.ogg', '.flac', '.zip', '.srt'}
    candidates = [
        f for f in os.listdir(tdir)
        if not f.startswith(('__temp_', '.'))
        and not f.endswith(('.part', '.ytdl', '.tmp'))
        and os.path.splitext(f)[1].lower() in MEDIA_EXTS
    ]

    if candidates:
        candidates.sort(key=lambda x: (
            0 if x.endswith('.zip') else (1 if x.endswith(('.mp4', '.mp3')) else 2),
            os.path.getsize(os.path.join(tdir, x))
        ), reverse=True)
        chosen = candidates[0]
        return os.path.join(tdir, chosen), chosen

    return None

def _media_worker(tid: str, url: str, quality: str, thumbnails: bool, embed_thumbnail: bool,
                  format_type: str = 'both', start_time: str = '', end_time: str = '', download_playlist: bool = True):
    try:
        import yt_dlp
        from urllib.parse import quote
        odir = _tdir(tid)
        _upd(tid, stage="Analyzing URL…", progress=3, status_text="📡 Fetching video metadata…")

        ydl_info_opts = {
            "quiet": True, "no_warnings": True, "ignoreerrors": True,
            "headers": _YTDLP_HEADERS,
            "playlist_items": "1" if not download_playlist else None,
            "extractor_args": {"tiktok": {"api_hostname": "api16-normal-c-useast1a.tiktokv.com"}},
        }
        with yt_dlp.YoutubeDL(ydl_info_opts) as ydl:
            info = ydl.extract_info(url, download=False)

        if not info:
            raise ValueError("Could not retrieve media information for this URL. The link may be private or unsupported.")

        is_multi = bool(info.get("entries") and info["entries"] is not None) and download_playlist
        is_audio = (format_type == 'audio')
        ffmpeg_exe = os.path.abspath(FFMPEG_EXE)
        ffprobe_exe = os.path.join(os.path.dirname(ffmpeg_exe), "ffprobe.exe")
        if not os.path.isfile(ffprobe_exe):
            ffprobe_exe = os.path.join(os.path.dirname(ffmpeg_exe), "ffprobe")

        trim_start_sec = _parse_mm_ss(start_time) if start_time else None
        trim_end_sec = _parse_mm_ss(end_time) if end_time else None
        has_trim = (trim_start_sec is not None and trim_end_sec is not None and trim_end_sec > trim_start_sec)

        q_val = "2160" if quality in ("4k", "2160") else quality
        fmt = 'bestaudio/best' if is_audio else _quality_ceiling_fmt(q_val)

        def _build_opts(extra: dict) -> dict:
            opts = dict(extra)
            base = {
                "quiet": True, "no_warnings": True, "ignoreerrors": True,
                "headers": _YTDLP_HEADERS,
                "ffmpeg_location": ffmpeg_exe,
                "ffprobe_location": ffprobe_exe,
                "paths": {"home": os.path.abspath(odir)},
                "concurrent_fragment_downloads": 4,
                "extractor_args": {"tiktok": {"api_hostname": "api16-normal-c-useast1a.tiktokv.com"}},
            }
            opts.update(base)

            pps = []
            if is_audio:
                opts['format'] = 'bestaudio/best'
                pps.append({'key': 'FFmpegExtractAudio', 'preferredcodec': 'mp3', 'preferredquality': '320'})
                opts['keepvideo'] = False
            else:
                opts["merge_output_format"] = "mp4"

            if has_trim:
                opts['download_ranges'] = yt_dlp.utils.download_range_func(
                    None, [(trim_start_sec, trim_end_sec)]
                )
                opts['force_keyframes_at_cuts'] = True

            if pps:
                opts['postprocessors'] = pps
            return opts

        if is_multi:
            entries = [e for e in info["entries"] if e is not None]
            total = len(entries)
            pl_title = sanitize_filename(info.get("title", "Playlist"))
            pl_dir = os.path.join(odir, pl_title)
            os.makedirs(pl_dir, exist_ok=True)
            pad = 3 if total > 99 else 2
            completed = 0

            for idx, entry in enumerate(entries):
                item_url = entry.get("webpage_url") or entry.get("url") or ""
                item_title = sanitize_filename(entry.get("title", f"Item {idx+1}"))
                completed += 1
                _upd(tid, stage=f"[{completed}/{total}] {item_title}",
                     progress=int(5 + (completed / total) * 80),
                     status_text=f"📥 Downloading {completed}/{total} from playlist…")

                out_tmpl = os.path.join(pl_dir, f"{idx+1:0{pad}d} - {item_title}.%(ext)s")
                dl_opts = _build_opts({
                    "format": fmt, "outtmpl": out_tmpl, "noplaylist": True,
                    "progress_hooks": [_make_progress_hook(
                        tid, 10 + int(80 * (completed - 1) / total),
                        10 + int(80 * completed / total)
                    )]
                })
                with yt_dlp.YoutubeDL(dl_opts) as ydl:
                    ydl.download([item_url or url])

            zname = _fmt_name("zip", "Playlist_")
            zip_path = os.path.join(odir, zname)
            _upd(tid, stage="Packaging playlist ZIP…", progress=95, status_text="🗜️ Compressing playlist into ZIP archive…")
            shutil.make_archive(zip_path.replace(".zip", ""), "zip", pl_dir)
            _upd(tid, status="done", progress=100,
                 stage=f"Playlist Complete ✓ ({completed} items)",
                 download_url=f"/download/{tid}/{quote(zname)}",
                 filepath=zip_path,
                 filename=zname,
                 status_text="🎉 Playlist download complete!")
        else:
            vid_title = sanitize_filename(info.get("title", "media")) or "media"
            status_text = "⚡ Extracting 320kbps MP3…" if is_audio else (
                f"✂️ Downloading segment {start_time}→{end_time}…" if has_trim else "📥 Downloading video stream…"
            )
            _upd(tid, stage=f"Downloading: {vid_title[:40]}", progress=10, status_text=status_text)

            out_tmpl = os.path.join(odir, f"%(title)s.%(ext)s")
            dl_opts = _build_opts({
                "format": fmt, "outtmpl": out_tmpl, "noplaylist": True,
                "progress_hooks": [_make_progress_hook(tid)]
            })
            with yt_dlp.YoutubeDL(dl_opts) as ydl:
                ydl.download([url])

            res_output = _find_output_file(tid)
            if not res_output:
                raise FileNotFoundError("No output media file found after download execution.")

            dl_path, dl_name = res_output

            if thumbnails and not is_audio and embed_thumbnail:
                thumb_url = _fetch_best_thumb(info)
                if thumb_url:
                    thumb_path = os.path.join(odir, "_cover.jpg")
                    if _dl_thumb(thumb_url, thumb_path):
                        temp_out = os.path.join(odir, f"__temp_{dl_name}")
                        if _embed_cover_art(dl_path, thumb_path, temp_out) and os.path.isfile(temp_out):
                            os.replace(temp_out, dl_path)
                        try: os.remove(thumb_path)
                        except: pass

            _upd(
                tid, filepath=dl_path, status="done", progress=100,
                stage="Download Complete ✓",
                download_url=f"/download/{tid}/{quote(dl_name)}",
                title=info.get("title", "media"),
                filename=dl_name,
                status_text="🎉 Download complete!",
                format_type=format_type
            )
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)))
    finally:
        _free_gpu()

# ── 4d. Thumbnail Fetcher ──────────────────────────────────────────────────
def _thumb_worker(tid: str, url: str):
    try:
        import yt_dlp
        opts = {"quiet": True, "no_warnings": True, "ignoreerrors": True, "headers": _YTDLP_HEADERS, "ffmpeg_location": os.path.abspath(FFMPEG_EXE)}
        with yt_dlp.YoutubeDL(opts) as ydl: info = ydl.extract_info(url, download=False)
        thumb_url = sorted(info.get("thumbnails", []), key=lambda t: (t.get("width", 0) or 0) * (t.get("height", 0) or 0), reverse=True)[0].get("url") if info.get("thumbnails") else info.get("thumbnail")
        if not thumb_url: raise ValueError("No thumbnail found")

        r = _requests.get(thumb_url, timeout=30)
        img = Image.open(io.BytesIO(r.content))
        ext = 'png' if img.format == 'PNG' else 'jpg'
        if img.format == 'WEBP': img = img.convert('RGB')
        fname = _fmt_name(ext, "Thumb_")
        fpath = os.path.join(_tdir(tid), fname)
        img.save(fpath, 'JPEG' if ext == 'jpg' else 'PNG', quality=95)
        with open(fpath, "rb") as fh: b64data = base64.b64encode(fh.read()).decode()
        _upd(tid, status="done", progress=100, stage="Thumbnail Ready ✓", download_url=f"/download/{tid}/{fname}", title=info.get("title", "media"), thumbnail_preview=f"data:image/{ext};base64,{b64data}", filename=fname)
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)))

# ── 4e. Upscale (RealESRGAN) ───────────────────────────────────────────────
def _upscale_worker(tid: str, src: str):
    img, output = None, None
    try:
        try:
            from realesrgan import RealESRGANer
            from basicsr.archs.rrdbnet_arch import RRDBNet
            import torch
        except ImportError as imp_err:
            raise RuntimeError(
                f"Aether Upscale requires 'realesrgan' and 'basicsr' packages which are not installed in this environment. "
                f"Install with: pip install realesrgan basicsr. Details: {imp_err}"
            )

        _upd(tid, stage="Initializing CUDA Upscaler…", progress=10)
        model_path = os.path.join(BASE_DIR, "weights", "RealESRGAN_x4plus.pth")
        if not os.path.exists(model_path):
            _upd(tid, stage="Downloading RealESRGAN model weights (first run)…", progress=15)
            os.makedirs(os.path.dirname(model_path), exist_ok=True)
            r = _requests.get("https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth", stream=True, timeout=120)
            r.raise_for_status()
            with open(model_path, 'wb') as f:
                for chunk in r.iter_content(chunk_size=8192): f.write(chunk)

        if not os.path.exists(src):
            raise RuntimeError(f"Input image file not found: {src}")

        device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        model = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=23, num_grow_ch=32, scale=4)
        upsampler = RealESRGANer(
            scale=4, model_path=model_path, dni_weight=None,
            model=model, tile=512, tile_pad=10, pre_pad=0,
            half=(device.type == 'cuda'), device=device
        )

        _upd(tid, stage=f"Upscaling 4× on {device.type.upper()}…", progress=40)
        img = cv2.imread(src, cv2.IMREAD_UNCHANGED)
        if img is None:
            raise RuntimeError("cv2.imread returned None — file may be corrupt or an unsupported format.")

        output, _ = upsampler.enhance(img, outscale=4)

        fname = _fmt_name("png", "Upscale_")
        out_path = os.path.join(_tdir(tid), fname)
        cv2.imwrite(out_path, output)
        preview_b64 = _b64(Image.fromarray(cv2.cvtColor(output, cv2.COLOR_BGR2RGB)))
        _upd(tid, status="done", progress=100, stage="Upscale Ready ✓", download_url=f"/download/{tid}/{fname}", preview=preview_b64)
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)))
    finally:
        _aggressive_gc(img, output)
        _free_gpu()

# ── 4f. Transcribe (Groq Whisper Cloud API Upgrade) ──────────────────────────
def _transcribe_worker(tid: str, src: str, lang_preset: str = "ar"):
    audio_path = None
    GROQ_API_KEY = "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" 
    
    try:
        audio_path = os.path.join(_tdir(tid), "extracted_audio.wav")
        _upd(tid, stage="Extracting Audio…", progress=10)
        
        subprocess.run(
            [FFMPEG_EXE, "-y", "-threads", "0", "-i", src, "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", audio_path],
            check=True, capture_output=True, timeout=300
        )
        
        _upd(tid, stage="Sending to Groq Cloud AirSpace…", progress=40)
        
        url = "https://api.groq.com/openai/v1/audio/transcriptions"
        headers = {"Authorization": f"Bearer {GROQ_API_KEY}"}
        
        system_prompt = "قم بكتابة النص بدقة مع علامات الترقيم."
        if lang_preset == "ar-SA":
            system_prompt = "الكلام باللهجة السعودية والخليجية. اكتب النص بدقة متناهية بدون أخطاء إملائية."
        elif lang_preset == "ar-EG":
            system_prompt = "الكلام باللهجة المصرية العامية. اكتب النص بدقة متناهية بدون أخطاء إملائية."
            
        data = {
            "model": "whisper-large-v3",
            "response_format": "verbose_json",
            "language": "ar" if "ar" in lang_preset else "en",
            "prompt": system_prompt
        }
        
        with open(audio_path, "rb") as audio_file:
            files = {"file": (os.path.basename(audio_path), audio_file, "audio/wav")}
            resp = _requests.post(url, headers=headers, data=data, files=files, timeout=300)
            
        if resp.status_code != 200:
            raise RuntimeError(f"Groq API Error: {resp.text}")
            
        result = resp.json()
        segments, plain_lines = [], []
        srt_lines = []
        
        def format_srt_time(sec):
            hrs = int(sec // 3600)
            mins = int((sec % 3600) // 60)
            secs = int(sec % 60)
            msecs = int((sec - int(sec)) * 1000)
            return f"{hrs:02d}:{mins:02d}:{secs:02d},{msecs:03d}"
        
        for idx, segment in enumerate(result.get("segments", [])):
            def fmt_time(sec):
                m, s = int(sec // 60), int(sec % 60)
                return f"{m:02d}:{s:02d}"
            start_ts, end_ts = fmt_time(segment["start"]), fmt_time(segment["end"])
            text = segment["text"].strip()
            segments.append({"start": start_ts, "end": end_ts, "text": text})
            plain_lines.append(f"[{start_ts} → {end_ts}] {text}")
            
            # Format SRT subtitle block
            start_srt = format_srt_time(segment["start"])
            end_srt = format_srt_time(segment["end"])
            srt_lines.extend([
                str(idx + 1),
                f"{start_srt} --> {end_srt}",
                text,
                ""
            ])
            
        srt_name = _fmt_name("srt", "Transcribe_")
        srt_path = os.path.join(_tdir(tid), srt_name)
        with open(srt_path, "w", encoding="utf-8") as f:
            f.write("\n".join(srt_lines))
            
        transcript_preview = "\n".join(plain_lines)
        _upd(tid, status="done", progress=100, stage="Transcription Ready ✓", segments=segments, transcript_preview=transcript_preview, download_url=f"/download/{tid}/{srt_name}")
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)))
    finally:
        if audio_path and os.path.isfile(audio_path):
            try: os.remove(audio_path)
            except: pass

# ── 4g. Clean-Plate (Inpainting) ───────────────────────────────────────────
def _clean_plate_worker(tid: str, src: str, mask_src: str):
    img, mask, result = None, None, None
    try:
        import numpy as np
        _upd(tid, stage="Loading image & mask…", progress=20)
        img = cv2.imread(src)
        mask = cv2.imread(mask_src, cv2.IMREAD_GRAYSCALE)
        _, mask = cv2.threshold(mask, 10, 255, cv2.THRESH_BINARY)

        _upd(tid, stage="Running TELEA Inpainting…", progress=55)
        result = cv2.inpaint(img, mask, 3, cv2.INPAINT_TELEA)

        fname = _fmt_name("png", "CleanPlate_")
        cv2.imwrite(os.path.join(_tdir(tid), fname), result)
        pil_res = Image.fromarray(cv2.cvtColor(result, cv2.COLOR_BGR2RGB))
        _upd(tid, status="done", progress=100, stage="Clean-Plate Ready ✓", download_url=f"/download/{tid}/{fname}", preview=_b64(pil_res))
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)))
    finally:
        _aggressive_gc(img, mask, result)
        _free_gpu()

# ── 4h. Omni-Campaign ──────────────────────────────────────────────────────
def _omni_campaign_worker(tid: str, transcript: str, api_key: str):
    try:
        _upd(tid, stage="Generating Campaign via Gemini API…", progress=40)
        
        prompt = (
            "You are a World-Class Marketing Director & Omni-Channel Strategist.\n"
            f"Based on the following input text/transcript, generate an enterprise-grade marketing campaign:\n\n"
            f"{transcript}\n\n"
            "You MUST respond with a strict, valid JSON object (no markdown wrapping, no code blocks, just raw JSON). "
            "The JSON structure must match this schema exactly:\n"
            "{\n"
            "  \"campaign_name\": \"String\",\n"
            "  \"target_audience\": [\"String\"],\n"
            "  \"core_message\": \"String\",\n"
            "  \"platforms\": {\n"
            "    \"Facebook\": {\"copy_text\": \"String\", \"emojis\": \"String\", \"hashtags\": \"String\"},\n"
            "    \"Instagram\": {\"copy_text\": \"String\", \"emojis\": \"String\", \"hashtags\": \"String\"},\n"
            "    \"Twitter_X\": {\"copy_text\": \"String\", \"emojis\": \"String\", \"hashtags\": \"String\"},\n"
            "    \"LinkedIn\": {\"copy_text\": \"String\", \"emojis\": \"String\", \"hashtags\": \"String\"}\n"
            "  },\n"
            "  \"visual_ideas\": [\"String\"]\n"
            "}"
        )
        
        if api_key:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
            headers = {"Content-Type": "application/json"}
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json"
                }
            }
            resp = _requests.post(url, headers=headers, json=payload, timeout=60)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini API Error ({resp.status_code}): {resp.text}")
            res_json = resp.json()
            try:
                raw_text = res_json['candidates'][0]['content']['parts'][0]['text'].strip()
                if raw_text.startswith("```"):
                    raw_text = re.sub(r"^```(?:json)?\n", "", raw_text)
                    raw_text = re.sub(r"\n```$", "", raw_text)
                campaign_data = json.loads(raw_text)
            except Exception as parse_err:
                raise RuntimeError(f"Failed to parse model response as JSON: {parse_err}. Raw text: {raw_text}")
        else:
            time.sleep(2.0)
            snippet = transcript[:80] + "..." if len(transcript) > 80 else transcript
            campaign_data = {
                "campaign_name": "AetherFlow OS SaaS Platform Launch",
                "target_audience": ["Marketers", "Creators", "SaaS Founders"],
                "core_message": f"Streamline creative operations with AetherFlow OS: {snippet}",
                "platforms": {
                    "Facebook": {
                        "copy_text": f"Transform your creative workflow! AetherFlow OS lets you process batches, transcribe audio, and enhance resolution with zero local hardware load. Here's a quick look: '{snippet}'",
                        "emojis": "🚀🔥💡",
                        "hashtags": "#SaaS #TechInnovation #Workflow"
                    },
                    "Instagram": {
                        "copy_text": f"Vibrant visuals, zero background friction. AetherFlow OS Batch Alpha is the ultimate designer's tool. Seamless, fast, and gorgeous. '{snippet}'",
                        "emojis": "📸✨🎨",
                        "hashtags": "#DesignInspiration #BatchAlpha #Creativity"
                    },
                    "Twitter_X": {
                        "copy_text": f"Stop waiting for model renders. Run Real-ESRGAN upscaling and Whisper transcriptions in the cloud. Faster. Cleaner. Smart. '{snippet}'",
                        "emojis": "⚡🤖💎",
                        "hashtags": "#Productivity #AITools"
                    },
                    "LinkedIn": {
                        "copy_text": f"Enterprise-grade stability and async architecture. Boost team efficiency by offloading heavy ML pipeline tasks directly to optimized server instances. Details: '{snippet}'",
                        "emojis": "💼📈🎯",
                        "hashtags": "#EnterpriseSaaS #AIOperations #DevOps"
                    }
                },
                "visual_ideas": [
                    "Glassmorphic dashboard mockup displaying process flows.",
                    "Before/after comparison of clean-plate object removal.",
                    "Vibrant typography highlighting key features."
                ]
            }
        _upd(tid, status="done", progress=100, stage="Campaign Ready ✓", campaign=campaign_data)
    except Exception as e:
        _upd(tid, status="error", error=clean_error_msg(str(e)))

# ═════════════════════════════════════════════════════════════════════════════
# [5]  FLASK ROUTES
# ═════════════════════════════════════════════════════════════════════════════

@app.after_request
def _cors(r):
    r.headers["Access-Control-Allow-Origin"] = "*"
    r.headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS,PUT,DELETE"
    r.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Requested-With"
    r.headers["Content-Security-Policy"] = "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval' blob:; connect-src * 'unsafe-inline'; img-src * data: blob: 'unsafe-inline'; frame-src *; style-src * 'unsafe-inline';"
    return r

@app.route("/", defaults={"p": ""}, methods=["OPTIONS"])
@app.route("/<path:p>", methods=["OPTIONS"])
def _opt(p=""): return jsonify({}), 200

@app.route("/")
def root():
    fp = os.path.join(BASE_DIR, "index.html")
    return send_file(fp) if os.path.isfile(fp) else jsonify({"status": "AetherFlow OS v5.0 online"})

@app.route("/<path:p>")
def static_proxy(p):
    fp = os.path.normpath(os.path.join(BASE_DIR, p))
    if os.path.commonpath([BASE_DIR, fp]) != BASE_DIR: return jsonify({"error": "forbidden"}), 403
    return send_file(fp) if os.path.isfile(fp) else (jsonify({"error": "not found"}), 404)

@app.route("/api/health")
def health(): return jsonify({"ok": True, "version": "5.0.0"})

@app.route("/api/alpha-batch", methods=["POST"])
def ep_batch():
    try:
        files = request.files.getlist("image")
        if not files:
            return jsonify({"error": "No 'image' files in upload"}), 400
        tid = str(uuid.uuid4())
        inp = os.path.join(_tdir(tid), "input")
        os.makedirs(inp, exist_ok=True)
        for file in files:
            file.save(os.path.join(inp, os.path.basename(file.filename or f"{uuid.uuid4().hex}.png")))
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(_batch_worker, tid, inp)
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Batch alpha failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/sonic-edit", methods=["POST"])
def ep_sonic():
    try:
        f = request.files.get("file")
        if not f: return jsonify({"error": "No file uploaded"}), 400
        voice_tools = [t.strip() for t in request.form.get('voice_tools', '').split(',') if t.strip()]
        mode = request.form.get('mode', 'audio').strip().lower()
        silence_action = request.form.get('silence_action', 'cut').strip().lower()

        tid = str(uuid.uuid4())
        ext = (f.filename or ('video.mp4' if mode == 'video' else 'audio.mp3')).rsplit('.', 1)[-1].lower()
        src = os.path.join(_tdir(tid), f"input.{ext}")
        f.save(src)
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(
            _sonic_worker, tid, src, voice_tools,
            request.form.get('threshold_db', '-35'),
            request.form.get('min_silence_ms', '400'),
            int(request.form.get('padding_ms', '50')),
            mode, silence_action
        )
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Sonic edit failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/media-meta", methods=["POST"])
def ep_media_meta():
    """
    Blazing-fast metadata extractor. Returns title, thumbnail URL, duration,
    and available format flags. Never downloads — only extract_info(download=False).
    """
    try:
        import yt_dlp
        body = request.get_json(silent=True) or {}
        url = (body.get("url") or "").strip()
        if not url:
            return jsonify({"error": "URL is required"}), 400

        opts = {
            "quiet": True, "no_warnings": True, "ignoreerrors": False,
            "headers": _YTDLP_HEADERS,
            "extractor_args": {"tiktok": {"api_hostname": "api22-normal-c-useast2a.tiktokv.com"}},
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)

        if not info:
            return jsonify({"error": "Could not extract media information. The URL may be private or unsupported."}), 422

        is_playlist = bool(info.get("entries"))
        thumb_url = _fetch_best_thumb(info)
        duration_sec = info.get("duration") or 0
        duration_fmt = f"{int(duration_sec // 60):02d}:{int(duration_sec % 60):02d}" if duration_sec else "??:??"
        available = _detect_available_formats(info)

        return jsonify({
            "title": info.get("title", "Unknown Media"),
            "thumbnail": thumb_url,
            "duration": duration_fmt,
            "duration_sec": duration_sec,
            "is_playlist": is_playlist,
            "uploader": info.get("uploader") or info.get("channel") or "",
            "platform": info.get("extractor_key", "").lower(),
            "available": available,
        })
    except Exception as e:
        err = clean_error_msg(str(e))
        return jsonify({"error": err}), 422

@app.route("/api/media-fetch", methods=["POST"])
def ep_media():
    try:
        body = request.get_json(silent=True) or {}
        fmt_type = body.get("format_type", "both")
        tid = str(uuid.uuid4())
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "format_type": fmt_type, "_t": time.time()}
        
        url = (body.get("url") or body.get("media-url") or "").strip()
        quality = str(body.get("quality") or "best")
        
        embed_thumbnail = body.get("embed_thumb")
        if embed_thumbnail is None:
            embed_thumbnail = body.get("embed_thumbnail", True)
        embed_thumbnail = bool(embed_thumbnail)
        
        download_playlist = body.get("dl_playlist")
        if download_playlist is None:
            download_playlist = body.get("download_playlist", True)
        download_playlist = bool(download_playlist)
        
        start_time = (body.get("crop_start") or body.get("start_time") or "").strip()
        end_time = (body.get("crop_end") or body.get("end_time") or "").strip()
        
        pool.submit(
            _media_worker, tid, url, quality,
            True,  # thumbnails = True
            embed_thumbnail,
            fmt_type, start_time, end_time,
            download_playlist
        )
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Media fetch failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/fetch-thumbnail", methods=["POST"])
def ep_thumbnail():
    try:
        url = ((request.get_json(silent=True) or {}).get("url") or "").strip()
        tid = str(uuid.uuid4())
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(_thumb_worker, tid, url)
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Thumbnail fetch failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/upscale", methods=["POST"])
def ep_upscale():
    try:
        f = request.files.get("file")
        if not f: return jsonify({"error": "No file uploaded"}), 400
        tid = str(uuid.uuid4())
        src = os.path.join(_tdir(tid), f"input.{(f.filename or 'img.png').rsplit('.', 1)[-1].lower()}")
        f.save(src)
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(_upscale_worker, tid, src)
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Upscale failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/transcribe", methods=["POST"])
def ep_transcribe():
    try:
        f = request.files.get("file")
        if not f: return jsonify({"error": "No file uploaded"}), 400
        lang_preset = request.form.get("lang", "ar")
        tid = str(uuid.uuid4())
        src = os.path.join(_tdir(tid), f"input.{(f.filename or 'vid.mp4').rsplit('.', 1)[-1].lower()}")
        f.save(src)
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(_transcribe_worker, tid, src, lang_preset)
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Transcribe failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/clean-plate", methods=["POST"])
def ep_clean_plate():
    try:
        img_file = request.files.get("image")
        mask_file = request.files.get("mask")
        if not img_file or not mask_file: return jsonify({"error": "Both 'image' and 'mask' fields required"}), 400
        tid = str(uuid.uuid4())
        src, mask_src = os.path.join(_tdir(tid), "input_img.png"), os.path.join(_tdir(tid), "input_mask.png")
        img_file.save(src)
        mask_file.save(mask_src)
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(_clean_plate_worker, tid, src, mask_src)
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Clean plate failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/omni-campaign", methods=["POST"])
def ep_omni_campaign():
    try:
        body = request.get_json(silent=True) or {}
        tid = str(uuid.uuid4())
        TASKS[tid] = {"status": "processing", "progress": 0, "stage": "Queued", "_t": time.time()}
        pool.submit(_omni_campaign_worker, tid, (body.get("transcript") or "").strip(), (body.get("api_key") or "").strip())
        return jsonify({"task_id": tid}), 202
    except Exception as e:
        return jsonify({"error": f"Omni campaign failed: {clean_error_msg(str(e))}"}), 500

@app.route("/api/status/<tid>")
def ep_status(tid: str):
    if tid not in TASKS: return jsonify({"error": "Not found"}), 404
    return jsonify({k: v for k, v in TASKS[tid].items() if not k.startswith("_")})

@app.route("/api/status/stream/<tid>")
def ep_status_stream(tid: str):
    if tid not in TASKS:
        return jsonify({"error": "Task not found"}), 404
        
    def event_stream():
        while True:
            task = TASKS.get(tid)
            if not task:
                break
            
            status = task.get("status")
            payload = {k: v for k, v in task.items() if not k.startswith("_")}
            
            yield f"data: {json.dumps(payload)}\n\n"
            
            if status in ("done", "error"):
                break
                
            time.sleep(0.5)
            
    return Response(event_stream(), mimetype="text/event-stream")

@app.route("/download/<tid>/<fname>")
def ep_dl(tid: str, fname: str):
    from urllib.parse import unquote
    clean_fname = unquote(fname)
    res = _find_output_file(tid, clean_fname)
    if not res:
        return jsonify({"error": "File not found or expired"}), 404
    fp, dl_name = res
    mime = mimetypes.guess_type(dl_name)[0] or 'application/octet-stream'
    return send_file(fp, as_attachment=True, download_name=dl_name, mimetype=mime)

@app.route("/api/download-file/<tid>")
def ep_download_file(tid: str):
    task = TASKS.get(tid)
    if not task or task.get("status") != "done":
        return jsonify({"error": "Task not ready or failed"}), 400
    res = _find_output_file(tid)
    if not res:
        return jsonify({"error": "File not found on disk"}), 404
    fp, dl_name = res
    is_audio = task.get("format_type") == "audio" or dl_name.lower().endswith(".mp3")
    mime = 'audio/mpeg' if is_audio else (mimetypes.guess_type(dl_name)[0] or 'application/octet-stream')
    return send_file(fp, as_attachment=True, download_name=dl_name, mimetype=mime)

if __name__ == "__main__":
    print("+--------------------------------------------------+")
    print("|   AetherFlow OS v5.0                             |")
    print("|   Server : http://127.0.0.1:5000                 |")
    print("|   Models : Lazy Loaded & HF Serverless API Enabled|")
    print("|   Workers: 8 x ThreadPoolExecutor                |")
    print("+--------------------------------------------------+")
    app.run(host="0.0.0.0", port=5000, debug=False, threaded=True)