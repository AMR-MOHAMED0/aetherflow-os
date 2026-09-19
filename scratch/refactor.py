import sys
import re

# Read original app.js
with open('app.js', 'r', encoding='utf-8', errors='ignore') as f:
    content = f.read()

print('Initial length:', len(content))

# 1. Update Config to define 3-second fallback polling interval
content = content.replace(
    "const CFG = { BASE: 'http://127.0.0.1:5000', POLL: 800, TDELAY: 32 };",
    "const CFG = { BASE: 'http://127.0.0.1:5000', POLL: 800, FALLBACK_POLL: 3000, TDELAY: 32 };"
)

# 2. Prevent Memory Leaks in Upscale staging
old_upscale = """    if (type === 'upscale') {
      $('us-before').src = URL.createObjectURL(input);
      $('us-after').src = '';
      initSlider('upscale-slider', 'us-bar', 'us-handle', 'us-after-wrap');
  }"""

new_upscale = """    if (type === 'upscale') {
      const usBefore = $('us-before');
      if (usBefore) {
        if (usBefore._blobUrl) {
          URL.revokeObjectURL(usBefore._blobUrl);
          usBefore._blobUrl = null;
        }
        const u = URL.createObjectURL(input);
        usBefore._blobUrl = u;
        usBefore.onload = () => {
          if (usBefore._blobUrl === u) {
            URL.revokeObjectURL(u);
            usBefore._blobUrl = null;
          }
        };
        usBefore.onerror = () => {
          if (usBefore._blobUrl === u) {
            URL.revokeObjectURL(u);
            usBefore._blobUrl = null;
          }
        };
        usBefore.src = u;
      }
      const usAfter = $('us-after');
      if (usAfter) usAfter.src = '';
      initSlider('upscale-slider', 'us-bar', 'us-handle', 'us-after-wrap');
  }"""

content = content.replace(old_upscale, new_upscale)

# 3. Clean Plate: Memory Leak Fix + Mobile Touch Prevention & Drawing + touch-action
old_cp_block = """/* ── Clean Plate Canvas Logic ── */
let cpCanvas, cpCtx, cpImg, isPainting = false;

function initCleanPlate(file) {
    cpImg = $('clean-plate-img');
    cpCanvas = $('clean-plate-canvas');
    if(!cpCanvas || !cpImg) return;
    cpCtx = cpCanvas.getContext('2d', { willReadFrequently: true });

    const url = URL.createObjectURL(file);
    cpImg.onload = () => {
        cpCanvas.width = cpImg.naturalWidth;
        cpCanvas.height = cpImg.naturalHeight;
        cpCtx.lineCap = 'round';
        cpCtx.lineJoin = 'round';
        cpCtx.fillStyle = 'rgba(0,0,0,0)';
        cpCtx.fillRect(0,0,cpCanvas.width, cpCanvas.height);
        $('clean-plate-editor').style.display = 'block';
        $('clean-plate-drop').style.display = 'none';
        $('run-clean-plate').disabled = false;

        let changeBtn = $('cp-change-btn');
        if (!changeBtn) {
            changeBtn = document.createElement('button');
            changeBtn.id = 'cp-change-btn';
            changeBtn.className = 'btn-glass';
            changeBtn.style.cssText = 'padding:8px 14px; font-size:10px;';
            changeBtn.textContent = '↺ Change Image';
            changeBtn.onclick = () => { const inp = $('clean-plate-input'); if(inp) inp.click(); };
            const brushControls = document.querySelector('#clean-plate-editor .brush-controls');
            if (brushControls) brushControls.appendChild(changeBtn);
        }

        const brushSizeInput = $('brush-size');
        const updateBrushCursor = () => {
            const size = parseInt(brushSizeInput ? brushSizeInput.value : 30, 10);
            const r = Math.max(1, size/2);
            const svgSize = size + 4;
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgSize}" height="${svgSize}" viewBox="0 0 ${svgSize} ${svgSize}"><circle cx="${svgSize/2}" cy="${svgSize/2}" r="${r}" fill="rgba(255, 71, 87, 0.3)" stroke="rgba(255, 71, 87, 0.9)" stroke-width="2"/></svg>`;
            const encoded = "data:image/svg+xml;base64," + btoa(svg);
            cpCanvas.style.cursor = `url(${encoded}) ${svgSize/2} ${svgSize/2}, crosshair`;
        };
        if (brushSizeInput) brushSizeInput.addEventListener('input', updateBrushCursor);
        updateBrushCursor();
    };
    cpImg.src = url;
}

window.clearMask = () => { if(cpCtx) cpCtx.clearRect(0,0,cpCanvas.width, cpCanvas.height); };

window.resetCleanPlate = () => {
    S.staged['clean-plate'] = null;
    $('clean-plate-result').src = '';
    $('clean-plate-preview-card').style.display = 'none';
    $('clean-plate-editor').style.display = 'none';
    $('clean-plate-drop').style.display = 'block';
    $('clean-plate-status').textContent = 'Drop Image to Clean';
    $('run-clean-plate').disabled = true;
    $('dl-clean-plate').disabled = true;
    if (cpCtx) cpCtx.clearRect(0, 0, cpCanvas.width, cpCanvas.height);
    const cpImgEl = $('clean-plate-img');
    const inp = $('clean-plate-input');
    if (cpImgEl) cpImgEl.src = '';
    if (inp) inp.value = '';
};

document.addEventListener('DOMContentLoaded', () => {
    cpCanvas = $('clean-plate-canvas');
    if(cpCanvas) {
        const getPos = (e) => {
            const rect = cpCanvas.getBoundingClientRect();
            const scaleX = cpCanvas.width / rect.width;
            const scaleY = cpCanvas.height / rect.height;
            let clientX = e.clientX, clientY = e.clientY;
            if (e.touches && e.touches.length > 0) {
                clientX = e.touches[0].clientX; clientY = e.touches[0].clientY;
            }
            return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
        };

        const startPaint = (e) => { isPainting = true; const p = getPos(e); cpCtx.beginPath(); cpCtx.moveTo(p.x, p.y); };
        const paint = (e) => {
            if (!isPainting) return;
            if(e.cancelable) e.preventDefault();
            const p = getPos(e);
            cpCtx.lineWidth = parseInt($('brush-size').value, 10);
            cpCtx.strokeStyle = 'rgba(255, 71, 87, 0.8)';
            cpCtx.lineTo(p.x, p.y);
            cpCtx.stroke();
        };
        const endPaint = () => { if(isPainting) { isPainting = false; cpCtx.closePath(); } };

        cpCanvas.addEventListener('mousedown', startPaint);
        cpCanvas.addEventListener('mousemove', paint);
        cpCanvas.addEventListener('mouseup', endPaint);
        cpCanvas.addEventListener('mouseleave', endPaint);
        cpCanvas.addEventListener('touchstart', startPaint, {passive:false});
        cpCanvas.addEventListener('touchmove', paint, {passive:false});
        cpCanvas.addEventListener('touchend', endPaint);
    }
});"""

new_cp_block = """/* ── Clean Plate Canvas Logic (Touch-Safe & Leak-Free) ── */
let cpCanvas, cpCtx, cpImg, isPainting = false;
let cpLastX = 0, cpLastY = 0;

function initCleanPlate(file) {
    cpImg = $('clean-plate-img');
    cpCanvas = $('clean-plate-canvas');
    if (!cpCanvas || !cpImg) return;
    
    // Hardware accelerated context and touch scroll prevention
    cpCtx = cpCanvas.getContext('2d', { willReadFrequently: true });
    cpCanvas.style.touchAction = 'none';

    // Revoke previous blob URL if exists
    if (cpImg._blobUrl) {
        URL.revokeObjectURL(cpImg._blobUrl);
        cpImg._blobUrl = null;
    }

    const url = URL.createObjectURL(file);
    cpImg._blobUrl = url;

    cpImg.onload = () => {
        // Immediate memory reclamation once decoded into image buffer
        URL.revokeObjectURL(url);
        if (cpImg._blobUrl === url) cpImg._blobUrl = null;

        cpCanvas.width = cpImg.naturalWidth;
        cpCanvas.height = cpImg.naturalHeight;
        cpCanvas.style.touchAction = 'none';

        cpCtx.lineCap = 'round';
        cpCtx.lineJoin = 'round';
        cpCtx.fillStyle = 'rgba(0,0,0,0)';
        cpCtx.fillRect(0, 0, cpCanvas.width, cpCanvas.height);

        const ed = $('clean-plate-editor');
        const dr = $('clean-plate-drop');
        const runBtn = $('run-clean-plate');
        if (ed) ed.style.display = 'block';
        if (dr) dr.style.display = 'none';
        if (runBtn) runBtn.disabled = false;

        let changeBtn = $('cp-change-btn');
        if (!changeBtn) {
            changeBtn = document.createElement('button');
            changeBtn.id = 'cp-change-btn';
            changeBtn.className = 'btn-glass';
            changeBtn.style.cssText = 'padding:8px 14px; font-size:10px;';
            changeBtn.textContent = '↺ Change Image';
            changeBtn.onclick = () => { const inp = $('clean-plate-input'); if(inp) inp.click(); };
            const brushControls = document.querySelector('#clean-plate-editor .brush-controls');
            if (brushControls) brushControls.appendChild(changeBtn);
        }

        const brushSizeInput = $('brush-size');
        const updateBrushCursor = () => {
            const size = parseInt(brushSizeInput ? brushSizeInput.value : 30, 10);
            const r = Math.max(1, size / 2);
            const svgSize = size + 4;
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgSize}" height="${svgSize}" viewBox="0 0 ${svgSize} ${svgSize}"><circle cx="${svgSize/2}" cy="${svgSize/2}" r="${r}" fill="rgba(255, 71, 87, 0.3)" stroke="rgba(255, 71, 87, 0.9)" stroke-width="2"/></svg>`;
            const encoded = "data:image/svg+xml;base64," + btoa(svg);
            cpCanvas.style.cursor = `url(${encoded}) ${svgSize/2} ${svgSize/2}, crosshair`;
        };
        if (brushSizeInput) brushSizeInput.addEventListener('input', updateBrushCursor);
        updateBrushCursor();
    };

    cpImg.onerror = () => {
        URL.revokeObjectURL(url);
        if (cpImg._blobUrl === url) cpImg._blobUrl = null;
        notify('Failed to load image for Clean-Plate editor', 'error');
    };

    cpImg.src = url;
}

window.clearMask = () => {
    if (cpCtx && cpCanvas) {
        cpCtx.clearRect(0, 0, cpCanvas.width, cpCanvas.height);
    }
};

window.resetCleanPlate = () => {
    S.staged['clean-plate'] = null;
    const cpImgEl = $('clean-plate-img');
    if (cpImgEl) {
        if (cpImgEl._blobUrl) {
            URL.revokeObjectURL(cpImgEl._blobUrl);
            cpImgEl._blobUrl = null;
        }
        cpImgEl.src = '';
    }
    const res = $('clean-plate-result');
    if (res) res.src = '';
    const pc = $('clean-plate-preview-card');
    if (pc) pc.style.display = 'none';
    const ed = $('clean-plate-editor');
    if (ed) ed.style.display = 'none';
    const dr = $('clean-plate-drop');
    if (dr) dr.style.display = 'block';
    const st = $('clean-plate-status');
    if (st) st.textContent = 'Drop Image to Clean';
    const runBtn = $('run-clean-plate');
    if (runBtn) runBtn.disabled = true;
    const dlBtn = $('dl-clean-plate');
    if (dlBtn) dlBtn.disabled = true;
    if (cpCtx && cpCanvas) cpCtx.clearRect(0, 0, cpCanvas.width, cpCanvas.height);
    const inp = $('clean-plate-input');
    if (inp) inp.value = '';
};

function setupCleanPlateCanvasEvents() {
    cpCanvas = $('clean-plate-canvas');
    if (!cpCanvas) return;
    cpCanvas.style.touchAction = 'none';

    const getPos = (e) => {
        const rect = cpCanvas.getBoundingClientRect();
        const scaleX = cpCanvas.width / (rect.width || 1);
        const scaleY = cpCanvas.height / (rect.height || 1);
        let clientX = e.clientX, clientY = e.clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        }
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    };

    const startPaint = (e) => {
        if (e.cancelable) e.preventDefault();
        isPainting = true;
        const p = getPos(e);
        cpLastX = p.x;
        cpLastY = p.y;
        if (cpCtx) {
            const size = parseInt($('brush-size')?.value || 30, 10);
            cpCtx.lineWidth = size;
            cpCtx.lineCap = 'round';
            cpCtx.lineJoin = 'round';
            cpCtx.strokeStyle = 'rgba(255, 71, 87, 0.8)';
            cpCtx.fillStyle = 'rgba(255, 71, 87, 0.8)';
            cpCtx.beginPath();
            cpCtx.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
            cpCtx.fill();
            cpCtx.beginPath();
            cpCtx.moveTo(p.x, p.y);
        }
    };

    const paint = (e) => {
        if (!isPainting || !cpCtx) return;
        if (e.cancelable) e.preventDefault();
        const p = getPos(e);
        const size = parseInt($('brush-size')?.value || 30, 10);
        cpCtx.lineWidth = size;
        cpCtx.lineCap = 'round';
        cpCtx.lineJoin = 'round';
        cpCtx.strokeStyle = 'rgba(255, 71, 87, 0.8)';
        cpCtx.beginPath();
        cpCtx.moveTo(cpLastX, cpLastY);
        cpCtx.lineTo(p.x, p.y);
        cpCtx.stroke();
        cpLastX = p.x;
        cpLastY = p.y;
    };

    const endPaint = (e) => {
        if (isPainting) {
            if (e && e.cancelable) e.preventDefault();
            isPainting = false;
            if (cpCtx) cpCtx.closePath();
        }
    };

    cpCanvas.addEventListener('mousedown', startPaint);
    cpCanvas.addEventListener('mousemove', paint);
    cpCanvas.addEventListener('mouseup', endPaint);
    cpCanvas.addEventListener('mouseleave', endPaint);
    cpCanvas.addEventListener('touchstart', startPaint, { passive: false });
    cpCanvas.addEventListener('touchmove', paint, { passive: false });
    cpCanvas.addEventListener('touchend', endPaint, { passive: false });
    cpCanvas.addEventListener('touchcancel', endPaint, { passive: false });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupCleanPlateCanvasEvents);
} else {
    setupCleanPlateCanvasEvents();
}"""

content = content.replace(old_cp_block, new_cp_block)

# 4. SSE Fallback to 3000ms Polling in startPoll
old_poll_fallback = """function startPollingFallback(tid, type, handleUpdate) {
  let consecutiveErrors = 0;
  S.polls[type] = setInterval(async () => {
    try {
      const res = await fetch(`${CFG.BASE}/api/status/${tid}`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();
      consecutiveErrors = 0;
      handleUpdate(data);
    } catch (e) {
      consecutiveErrors++;
      console.warn(`Polling error for ${type} (consecutive: ${consecutiveErrors}):`, e);
      if (consecutiveErrors >= 5) {
        clearInterval(S.polls[type]);
        delete S.polls[type];
        notify('Connection lost — check server status', 'error');
        showProg(type, false);
        if (type === 'sonic') {
          const rb = $('sonic-render-btn'); if (rb) rb.disabled = false;
        } else if (type === 'fetcher') {
          FetcherState.downloading = false;
        } else {
          const runBtn = $(`run-${type}`); if (runBtn) runBtn.disabled = false;
        }
      }
    }
  }, CFG.POLL);
}"""

new_poll_fallback = """function startPollingFallback(tid, type, handleUpdate) {
  let consecutiveErrors = 0;
  const pollInterval = CFG.FALLBACK_POLL || 3000; // 3-second robust fallback polling
  S.polls[type] = setInterval(async () => {
    try {
      const res = await fetch(`${CFG.BASE}/api/status/${tid}`, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();
      consecutiveErrors = 0;
      handleUpdate(data);
    } catch (e) {
      consecutiveErrors++;
      console.warn(`Polling error for ${type} (consecutive: ${consecutiveErrors}):`, e);
      if (consecutiveErrors >= 6) {
        clearInterval(S.polls[type]);
        delete S.polls[type];
        notify('Server connection lost — please verify backend service', 'error');
        showProg(type, false);
        if (type === 'sonic') {
          const rb = $('sonic-render-btn'); if (rb) rb.disabled = false;
        } else if (type === 'fetcher') {
          FetcherState.downloading = false;
        } else {
          const runBtn = $(`run-${type}`); if (runBtn) runBtn.disabled = false;
        }
      }
    }
  }, pollInterval);
}"""

content = content.replace(old_poll_fallback, new_poll_fallback)

# 5. MediaFetcherUI SSE Fallback polling (3 seconds)
content = content.replace(
    "}, 800);\n      };\n    } catch (err) {",
    "}, 3000);\n      };\n    } catch (err) {"
)

# 6. MediaConverterUI SSE Fallback polling (3 seconds)
content = content.replace(
    "}, 750);\n  },",
    "}, 3000);\n  },"
)

# 7. Clean up redundant headers and duplicate initFetcherView
# Let's inspect duplicate initFetcherView
old_dup_fetcher = """// Backward-compatible global initializer
function initFetcherView() {
  MediaFetcherUI.init();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => MediaFetcherUI.init());
} else {
  MediaFetcherUI.init();
}"""

new_dup_fetcher = """// Global Fetcher Initializer
function initFetcherView() {
  MediaFetcherUI.init();
  try {
    const input = $('media-url');
    if (input && !input.value.trim() && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      navigator.clipboard.readText().then(text => {
        const url = (text || '').trim();
        if (url.startsWith('http://') || url.startsWith('https://')) {
          input.value = url;
          notify('URL auto-detected from clipboard 🚀');
          autoResolveMeta();
        }
      }).catch(() => {});
    }
  } catch (err) {
    console.debug('initFetcherView clipboard read failed:', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => MediaFetcherUI.init());
} else {
  MediaFetcherUI.init();
}"""

content = content.replace(old_dup_fetcher, new_dup_fetcher)

# Remove the second duplicate initFetcherView definition
dup2_fetcher = """/**
 * initFetcherView — called every time the user navigates to the Fetcher tab.
 * Tries to auto-read the clipboard and pre-fill the URL input.
 */
function initFetcherView() {
  try {
    const input = $('media-url');
    if (!input) return;
    // Only auto-paste if the field is empty
    if (input.value.trim()) return;
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      navigator.clipboard.readText().then(text => {
        const url = (text || '').trim();
        if (url.startsWith('http://') || url.startsWith('https://')) {
          input.value = url;
          notify('URL auto-detected from clipboard 🚀');
          autoResolveMeta();
        }
      }).catch(() => {
        // Clipboard permission denied — silent, user can paste manually
      });
    }
  } catch (err) {
    console.debug('initFetcherView clipboard read failed:', err);
  }
}"""

content = content.replace(dup2_fetcher, "")

# Remove duplicate FetcherState and SonicUI section header comments
content = content.replace("/* ── Sonic UI State & Helpers ── */\n/* ── Sonic UI State & Helpers ── */", "/* ── Sonic UI State & Helpers ── */")
content = re.sub(r'/\* ═══════════════════════════════════════════════════════════════════════════════\s+/\* ═══════════════════════════════════════════════════════════════════════════════', '/* ═══════════════════════════════════════════════════════════════════════════════', content)

# 8. Complete onRefAudioSelected in NeuralVoiceUI with Memory Leak Protection and preview handling
old_nv_audio = """  onRefAudioSelected(file) {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !file.name.match(/\\.(wav|mp3|m4a|ogg|flac|aac)$/i)) {
      notify('Please select a valid audio file (.wav, .mp3, .m4a, .ogg)', 'error');
      return;
    }

    this.refAudioFile = file;
    const title = $('nv-ref-title');
    const filename = $('nv-ref-filename');
    const previewBox = $('nv-ref-preview-box');
    const audioPlayer = $('nv-ref-audio-player');
    const clearBtn = $('nv-ref-clear-btn');
    const browseBtn = $('nv-ref-browse-btn');

    if (title) title.textContent = `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    if (filename) filename.textContent = file.name;
    if (previewBox) previewBox.classList.remove('hidden');
    if (clearBtn) clearBtn.style.display = 'inline-block';
    if (browseBtn) browseBtn.style.display = 'none';

    if (audioPlayer) {
      audioPlayer.src = URL.createObjectURL(file);
    }
    notify(`Voice reference "${file.name}" staged successfully`, 'info');
  },

  clearRefAudio() {
    this.refAudioFile = null;
    const inp = $('nv-ref-input');
    if (inp) inp.value = '';
    const title = $('nv-ref-title');
    const previewBox = $('nv-ref-preview-box');
    const audioPlayer = $('nv-ref-audio-player');
    const clearBtn = $('nv-ref-clear-btn');
    const browseBtn = $('nv-ref-browse-btn');

    if (title) title.textContent = 'Drop Reference Voice Sample Here';
    if (previewBox) previewBox.classList.add('hidden');
    if (clearBtn) clearBtn.style.display = 'none';
    if (browseBtn) browseBtn.style.display = 'inline-block';
    if (audioPlayer) {
      audioPlayer.pause();
      audioPlayer.src = '';
    }
  },"""

new_nv_audio = """  onRefAudioSelected(file) {
    if (!file) return;

    // Validate audio file type and extension
    const validAudioRegex = /\\.(wav|mp3|m4a|ogg|flac|aac)$/i;
    const isAudioType = file.type && file.type.startsWith('audio/');
    const isAudioExt = validAudioRegex.test(file.name);

    if (!isAudioType && !isAudioExt) {
      notify('Please select a valid audio file (.wav, .mp3, .m4a, .ogg, .flac)', 'error');
      return;
    }

    this.refAudioFile = file;
    const title = $('nv-ref-title');
    const filename = $('nv-ref-filename');
    const previewBox = $('nv-ref-preview-box') || $('ref-audio-preview');
    const audioPlayer = $('nv-ref-audio-player') || $('ref-audio-player');
    const clearBtn = $('nv-ref-clear-btn');
    const browseBtn = $('nv-ref-browse-btn');

    if (title) title.textContent = `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    if (filename) filename.textContent = file.name;
    if (previewBox) {
      previewBox.classList.remove('hidden');
      previewBox.style.display = 'flex';
    }
    if (clearBtn) clearBtn.style.display = 'inline-block';
    if (browseBtn) browseBtn.style.display = 'none';

    // Safe ObjectURL assignment with automatic memory revocation
    if (audioPlayer) {
      if (this._refAudioUrl) {
        URL.revokeObjectURL(this._refAudioUrl);
        this._refAudioUrl = null;
      }
      const audioUrl = URL.createObjectURL(file);
      this._refAudioUrl = audioUrl;
      audioPlayer.src = audioUrl;

      // Revoke once media data has been buffered into memory
      const revokeAfterLoad = () => {
        if (this._refAudioUrl === audioUrl) {
          URL.revokeObjectURL(audioUrl);
          this._refAudioUrl = null;
        }
      };
      audioPlayer.onloadeddata = revokeAfterLoad;
      audioPlayer.onerror = revokeAfterLoad;
    }
    notify(`Voice reference "${file.name}" staged successfully`, 'info');
  },

  clearRefAudio() {
    this.refAudioFile = null;
    if (this._refAudioUrl) {
      URL.revokeObjectURL(this._refAudioUrl);
      this._refAudioUrl = null;
    }
    const inp = $('nv-ref-input');
    if (inp) inp.value = '';
    const title = $('nv-ref-title');
    const previewBox = $('nv-ref-preview-box') || $('ref-audio-preview');
    const audioPlayer = $('nv-ref-audio-player') || $('ref-audio-player');
    const clearBtn = $('nv-ref-clear-btn');
    const browseBtn = $('nv-ref-browse-btn');

    if (title) title.textContent = 'Drop Reference Voice Sample Here';
    if (previewBox) {
      previewBox.classList.add('hidden');
      previewBox.style.display = 'none';
    }
    if (clearBtn) clearBtn.style.display = 'none';
    if (browseBtn) browseBtn.style.display = 'inline-block';
    if (audioPlayer) {
      audioPlayer.pause();
      audioPlayer.removeAttribute('src');
      audioPlayer.load();
    }
  },"""

content = content.replace(old_nv_audio, new_nv_audio)

# 9. NeuralVoiceUI SSE Fallback polling at 3000ms
old_nv_poll = """  pollFallback(taskId) {
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${CFG.BASE}/api/status/${taskId}`);
        if (!res.ok) return;
        const d = await res.json();
        
        const fill = $('nv-fill');
        const stage = $('nv-stage');
        const pct = $('nv-pct');
        const statusText = $('nv-status-text');
        const btn = $('nv-generate-btn');

        if (fill) fill.style.width = `${d.progress || 0}%`;
        if (pct) pct.textContent = `${d.progress || 0}%`;
        if (stage && d.stage) stage.textContent = d.stage;
        if (statusText && (d.status_text || d.stage)) statusText.textContent = d.status_text || d.stage;

        if (d.status === 'done') {
          clearInterval(timer);
          if (btn) btn.disabled = false;
          this.onGenerationSuccess(d);
        } else if (d.status === 'error') {
          clearInterval(timer);
          if (btn) btn.disabled = false;
          notify(`Synthesis error: ${d.error || 'Unknown failure'}`, 'error');
        }
      } catch (e) {
        console.error('Polling error:', e);
      }
    }, 800);
  },"""

new_nv_poll = """  pollFallback(taskId) {
    let consecutiveErrors = 0;
    const pollInterval = CFG.FALLBACK_POLL || 3000;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${CFG.BASE}/api/status/${taskId}`, { signal: AbortSignal.timeout(4500) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        consecutiveErrors = 0;
        
        const fill = $('nv-fill');
        const stage = $('nv-stage');
        const pct = $('nv-pct');
        const statusText = $('nv-status-text');
        const btn = $('nv-generate-btn');

        if (fill) fill.style.width = `${d.progress || 0}%`;
        if (pct) pct.textContent = `${d.progress || 0}%`;
        if (stage && d.stage) stage.textContent = d.stage;
        if (statusText && (d.status_text || d.stage)) statusText.textContent = d.status_text || d.stage;

        if (d.status === 'done') {
          clearInterval(timer);
          if (btn) btn.disabled = false;
          this.onGenerationSuccess(d);
        } else if (d.status === 'error') {
          clearInterval(timer);
          if (btn) btn.disabled = false;
          notify(`Synthesis error: ${d.error || 'Unknown failure'}`, 'error');
        }
      } catch (e) {
        consecutiveErrors++;
        console.error(`Neural voice polling error (attempt ${consecutiveErrors}):`, e);
        if (consecutiveErrors >= 6) {
          clearInterval(timer);
          const btn = $('nv-generate-btn');
          if (btn) btn.disabled = false;
          notify('Server connection lost during neural voice synthesis', 'error');
        }
      }
    }, pollInterval);
  },"""

content = content.replace(old_nv_poll, new_nv_poll)

# 10. Remove duplicate NeuralVoiceUI.init()
content = content.replace("NeuralVoiceUI.init();\nNeuralVoiceUI.init();", "NeuralVoiceUI.init();")

# Save refactored app.js
with open('app.js', 'w', encoding='utf-8') as f:
    f.write(content)

print('Refactored app.js successfully! New length:', len(content))
