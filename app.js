/**
 * AetherFlow OS  |  app.js
 * Author & Developer: Amr Mohamed Mahmoud
 */

'use strict';

/* ─── Config ────────────────────────────────────────────────────────────────── */
const CFG = { BASE: 'http://127.0.0.1:5000', POLL: 800, FALLBACK_POLL: 3000, TDELAY: 32 };

/* ─── State ─────────────────────────────────────────────────────────────────── */
const S = {
  view: 'batch',
  staged: { batch: [], sonic: null, upscale: null, 'clean-plate': null, transcribe: null },
  results: {},
  polls: {},
  audio: null,
  fetcherQuality: 'best',
};

/* ─── DOM Helpers ───────────────────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);

/* ═══════════════════════════════════════════════════════════════════════════════
   1. GLOBAL NAVIGATION & HASH JUMP INTERCEPTOR (Fixes URL # Jump & Scroll Reset)
═══════════════════════════════════════════════════════════════════════════════ */
document.addEventListener('click', (e) => {
  const anchor = e.target.closest('a');
  if (anchor) {
    const href = anchor.getAttribute('href');
    // Prevent default jump for placeholder, hash, or empty anchor links
    if (!href || href === '#' || href === '#/' || href === 'javascript:void(0)' || href === 'javascript:void(0);' || (href.startsWith('#') && !document.querySelector(href))) {
      e.preventDefault();
      return false;
    }
  }
}, { capture: true });

/* ═══════════════════════════════════════════════════════════════════════════════
   2. HIGH-PERFORMANCE CUSTOM CURSOR CONTROLLER (GPU-Accelerated & 0% CPU Idle)
   - Viewport-relative tracking via clientX/clientY (immune to page scroll & layout shifts).
   - Forced GPU hardware acceleration strictly using translate3d(x, y, 0).
   - 0% CPU Idle auto-pause: cancelAnimationFrame when mouse converges/stationary.
   - Non-blocking pointer-events: none !important hard-enforced in DOM & CSS.
   - Full interactive hover states (buttons, links, inputs, .interactive-element, chips).
═══════════════════════════════════════════════════════════════════════════════ */
(() => {
  try {
    const isTouch = window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || !window.matchMedia('(hover: hover)').matches);
    const isReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isTouch || isReduced) return;

    let targetX = -100, targetY = -100;
    let dotX = -100, dotY = -100;
    let ringX = -100, ringY = -100;
    let isVisible = false;
    let isStationary = true;
    let rafId = null;

    function ensureCursorElements() {
      let dot = document.getElementById('cursor-dot');
      let ring = document.getElementById('cursor-ring') || document.getElementById('cursor-outline');

      if (!dot) {
        dot = document.createElement('div');
        dot.id = 'cursor-dot';
        document.body.appendChild(dot);
      }
      if (!ring) {
        ring = document.createElement('div');
        ring.id = 'cursor-ring';
        document.body.appendChild(ring);
      }

      dot.style.setProperty('pointer-events', 'none', 'important');
      ring.style.setProperty('pointer-events', 'none', 'important');
      dot.style.setProperty('user-select', 'none', 'important');
      ring.style.setProperty('user-select', 'none', 'important');
      dot.style.setProperty('position', 'fixed', 'important');
      ring.style.setProperty('position', 'fixed', 'important');

      return { dot, ring };
    }

    function initCursor() {
      const { dot, ring } = ensureCursorElements();

      function scheduleRender() {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(renderCursor);
      }

      function renderCursor() {
        rafId = null;
        if (!isVisible) return;

        const dX = targetX - dotX;
        const dY = targetY - dotY;
        const rX = targetX - ringX;
        const rY = targetY - ringY;

        dotX += dX * 0.75;
        dotY += dY * 0.75;
        ringX += rX * 0.18;
        ringY += rY * 0.18;

        dot.style.transform = `translate3d(${dotX.toFixed(2)}px, ${dotY.toFixed(2)}px, 0)`;
        ring.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;

        // Sleep RAF if elements have converged (0% CPU idle)
        const delta = Math.abs(dX) + Math.abs(dY) + Math.abs(rX) + Math.abs(rY);
        if (delta > 0.05) {
          scheduleRender();
        } else {
          isStationary = true;
          if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        }
      }

      // Viewport-relative mousemove tracking (Passive, zero layout calculation)
      window.addEventListener('mousemove', (e) => {
        targetX = e.clientX;
        targetY = e.clientY;

        if (!isVisible && (targetX > 0 || targetY > 0)) {
          isVisible = true;
          dotX = targetX;
          dotY = targetY;
          ringX = targetX;
          ringY = targetY;
          dot.classList.add('visible');
          ring.classList.add('visible');
        }

        if (isStationary) {
          isStationary = false;
          scheduleRender();
        }
      }, { passive: true });

      // Interactive hover selector
      const interactiveSelector = `
        button, a, select, textarea, [role="button"], [role="tab"], [role="menuitem"],
        .nav-item, .pill, .drop-zone, .social-btn, .preset-chip, .quality-card,
        .slider-wrap, .interactive-element, .cyber-switch, .btn-neon, .btn-glass,
        input:not([type="hidden"])
      `;

      // Hover state detection with event delegation
      document.addEventListener('mouseover', (e) => {
        const target = e.target;
        if (target && target.closest && target.closest(interactiveSelector)) {
          ring.classList.add('hovered');
          dot.classList.add('hovered');
        }
      }, { passive: true });

      document.addEventListener('mouseout', (e) => {
        const target = e.target;
        if (target && target.closest && target.closest(interactiveSelector)) {
          ring.classList.remove('hovered');
          dot.classList.remove('hovered');
        }
      }, { passive: true });

      // Click burst effect
      window.addEventListener('mousedown', () => {
        ring.classList.remove('bursting');
        requestAnimationFrame(() => {
          if (ring) ring.classList.add('bursting');
        });
      }, { passive: true });

      ring.addEventListener('animationend', () => {
        ring.classList.remove('bursting');
      });

      // Window boundary safety
      document.addEventListener('mouseleave', () => {
        dot.classList.remove('visible');
        ring.classList.remove('visible');
        isVisible = false;
      }, { passive: true });

      document.addEventListener('mouseenter', () => {
        if (targetX > 0 || targetY > 0) {
          dot.classList.add('visible');
          ring.classList.add('visible');
          isVisible = true;
          isStationary = false;
          scheduleRender();
        }
      }, { passive: true });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initCursor);
    } else {
      initCursor();
    }
  } catch (err) {
    console.warn('[AetherFlow] Custom cursor bypassed safely:', err);
  }
})();

/* ═══════════════════════════════════════════════════════════════════════════════
   2. TOAST NOTIFICATIONS
═══════════════════════════════════════════════════════════════════════════════ */
function notify(msg, type = 'info') {
  const box = $('toasts');
  const toast = document.createElement('div');
  toast.className = 'toast' + (type === 'error' ? ' danger' : '');
  toast.textContent = msg;
  box.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(120%) scale(0.9)';
    setTimeout(() => toast.remove(), 500);
  }, 4500);
}

/* ═══════════════════════════════════════════════════════════════════════════════
   3. VIEW SWITCHER & TERMINAL
═══════════════════════════════════════════════════════════════════════════════ */
window.setView = (id) => {
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
  const nav = $(`nav-${id}`);
  if(nav) nav.classList.add('active');
  const view = $(`view-${id}`);
  if(view) view.classList.add('active');
  S.view = id;
  if (id === 'terminal')  bootTerminal();
  if (id === 'fetcher')   initFetcherView();
  if (id === 'converter') initConverterView();
};

async function typeLine(box, text, cls = 'log-sys') {
  const line = document.createElement('div');
  line.className = 'log-line ' + cls;
  box.appendChild(line);
  for (const ch of text) {
    line.textContent += ch;
    box.scrollTop = box.scrollHeight;
    await new Promise(r => setTimeout(r, CFG.TDELAY));
  }
}

async function bootTerminal() {
  const box = $('term-box');
  if (box.dataset.booted) return;
  box.innerHTML = '';
  const lines = [
    { t: '[BOOT] AetherFlow OS v5.0 initializing…', c: 'log-boot' },
    { t: '[SYS]  Lazy-loading Protocol Engaged', c: 'log-sys' },
    { t: '[SYS]  CUDA Hardware Acceleration Configured', c: 'log-sys' },
    { t: '[SYS]  Aether Upscale    : Real-ESRGAN x4 PyTorch', c: 'log-sys' },
    { t: '[SYS]  Clean-Plate       : cv2.inpaint (TELEA Algorithm)', c: 'log-sys' },
    { t: '[SYS]  Transcribe        : Whisper Base (Auto-Detect)', c: 'log-sys' },
    { t: '[SYS]  Lead Software Engineer: Amr Mohamed Mahmoud', c: 'log-sys' },
    { t: '[OK]   AetherFlow Creative Pipeline — Ready.', c: 'log-ok'  },
  ];
  for (const { t, c } of lines) await typeLine(box, t, c);
  const cur = document.createElement('span');
  cur.className = 'log-cursor';
  box.lastChild.appendChild(cur);
  box.dataset.booted = 'true';
}

/* ═══════════════════════════════════════════════════════════════════════════════
   4. FILE STAGING & CANVAS LOGIC
═══════════════════════════════════════════════════════════════════════════════ */
window.onFile = (input, type) => {
  if (!input) return;

  S.results[type] = null;
  const pb = $(type + '-prog');
  if (pb) pb.style.display = 'none';

  if (type === 'sonic') {
      const pc = $('sonic-preview-container');
      if (pc) { pc.style.display = 'none'; pc.classList.add('hidden'); }
      const pcard = $('sonic-player-card');
      if (pcard) pcard.style.display = 'none';
      if (S.audio) { S.audio.pause(); S.audio = null; }
      const sonicFill = $('sonic-fill');
      if (sonicFill) sonicFill.style.width = '0%';
      const sonicPct = $('sonic-pct');
      if (sonicPct) sonicPct.textContent = '0%';
  } else if (type === 'batch') {
      const pc = $('batch-preview-card');
      if (pc) pc.style.display = 'none';
  } else if (type === 'upscale') {
      const pc = $('upscale-preview-card');
      if (pc) pc.style.display = 'none';
  } else if (type === 'transcribe') {
      const pc = $('transcribe-preview-card');
      if (pc) pc.style.display = 'none';
  } else if (type === 'clean-plate') {
      const pc = $('clean-plate-preview-card');
      if (pc) pc.style.display = 'none';
  }

  if (type === 'batch') {
    const files = Array.from(input);
    if (!files.length) return;
    S.staged.batch = files;
    $('batch-status').textContent = `${files.length} Asset${files.length > 1 ? 's' : ''} Loaded`;
    $('run-batch').disabled = false;
    return;
  }

  if (!(input instanceof File)) return;
  S.staged[type] = input;
  $(`${type}-status`).textContent = input.name;
  if (type === 'sonic') {
    const renderBtn = $('sonic-render-btn');
    if (renderBtn) {
      renderBtn.disabled = false;
      renderBtn.style.pointerEvents = 'auto';
      renderBtn.style.opacity = '1';
    }
    return;
  }
  const runBtn = $(`run-${type}`);
  if(runBtn) runBtn.disabled = false;

  if (type === 'upscale') {
      $('us-before').src = URL.createObjectURL(input);
      $('us-after').src = '';
      initSlider('upscale-slider', 'us-bar', 'us-handle', 'us-after-wrap');
  } else if (type === 'clean-plate') {
      if (S.staged['clean-plate']) resetCleanPlate();
      initCleanPlate(input);
  }
};

/* ── Clean Plate Canvas Logic (Touch-Safe & Leak-Free) ── */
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
}

function getSolidMaskBlob() {
    return new Promise((resolve) => {
        const tempC = document.createElement('canvas');
        tempC.width = cpCanvas.width; tempC.height = cpCanvas.height;
        const tctx = tempC.getContext('2d');
        tctx.fillStyle = 'black'; tctx.fillRect(0,0,tempC.width, tempC.height);

        const imgData = cpCtx.getImageData(0,0,cpCanvas.width, cpCanvas.height);
        const data = imgData.data;
        const outData = tctx.getImageData(0,0,tempC.width, tempC.height);
        const outD = outData.data;

        for(let i=0; i<data.length; i+=4) {
            if(data[i+3] > 0) { outD[i] = 255; outD[i+1] = 255; outD[i+2] = 255; outD[i+3] = 255; }
        }
        tctx.putImageData(outData, 0, 0);
        tempC.toBlob(blob => resolve(blob), 'image/png');
    });
}

/* ═══════════════════════════════════════════════════════════════════════════════
    5. RUN DISPATCHER
═══════════════════════════════════════════════════════════════════════════════ */
window.run = async (type) => {
  if (type === 'sonic')         { runSonic(); return; }
  if (type === 'omni-campaign') { runOmniCampaign(); return; }

  const fd = new FormData();
  if (type === 'batch') {
    if (!S.staged.batch.length) return;
    S.staged.batch.forEach(f => fd.append('image', f));
  } else if (type === 'clean-plate') {
    if (!S.staged['clean-plate']) return;
    fd.append('image', S.staged['clean-plate']);
    fd.append('mask', await getSolidMaskBlob(), 'mask.png');
  } else {
    if (!S.staged[type]) return;
    fd.append('file', S.staged[type]);
  }

  setProgress(type, 0, 'Uploading…');
  showProg(type, true);
  const runBtn = $(`run-${type}`);
  if(runBtn) runBtn.disabled = true;

  try {
    let ep = '/api/alpha-image';
    if(type === 'batch') ep = '/api/alpha-batch';
    else if(type === 'upscale') ep = '/api/upscale';
    else if(type === 'transcribe') ep = '/api/transcribe';
    else if(type === 'clean-plate') ep = '/api/clean-plate';

    const res = await fetch(`${CFG.BASE}${ep}`, { method: 'POST', body: fd, signal: AbortSignal.timeout(300_000) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    startPoll(data.task_id, type);
  } catch (err) {
    notify(err.message, 'error');
    showProg(type, false);
    if(runBtn) runBtn.disabled = false;
    if(type === 'sonic') { const rb = $('sonic-render-btn'); if(rb) rb.disabled = false; }
  }
};

/* ═══════════════════════════════════════════════════════════════════════════════
   6. POLLING (SSE + HTTP fallback)
═══════════════════════════════════════════════════════════════════════════════ */
function startPoll(tid, type) {
  if (S.polls[type]) {
    if (S.polls[type] instanceof EventSource) S.polls[type].close();
    else clearInterval(S.polls[type]);
    delete S.polls[type];
  }

  const handleUpdate = (data) => {
    setProgress(type, data.progress || 0, data.stage || '…');
    const stEl = $(`${type}-status-text`);
    if (stEl && data.status_text) stEl.textContent = data.status_text;

    if (data.status === 'done') {
      cleanupConnection();
      S.results[type] = data;

      if (type === 'batch' && data.fail_count > 0) {
        notify(`Batch complete: ${data.success_count} succeeded, ${data.fail_count} failed.`, 'error');
        const term = $('term-box');
        if (term && term.dataset.booted === 'true' && data.failures) {
          data.failures.forEach(f => {
            const line = document.createElement('div');
            line.className = 'log-line log-sys';
            line.textContent = `[FAIL] ${f.name}: ${f.error}`;
            term.appendChild(line);
          });
        }
      } else {
        notify(`${type.charAt(0).toUpperCase() + type.slice(1)} complete ✓`);
      }

      if (type === 'sonic') {
        showProg('sonic', false);
        const renderBtn = $('sonic-render-btn');
        if (renderBtn) renderBtn.disabled = false;
        const previewContainer = $('sonic-preview-container');
        if (previewContainer) {
          previewContainer.style.display = 'block';
          previewContainer.classList.remove('hidden');
          try {
            if (typeof showDurationBanner === 'function') showDurationBanner(data.original_duration, data.new_duration);
            const mediaUrl = data.download_url.startsWith('http') ? data.download_url : `${CFG.BASE}${data.download_url}`;

            const playerCardAudio = $('sonic-player-card');
            const playerCardVideo = $('sonic-video-player-card');
            const resultTag = $('sonic-result-tag');

            if (data.mode === 'video' || (data.download_url && data.download_url.endsWith('.mp4'))) {
              if (playerCardAudio) playerCardAudio.style.display = 'none';
              if (playerCardVideo) playerCardVideo.style.display = 'block';
              if (resultTag) resultTag.textContent = 'Optimized Video Master (100% Quality CRF 17)';
              const vPlayer = $('sonic-video-player');
              if (vPlayer) {
                vPlayer.src = mediaUrl;
                vPlayer.load();
              }
            } else {
              if (playerCardVideo) playerCardVideo.style.display = 'none';
              if (playerCardAudio) playerCardAudio.style.display = 'block';
              if (resultTag) resultTag.textContent = 'Optimized Audio Master (320kbps MP3)';
              if (typeof initAudioPlayer === 'function') initAudioPlayer(mediaUrl);
            }

            const dlBtn = $('sonic-download-btn');
            if (dlBtn) dlBtn.onclick = () => dlResult('sonic');
          } catch (err) {
            console.error('Sonic player init failed:', err);
          }
        }
      } else if (type === 'fetcher') {
        // Fetcher-specific done handling
        renderFetcherDone(data, tid);
      } else {
        renderResult(type, data, tid);
      }

      const dlBtn = $(`dl-${type}`);
      if (dlBtn) dlBtn.disabled = false;

    } else if (data.status === 'error') {
      cleanupConnection();
      notify('Error: ' + (data.error || 'Unknown'), 'error');
      showProg(type, false);

      if (type === 'fetcher') {
        FetcherState.downloading = false;
        const card = $('media-card');
        if (card) card.style.opacity = '1';
        const pills = document.querySelectorAll('.format-pill');
        pills.forEach(p => {
          p.disabled = false;
          p.style.opacity = '1';
          p.style.pointerEvents = 'auto';
        });
      } else if (type === 'sonic') {
        const rb = $('sonic-render-btn');
        if (rb) rb.disabled = false;
      } else {
        const runBtn = $(`run-${type}`);
        if (runBtn) runBtn.disabled = false;
      }
    }
  };

  const cleanupConnection = () => {
    if (S.polls[type]) {
      if (S.polls[type] instanceof EventSource) S.polls[type].close();
      else clearInterval(S.polls[type]);
      delete S.polls[type];
    }
  };

  if (window.EventSource) {
    const sseUrl = `${CFG.BASE}/api/status/stream/${tid}`;
    const source = new EventSource(sseUrl);
    S.polls[type] = source;

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleUpdate(data);
      } catch (err) {
        console.error('Error parsing SSE event data:', err);
      }
    };

    source.onerror = (err) => {
      console.warn('SSE closed/failed. Falling back to HTTP polling...', err);
      source.close();
      startPollingFallback(tid, type, handleUpdate);
    };
  } else {
    startPollingFallback(tid, type, handleUpdate);
  }
}

function startPollingFallback(tid, type, handleUpdate) {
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
}

/* ═══════════════════════════════════════════════════════════════════════════════
   7. RESULT RENDERING & SLIDERS
═══════════════════════════════════════════════════════════════════════════════ */
function renderFetcherDone(data, tid) {
  showProg('fetcher', false);
  FetcherState.downloading = false;
  const card = $('media-card');
  if (card) card.style.opacity = '1';

  // Re-enable all format-pills and smart buttons
  const pills = document.querySelectorAll('.format-pill, .btn-smart');
  pills.forEach(p => {
    p.disabled = false;
    p.style.opacity = '1';
    p.style.pointerEvents = 'auto';
  });

  const resultCard = $('fetcher-result-card');
  const metaEl = $('fetcher-result-meta');
  const dlBtn = $('fetcher-download-btn');

  const fileUrl = `${CFG.BASE}/api/download-file/${tid}`;
  const filename = data.filename || 'media.mp4';

  if (metaEl) metaEl.textContent = `${data.title || filename} (${data.filename || ''})`;

  if (dlBtn) {
    dlBtn.onclick = () => triggerDownload(fileUrl, filename);
  }

  if (resultCard) resultCard.style.display = 'block';

  // Auto-trigger browser download dialog for seamless UX
  try {
    triggerDownload(fileUrl, filename);
  } catch (err) {
    console.error('Auto download trigger failed:', err);
  }
}

function renderResult(type, data, tid) {
  if (type === 'batch' && data.previews?.length) {
    const card = $('batch-preview-card'), grid = $('batch-previews');
    if (card) card.style.display = 'block';
    grid.innerHTML = '';
    data.previews.forEach(p => {
      const div = document.createElement('div');
      div.className = 'batch-thumb';
      const img = document.createElement('img');
      img.src = p.preview;
      img.alt = p.name;
      const nameDiv = document.createElement('div');
      nameDiv.className = 'batch-thumb-name';
      nameDiv.textContent = p.name;
      div.appendChild(img);
      div.appendChild(nameDiv);
      grid.appendChild(div);
    });
  } else if (type === 'upscale' && data.preview) {
      $('us-after').src = data.preview;
      $('upscale-preview-card').style.display = 'block';
      initSlider('upscale-slider', 'us-bar', 'us-handle', 'us-after-wrap');
      const dlUp = $('dl-upscale');
      if (dlUp) dlUp.disabled = false;
  } else if (type === 'clean-plate' && data.preview) {
      $('clean-plate-editor').style.display = 'none';
      $('clean-plate-result').src = data.preview;
      $('clean-plate-preview-card').style.display = 'block';
      const dlCp = $('dl-clean-plate');
      if (dlCp) dlCp.disabled = false;
  } else if (type === 'transcribe') {
      const container = $('transcribe-result-container');
      if (container) {
          container.innerHTML = '';
          if (Array.isArray(data.segments) && data.segments.length > 0) {
              data.segments.forEach(seg => {
                  const p = document.createElement('p');
                  p.style.marginBottom = '10px';
                  const ts = document.createElement('span');
                  ts.style.cssText = 'color:var(--acc);font-weight:600;font-size:12px;';
                  ts.textContent = `[${seg.start} → ${seg.end}]`;
                  const txt = document.createElement('span');
                  txt.style.cssText = 'font-size:14px;opacity:0.9;';
                  txt.textContent = seg.text;
                  p.appendChild(ts);
                  p.appendChild(document.createTextNode(' '));
                  p.appendChild(txt);
                  container.appendChild(p);
              });
          } else if (data.transcript_preview) {
              const pre = document.createElement('pre');
              pre.style.cssText = 'white-space:pre-wrap;font-size:13px;opacity:0.85;';
              pre.textContent = data.transcript_preview;
              container.appendChild(pre);
          } else {
              container.innerText = 'No transcript data returned.';
          }
      }
      const prevCard = $('transcribe-preview-card');
      if (prevCard) prevCard.style.display = 'block';
  } else if (type === 'omni-campaign' && data.campaign) {
      const card = $('omni-results-card');
      if (card) {
          const campaign = data.campaign;

          let audienceHtml = '';
          if (Array.isArray(campaign.target_audience)) {
              audienceHtml = campaign.target_audience.map(aud =>
                `<span style="margin: 2px; padding: 4px 8px; font-size: 11px; background: rgba(0,255,255,0.15); border: 1px solid var(--acc); border-radius: 4px; display: inline-block; color: #fff;">${aud}</span>`
              ).join(' ');
          }

          let visualHtml = '';
          if (Array.isArray(campaign.visual_ideas)) {
              visualHtml = campaign.visual_ideas.map(idea =>
                `<li style="margin-bottom: 6px; font-size: 13px; opacity: 0.9;"><span style="color: var(--acc); margin-right: 8px;">◈</span>${idea}</li>`
              ).join('');
          }

          let platformsHtml = '';
          const platformMeta = {
              'Facebook':  { icon: '📘', color: '#1877f2' },
              'Instagram': { icon: '📸', color: '#e1306c' },
              'Twitter_X': { icon: '🐦', color: '#1da1f2' },
              'LinkedIn':  { icon: '💼', color: '#0077b5' }
          };

          if (campaign.platforms) {
              platformsHtml = Object.keys(platformMeta).map(pKey => {
                  const pData = campaign.platforms[pKey] || { copy_text: '', emojis: '', hashtags: '' };
                  const meta = platformMeta[pKey];
                  const fullCopy = `${pData.copy_text} ${pData.emojis} ${pData.hashtags}`.replace(/'/g, "\\'").replace(/"/g, '&quot;');

                  return `
                    <div class="omni-box" style="background:rgba(0,0,0,0.5); border:1px solid var(--border); padding:20px; border-radius:var(--r-lg); display:flex; flex-direction:column; justify-content:space-between; min-height: 250px;">
                      <div>
                        <div style="font-size:14px; color:${meta.color}; margin-bottom:12px; font-weight:bold; letter-spacing:1px; display:flex; align-items:center; gap:8px;">
                          <span aria-hidden="true">${meta.icon}</span> ${pKey}
                        </div>
                        <div style="font-size:13px; color:var(--txt); line-height:1.6; margin-bottom: 12px; white-space:pre-wrap;">${pData.copy_text}</div>
                        <div style="font-size:16px; margin-bottom: 8px;">${pData.emojis}</div>
                        <div style="font-size:12px; color:var(--acc); font-family:'Fira Code';">${pData.hashtags}</div>
                      </div>
                      <button class="btn-glass" onclick="copyTextToClipboard('${fullCopy}', '${pKey}')" style="margin-top: 16px; width: 100%; font-size: 11px; padding: 8px 12px; display: flex; align-items: center; justify-content: center; gap: 6px;">
                        📋 Copy Copywriting
                      </button>
                    </div>
                  `;
              }).join('');
          }

          card.innerHTML = `
            <div class="section-tag">Generated Campaign Dashboard</div>
            <h2 style="font-family:'Space Grotesk'; font-size: 22px; color: #fff; margin-bottom: 8px;">${campaign.campaign_name || 'Campaign'}</h2>

            <div style="background:rgba(0,0,0,0.3); border:1px solid var(--border); padding:16px; border-radius:var(--r-md); margin-bottom: 24px;">
              <div style="font-size: 12px; color: var(--acc); text-transform: uppercase; font-weight: bold; margin-bottom: 4px;">Core Message</div>
              <p style="font-size: 14px; opacity: 0.95; line-height: 1.5; margin: 0 0 12px 0;">${campaign.core_message || ''}</p>
              <div style="font-size: 12px; color: var(--acc); text-transform: uppercase; font-weight: bold; margin-bottom: 4px;">Target Audience</div>
              <div>${audienceHtml}</div>
            </div>

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:20px; margin-bottom: 24px;">
              ${platformsHtml}
            </div>

            <div style="background:rgba(0,0,0,0.3); border:1px solid var(--border); padding:16px; border-radius:var(--r-md);">
              <div style="font-size: 12px; color: var(--acc); text-transform: uppercase; font-weight: bold; margin-bottom: 8px;">Visual direction ideas</div>
              <ul style="list-style:none; padding:0; margin:0;">
                ${visualHtml}
              </ul>
            </div>
          `;
          card.style.display = 'block';
      }
  }
}

window.sendToOmni = () => {
    const container = $('transcribe-result-container');
    const text = container ? container.innerText : '';
    if(text) {
        setView('omni-campaign');
        $('omni-input-text').value = text;
        $('run-omni').disabled = false;
        notify('Transcript sent to Omni-Campaign ✓');
    }
};

window.copyTranscription = () => {
    const container = $('transcribe-result-container');
    if(!container) return;
    const text = container.innerText;
    navigator.clipboard.writeText(text).then(() => notify('Transcription copied to clipboard ✓')).catch(e => notify('Failed to copy', 'error'));
};

async function triggerDownload(url, filename) {
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const contentType = resp.headers.get('content-type') || 'application/octet-stream';
    const blob = await resp.blob();
    const typedBlob = new Blob([blob], { type: contentType });
    const blobUrl = URL.createObjectURL(typedBlob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
  } catch (err) {
    console.error('Download failed, using standard fallback:', err);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

window.dlResult = async (type) => {
  const r = S.results[type];
  if (!r?.download_url) {
    notify('Download link not ready or expired.', 'error');
    return;
  }

  const url = r.download_url.startsWith('http') ? r.download_url : `${CFG.BASE}${r.download_url}`;
  let filename = url.substring(url.lastIndexOf('/') + 1) || `aetherflow_${type}_${Date.now()}.zip`;

  const dlBtn = $(`dl-${type}`);
  const originalText = dlBtn ? dlBtn.innerHTML : '';
  if (dlBtn) {
    dlBtn.disabled = true;
    dlBtn.innerHTML = '⚡ Fetching file...';
  }

  try {
    await triggerDownload(url, filename);
    notify('Download started ✓');
  } catch (err) {
    notify('Download failed', 'error');
  } finally {
    if (dlBtn) {
      dlBtn.disabled = false;
      dlBtn.innerHTML = originalText;
    }
  }
};

/* ── Elite Before/After Slider ── */
function initSlider(wrapId, barId, handleId, afterId) {
  const wrap = $(wrapId), bar = $(barId), handle = $(handleId), after = $(afterId);
  if(!wrap || !bar || !handle || !after) return;
  let dragging = false;

  const move = (x) => {
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const pct = Math.max(0, Math.min(100, ((x - rect.left) / rect.width) * 100));
    bar.style.left = handle.style.left = after.style.width = pct + '%';
  };

  const newWrap = wrap.cloneNode(true);
  wrap.parentNode.replaceChild(newWrap, wrap);

  const w = $(wrapId);
  w.addEventListener('mousedown',  () => dragging = true);
  document.addEventListener('mouseup', () => dragging = false);
  document.addEventListener('mousemove', e => { if (dragging) move(e.clientX); });
  w.addEventListener('touchmove', e => move(e.touches[0].clientX), {passive:true});
  w.addEventListener('click', e => move(e.clientX));
  move(w.getBoundingClientRect().left + (w.offsetWidth / 2));
}

/* ═══════════════════════════════════════════════════════════════════════════════
   8. SPECIFIC RUNNERS (Sonic, Omni)
═══════════════════════════════════════════════════════════════════════════════ */
/* ── Sonic UI State & Helpers ── */
window.SonicUI = {
  mode: 'audio',
  silenceAction: 'cut',
  activePreset: 'audio_vo',
  presets: {
    video_shorts:  { name: 'Shorts / Reels',      thresh: -30, dur: 0.3, pad: 100, outro: 1.5 },
    video_yt:      { name: 'YouTube (Natural)',   thresh: -35, dur: 0.5, pad: 150, outro: 3.0 },
    video_corp:    { name: 'Corporate (Safe)',    thresh: -42, dur: 0.8, pad: 250, outro: 5.0 },
    audio_podcast: { name: 'Podcast Fast',        thresh: -32, dur: 0.4, pad: 120, outro: 3.0 },
    audio_vo:      { name: 'Voiceover (Natural)', thresh: -36, dur: 0.5, pad: 150, outro: 3.0 },
    audio_breath:  { name: 'Breath Removal',      thresh: -25, dur: 0.2, pad: 80,  outro: 2.0 },
  },
  setMode(m) {
    this.mode = m;
    const btnAudio = $('sonic-mode-audio');
    const btnVideo = $('sonic-mode-video');
    const title = $('sonic-title');
    const sub = $('sonic-sub');
    const icon = $('sonic-icon');
    const status = $('sonic-status');
    const input = $('sonic-input');
    const vidOpts = $('sonic-video-options');
    const renderBtn = $('sonic-render-btn');
    const presetsVideo = $('sonic-presets-video');
    const presetsAudio = $('sonic-presets-audio');

    if (m === 'video') {
      if (btnAudio) btnAudio.classList.remove('active');
      if (btnVideo) btnVideo.classList.add('active');
      if (title) title.textContent = 'Sonic Video Studio';
      if (sub) sub.textContent = 'Smart frame-accurate silence trimming for video while preserving 100% video & audio quality (CRF 17).';
      if (icon) icon.textContent = '🎬';
      if (input) input.setAttribute('accept', 'video/*');
      if (vidOpts) vidOpts.style.display = 'block';
      if (presetsVideo) presetsVideo.style.display = 'grid';
      if (presetsAudio) presetsAudio.style.display = 'none';
      if (renderBtn) renderBtn.innerHTML = '🎬 Render Video Master';
      if (!S.staged.sonic || !S.staged.sonic.type.startsWith('video/')) {
        S.staged.sonic = null;
        if (status) status.textContent = 'Upload Video File (.mp4, .mov, .mkv)';
        if (renderBtn) renderBtn.disabled = true;
      }
      this.selectPreset('video_yt');
    } else {
      if (btnVideo) btnVideo.classList.remove('active');
      if (btnAudio) btnAudio.classList.add('active');
      if (title) title.textContent = 'Sonic Audio Studio';
      if (sub) sub.textContent = 'Remove silent pauses, reduce background noise, and enhance vocal clarity. Exports high-quality 320kbps MP3.';
      if (icon) icon.textContent = '🎙️';
      if (input) input.setAttribute('accept', 'audio/*');
      if (vidOpts) vidOpts.style.display = 'none';
      if (presetsVideo) presetsVideo.style.display = 'none';
      if (presetsAudio) presetsAudio.style.display = 'grid';
      if (renderBtn) renderBtn.innerHTML = '🎧 Render Audio Master';
      if (!S.staged.sonic || !S.staged.sonic.type.startsWith('audio/')) {
        S.staged.sonic = null;
        if (status) status.textContent = 'Upload Audio Track (.mp3, .wav, .m4a)';
        if (renderBtn) renderBtn.disabled = true;
      }
      this.selectPreset('audio_vo');
    }
  },
  selectPreset(key) {
    const p = this.presets[key];
    if (!p) return;
    this.activePreset = key;

    const threshEl = $('sonic-sil-thresh');
    const durEl = $('sonic-sil-dur');
    const padEl = $('sonic-sil-pad');
    const outroEl = $('sonic-outro-sec');

    if (threshEl) threshEl.value = p.thresh;
    if (durEl) durEl.value = p.dur;
    if (padEl) padEl.value = p.pad;
    if (outroEl) outroEl.value = p.outro;

    this.updateSilThreshold(p.thresh);
    this.updateSilDuration(p.dur);
    this.updateSilCrossfade(p.pad);
    this.updateOutroSec(p.outro);

    document.querySelectorAll('#view-sonic .preset-card').forEach(btn => {
      if (btn.dataset.preset === key) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    const badge = $('sonic-preset-badge');
    if (badge) badge.textContent = `Active: ${p.name}`;
  },
  onManualSliderChange() {
    this.activePreset = 'custom';
    document.querySelectorAll('#view-sonic .preset-card').forEach(btn => btn.classList.remove('active'));
    const badge = $('sonic-preset-badge');
    if (badge) badge.textContent = 'Active: Custom Fine-Tuned';
  },
  setSilenceAction(action) {
    this.silenceAction = action;
    const btnCut = $('sonic-action-cut');
    const btnSpeed = $('sonic-action-speedup');
    if (action === 'speedup') {
      if (btnCut) btnCut.classList.remove('active');
      if (btnSpeed) btnSpeed.classList.add('active');
    } else {
      if (btnSpeed) btnSpeed.classList.remove('active');
      if (btnCut) btnCut.classList.add('active');
    }
  },
  toggleFx(btn) {
    btn.classList.toggle('active');
    const silenceActive = document.querySelector('#view-sonic .fx-pill[data-fx="silence"].active');
    const silControls = $('sonic-silence-controls');
    if (silControls) silControls.style.display = silenceActive ? 'block' : 'none';
  },
  updateSilThreshold(val) {
    const el = $('sonic-sil-thresh-val');
    if (el) el.textContent = val + ' dB';
  },
  updateSilDuration(val) {
    const el = $('sonic-sil-dur-val');
    if (el) el.textContent = parseFloat(val).toFixed(1) + ' s';
  },
  updateSilCrossfade(val) {
    const el = $('sonic-sil-pad-val');
    if (el) el.textContent = val + ' ms';
  },
  updateOutroSec(val) {
    const el = $('sonic-outro-val');
    if (el) el.textContent = parseFloat(val).toFixed(1) + ' s';
  },
  getState() {
    const threshEl = $('sonic-sil-thresh');
    const durEl = $('sonic-sil-dur');
    const padEl = $('sonic-sil-pad');
    const outroSecEl = $('sonic-outro-sec');

    // Input bounds validation and clamping
    let thresh = parseInt((threshEl || {}).value || '-35', 10);
    thresh = isNaN(thresh) ? -35 : Math.max(-60, Math.min(-10, thresh));

    let dur = parseFloat((durEl || {}).value || '0.5');
    dur = isNaN(dur) ? 0.5 : Math.max(0.1, Math.min(3.0, dur));

    let pad = parseInt((padEl || {}).value || '150', 10);
    pad = isNaN(pad) ? 150 : Math.max(20, Math.min(500, pad));

    let outro = parseFloat((outroSecEl || {}).value || '3.0');
    outro = isNaN(outro) ? 3.0 : Math.max(0.0, Math.min(15.0, outro));

    return {
      mode: this.mode,
      silenceAction: this.silenceAction,
      file: S.staged.sonic,
      tools: [...document.querySelectorAll('#view-sonic .fx-pill.active')].map(p => p.dataset.fx),
      silThreshold: String(thresh),
      silDuration: dur.toFixed(2),
      paddingMs: String(pad),
      outroSec: outro,
    };
  },
};

// Wire up manual slider inputs to clear active preset state
document.addEventListener('DOMContentLoaded', () => {
  ['sonic-sil-thresh', 'sonic-sil-dur', 'sonic-sil-pad', 'sonic-outro-sec'].forEach(id => {
    const el = $(id);
    if (el) {
      el.addEventListener('input', () => SonicUI.onManualSliderChange());
    }
  });
});

function runSonic() {
  const st = SonicUI.getState();
  if (!st.file) {
    notify(`Please upload a ${st.mode === 'video' ? 'video' : 'audio'} file first.`, 'error');
    return;
  }

  showProg('sonic', true);
  const renderBtn = $('sonic-render-btn');
  if (renderBtn) renderBtn.disabled = true;
  setProgress('sonic', 5, `Initializing ${st.mode} rendering engine…`);

  const fd = new FormData();
  fd.append('file', st.file);
  fd.append('mode', st.mode);
  fd.append('silence_action', st.silenceAction);
  fd.append('voice_tools', st.tools.join(','));
  fd.append('threshold_db', st.silThreshold);
  fd.append('min_silence_ms', Math.round(parseFloat(st.silDuration) * 1000));
  fd.append('padding_ms', st.paddingMs);
  fd.append('outro_sec', st.outroSec);

  fetch(`${CFG.BASE}/api/sonic-edit`, { method: 'POST', body: fd, signal: AbortSignal.timeout(900_000) })
  .then(res => res.json())
  .then(data => {
    if (data.error) throw new Error(data.error);
    startPoll(data.task_id, 'sonic');
  })
  .catch(err => {
    notify(err.message, 'error');
    showProg('sonic', false);
    if (renderBtn) renderBtn.disabled = false;
  });
}

function fmtTime(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2,'0')}:${String(Math.floor(sec % 60)).padStart(2,'0')}`;
}

function showDurationBanner(before, after) {
  const banner = $('sonic-duration-banner');
  if (!banner) return;
  banner.style.display = 'flex';
  $('dur-before').textContent = before != null ? fmtTime(before) : '—';
  $('dur-after').textContent  = after  != null ? fmtTime(after)  : '—';
  const savedEl = $('dur-saved');
  if (before != null && after != null && (before - after) > 0) {
    savedEl.textContent = `−${fmtTime(before - after)} saved (${Math.round(((before - after) / before) * 100)}%)`;
    savedEl.className = 'dur-saved dur-saved--positive';
  } else {
    savedEl.textContent = '';
  }
}

function initAudioPlayer(url) {
  $('sonic-player-card').style.display = 'block';
  if (S.audio) { S.audio.pause(); S.audio = null; }

  const aud = new Audio(url);
  aud.volume = parseInt($('audio-vol').value, 10) / 100;
  S.audio = aud;

  aud.onloadedmetadata = () => {
    $('sonic-time').textContent = `${fmtTime(0)} / ${fmtTime(aud.duration)}`;
    const wf = $('waveform');
    wf.innerHTML = '';
    for (let i = 0; i < 80; i++) {
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.height = (20 + Math.random() * 80) + '%';
      wf.appendChild(bar);
    }
    wf.addEventListener('click', e => {
      if (!S.audio) return;
      const rect = wf.getBoundingClientRect();
      S.audio.currentTime = ((e.clientX - rect.left) / rect.width) * S.audio.duration;
    });
  };

  $('sonic-play-btn').onclick = () => {
    if (aud.paused) { aud.play(); $('sonic-play-btn').textContent = '⏸'; }
    else            { aud.pause(); $('sonic-play-btn').textContent = '▶'; }
  };

  aud.ontimeupdate = () => {
    const pct = (aud.currentTime / aud.duration) * 100 || 0;
    $('sonic-seek').style.width = pct + '%';
    const thumb = $('sonic-seek-thumb');
    if (thumb) thumb.style.left = pct + '%';
    $('sonic-time').textContent = `${fmtTime(aud.currentTime)} / ${fmtTime(aud.duration)}`;
    const bars = document.querySelectorAll('#waveform .bar');
    const idx = Math.floor(pct / 100 * bars.length);
    bars.forEach((b, i) => b.classList.toggle('active', i === idx));
  };

  aud.onended = () => { $('sonic-play-btn').textContent = '▶'; };

  const rail = $('sonic-seek-rail');
  if (rail) {
    let seekDragging = false;
    const seekTo = (e) => {
      if (!S.audio || !S.audio.duration) return;
      const rect = rail.getBoundingClientRect();
      S.audio.currentTime = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * S.audio.duration;
    };
    rail.addEventListener('mousedown', e => { seekDragging = true; seekTo(e); });
    document.addEventListener('mouseup', () => { seekDragging = false; });
    document.addEventListener('mousemove', e => { if (seekDragging) seekTo(e); });
    rail.addEventListener('click', seekTo);
  }
}

window.setVolume = (val) => { $('vol-val').textContent = val + '%'; if (S.audio) S.audio.volume = val / 100; };
/* ═══════════════════════════════════════════════════════════════════════════════
   9. FUTURISTIC MEDIA FETCHER & STREAM INTERCEPTOR (PRO CONTROLLER)
   - Zero-Click Auto Clipboard Link Resolving.
   - Comprehensive Smart Stream Format Parsing.
   - Precision In/Out Time Range Trimming with validation.
   - SSE Realtime Speed / ETA / Stage Tracking with 3s Polling Fallback.
═══════════════════════════════════════════════════════════════════════════════ */

/** Internal fetcher state */
const FetcherState = {
  downloading: false,
  resolveTimer: null
};

const MediaFetcherUI = {
  meta: null,
  activeTab: 'video', // 'video' | 'audio'
  selectedFormat: null, // format object
  isDownloading: false,
  currentTaskId: null,
  _lastClipboardUrl: '',

  init() {
    const input = document.getElementById('media-url');
    const pasteBtn = document.getElementById('btn-auto-paste');

    if (input && !input.dataset.bound) {
      input.dataset.bound = 'true';
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.analyzeUrl();
        }
      });
      input.addEventListener('paste', () => {
        setTimeout(() => this.analyzeUrl(), 50);
      });
    }

    if (pasteBtn && !pasteBtn.dataset.bound) {
      pasteBtn.dataset.bound = 'true';
      pasteBtn.addEventListener('click', async () => {
        await this.autoPasteAndFetch(true);
      });
    }

    // Auto-read clipboard when window is refocused and active tab is fetcher
    if (!window._fetcherFocusBound) {
      window._fetcherFocusBound = true;
      window.addEventListener('focus', () => {
        if (S.view === 'fetcher') {
          this.autoPasteAndFetch(false);
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && S.view === 'fetcher') {
          this.autoPasteAndFetch(false);
        }
      });
    }
  },

  isValidMediaUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;

    const mediaDomains = [
      'youtube.com', 'youtu.be', 'tiktok.com', 'instagram.com', 'twitter.com', 'x.com',
      'facebook.com', 'fb.watch', 'twitch.tv', 'vimeo.com', 'soundcloud.com', 'reddit.com',
      'dailymotion.com', 'bilibili.com', 'pin.it', 'pinterest.com', 'threads.net'
    ];

    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const isKnown = mediaDomains.some(d => host === d || host.endsWith('.' + d));
      if (isKnown) return true;
      return /\.(mp4|m3u8|webm|mp3|m4a|wav|ogg|mov)(\?.*)?$/i.test(parsed.pathname) || parsed.pathname.length > 3;
    } catch {
      return false;
    }
  },

  async autoPasteAndFetch(isManual = false) {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        if (isManual) notify('Clipboard API unavailable in this browser', 'error');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const cleanUrl = text.trim();

      const input = document.getElementById('media-url');
      if (!input) return;

      if (!this.isValidMediaUrl(cleanUrl)) {
        if (isManual) {
          input.value = cleanUrl;
          notify('Pasted text from clipboard');
        }
        return;
      }

      // Avoid re-fetching the same URL automatically unless manual button clicked
      if (!isManual) {
        if (this._lastClipboardUrl === cleanUrl) return;
        if (this.meta && (this.meta.webpage_url === cleanUrl || input.value.trim() === cleanUrl)) return;
        if (this.isDownloading) return;
      }

      this._lastClipboardUrl = cleanUrl;
      input.value = cleanUrl;
      notify('Link auto-detected from clipboard & analyzing... 🚀', 'info');
      await this.analyzeUrl();
    } catch (err) {
      if (isManual) {
        notify('Clipboard permission denied or focus required', 'error');
      } else {
        console.debug('[MediaFetcher] Auto-paste bypassed:', err);
      }
    }
  },

  async analyzeUrl() {
    const input = document.getElementById('media-url');
    const url = (input?.value || '').trim();

    if (!url) {
      notify('Please enter or paste a media stream URL', 'error');
      return;
    }

    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      notify('Invalid URL protocol. Must start with http:// or https://', 'error');
      return;
    }

    this.resetState();

    const loader = document.getElementById('fetcher-loader');
    const errorBox = document.getElementById('fetcher-error-box');
    const mediaCard = document.getElementById('media-card');

    if (loader) loader.style.display = 'block';
    if (errorBox) errorBox.style.display = 'none';
    if (mediaCard) mediaCard.style.display = 'none';

    try {
      let res = await fetch(`${CFG.BASE}/api/fetch/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url }),
        signal: AbortSignal.timeout(40_000)
      }).catch(() => null);

      if (!res || !res.ok) {
        res = await fetch(`${CFG.BASE}/api/media-meta`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: url }),
          signal: AbortSignal.timeout(40_000)
        });
      }

      const data = await res.json();
      if (loader) loader.style.display = 'none';

      if (!res.ok || data.error) {
        if (errorBox) {
          errorBox.style.display = 'block';
          const errMsg = document.getElementById('fetcher-error-msg');
          if (errMsg) errMsg.textContent = data.error || 'Failed to resolve stream metadata.';
        }
        notify(data.error || 'Failed to resolve media stream.', 'error');
        return;
      }

      this.meta = data;
      this.renderMediaHub(data);
      notify(`Stream resolved: ${data.title ? data.title.substring(0, 30) + '…' : 'Ready ✓'}`, 'info');

    } catch (err) {
      if (loader) loader.style.display = 'none';
      if (errorBox) {
        errorBox.style.display = 'block';
        const errMsg = document.getElementById('fetcher-error-msg');
        if (errMsg) errMsg.textContent = `Resolution error: ${err.message || 'Stream timeout'}`;
      }
      notify('Network error resolving stream manifest', 'error');
    }
  },

  renderMediaHub(meta) {
    const card = document.getElementById('media-card');
    if (!card) return;

    // Header info
    const thumbImg = document.getElementById('thumb-img');
    const titleEl = document.getElementById('media-title');
    const uploaderEl = document.getElementById('media-uploader');
    const platBadge = document.getElementById('media-platform-badge');
    const durVal = document.getElementById('dur-val');
    const maxResEl = document.getElementById('stream-max-res');
    const durSizeEl = document.getElementById('dur-size');

    if (thumbImg) thumbImg.src = meta.thumbnail || '';
    if (titleEl) titleEl.textContent = meta.title || 'Unknown Stream';
    if (uploaderEl) uploaderEl.textContent = meta.uploader || 'Creator';
    if (durVal) durVal.textContent = meta.duration || '00:00';
    if (maxResEl) maxResEl.textContent = meta.max_res || '1080p FHD';

    // Platform Badge Formatting
    const plat = (meta.platform || '').toLowerCase();
    if (platBadge) {
      if (plat.includes('youtube')) platBadge.innerHTML = '🔴 YouTube';
      else if (plat.includes('tiktok')) platBadge.innerHTML = '🎵 TikTok (Watermark-Free)';
      else if (plat.includes('instagram')) platBadge.innerHTML = '📸 Instagram Reel';
      else if (plat.includes('twitter') || plat.includes('x')) platBadge.innerHTML = '🐦 Twitter / X';
      else if (plat.includes('facebook')) platBadge.innerHTML = '📘 Facebook Video';
      else if (plat.includes('twitch')) platBadge.innerHTML = '🟣 Twitch Stream';
      else if (plat.includes('vimeo')) platBadge.innerHTML = '🎬 Vimeo Pro';
      else if (plat.includes('soundcloud')) platBadge.innerHTML = '☁️ SoundCloud';
      else platBadge.innerHTML = '🌐 Media Stream';
    }

    // Playlist Toggle
    const plControls = document.getElementById('playlist-controls');
    if (plControls) {
      plControls.classList.toggle('hidden', !meta.is_playlist);
    }

    // Render Quality Cards
    this.renderQualityCards(meta);

    // Reveal Hub
    card.style.display = 'block';
  },

  renderQualityCards(meta) {
    const vGrid = document.getElementById('video-quality-cards');
    const aGrid = document.getElementById('audio-quality-cards');
    if (!vGrid || !aGrid) return;

    vGrid.innerHTML = '';
    aGrid.innerHTML = '';

    const vFormats = meta.video_formats || [];
    const aFormats = meta.audio_formats || [];

    const videoList = vFormats.length ? vFormats : [
      { quality: '1080', height: 1080, label: '1080p Full HD', tag: '1080p', fps: '60fps', codec: 'H.264', ext: 'MP4', format_type: 'video', size_str: 'High Quality' },
      { quality: '720', height: 720, label: '720p HD', tag: '720p', fps: '30fps', codec: 'H.264', ext: 'MP4', format_type: 'video', size_str: 'Standard' }
    ];

    const audioList = aFormats.length ? aFormats : [
      { quality: '320', format_id: 'mp3_320', label: 'MP3 Studio Master', tag: '320 kbps', codec: 'LAME MP3', ext: 'MP3', format_type: 'audio', size_str: '320k' },
      { quality: '256', format_id: 'm4a_256', label: 'M4A / AAC Stream', tag: '256 kbps', codec: 'Native AAC', ext: 'M4A', format_type: 'audio', size_str: '256k' },
      { quality: 'wav', format_id: 'wav_lossless', label: 'Lossless Master WAV', tag: '1411 kbps', codec: 'PCM 16-bit', ext: 'WAV', format_type: 'audio', size_str: 'Lossless' },
      { quality: 'flac', format_id: 'flac_lossless', label: 'Hi-Res FLAC Master', tag: 'Hi-Res', codec: 'FLAC', ext: 'FLAC', format_type: 'audio', size_str: 'Hi-Res' }
    ];

    // Render Video Cards
    videoList.forEach((vf, idx) => {
      const isDefault = (idx === 0);
      if (isDefault && (!this.selectedFormat || this.activeTab === 'video')) {
        this.selectedFormat = vf;
        const durSizeEl = document.getElementById('dur-size');
        if (durSizeEl && vf.size_str) durSizeEl.textContent = vf.size_str;
      }

      const card = document.createElement('div');
      card.className = `quality-card ${isDefault && this.activeTab === 'video' ? 'selected' : ''}`;
      card.id = `qcard-video-${idx}`;
      card.onclick = () => this.selectQualityCard('video', idx, vf);

      card.innerHTML = `
        <div class="q-card-top">
          <span class="q-res-badge">${vf.label || vf.tag || 'Video'}</span>
          <div class="q-radio-dot"></div>
        </div>
        <div class="q-card-body">
          <span class="q-fps-badge">${vf.fps || '60fps'}</span>
          <span class="q-codec-tag">${vf.codec || 'H.264'}</span>
        </div>
        <div class="q-card-bottom">
          <span class="q-size-badge">${vf.size_str || 'Estimated'}</span>
          <span class="q-format-pill">${vf.ext || 'MP4'}</span>
        </div>
      `;
      vGrid.appendChild(card);
    });

    // Render Audio Cards
    audioList.forEach((af, idx) => {
      const card = document.createElement('div');
      card.className = 'quality-card';
      card.id = `qcard-audio-${idx}`;
      card.onclick = () => this.selectQualityCard('audio', idx, af);

      card.innerHTML = `
        <div class="q-card-top">
          <span class="q-res-badge">${af.label || af.tag}</span>
          <div class="q-radio-dot"></div>
        </div>
        <div class="q-card-body">
          <span class="q-fps-badge">${af.tag || 'Audio'}</span>
          <span class="q-codec-tag">${af.codec || 'Audio'}</span>
        </div>
        <div class="q-card-bottom">
          <span class="q-size-badge">${af.size_str || 'Audio Stream'}</span>
          <span class="q-format-pill">${af.ext || 'MP3'}</span>
        </div>
      `;
      aGrid.appendChild(card);
    });
  },

  setQualityTab(tab) {
    this.activeTab = tab;
    const btnVideo = document.getElementById('mode-btn-video');
    const btnAudio = document.getElementById('mode-btn-audio');
    const vGrid = document.getElementById('video-quality-cards');
    const aGrid = document.getElementById('audio-quality-cards');
    const title = document.getElementById('quality-grid-title');

    if (btnVideo) btnVideo.classList.toggle('active', tab === 'video');
    if (btnAudio) btnAudio.classList.toggle('active', tab === 'audio');
    if (vGrid) vGrid.classList.toggle('hidden', tab !== 'video');
    if (aGrid) aGrid.classList.toggle('hidden', tab !== 'audio');
    if (title) title.textContent = tab === 'video' ? 'SELECT VERIFIED VIDEO STREAM' : 'SELECT AUDIO EXTRACTION FORMAT';

    const firstCard = tab === 'video' ? document.getElementById('qcard-video-0') : document.getElementById('qcard-audio-0');
    if (firstCard) firstCard.click();
  },

  selectQualityCard(tab, idx, formatObj) {
    this.selectedFormat = formatObj;
    document.querySelectorAll('.quality-card').forEach(el => el.classList.remove('selected'));
    const activeEl = document.getElementById(`qcard-${tab}-${idx}`);
    if (activeEl) activeEl.classList.add('selected');

    const durSizeEl = document.getElementById('dur-size');
    if (durSizeEl && formatObj.size_str) {
      durSizeEl.textContent = formatObj.size_str;
    }
  },

  async downloadCoverArt() {
    if (!this.meta || !this.meta.thumbnail) {
      notify('No cover art available', 'error');
      return;
    }
    const btn = document.getElementById('btn-cover-dl');
    const prevHtml = btn ? btn.innerHTML : '';
    if (btn) btn.innerHTML = '⏳ Fetching Cover…';

    try {
      const res = await fetch(this.meta.thumbnail);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle = (this.meta.title || 'Aether_Cover').replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 50);
      a.download = `${safeTitle}_cover.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Cover Art downloaded successfully ✓');
    } catch (err) {
      window.open(this.meta.thumbnail, '_blank');
    } finally {
      if (btn) btn.innerHTML = prevHtml;
    }
  },

  clearTrim() {
    const s = document.getElementById('crop-start');
    const e = document.getElementById('crop-end');
    if (s) s.value = '';
    if (e) e.value = '';
    notify('Segment trim cleared');
  },

  async startStreamDownload() {
    if (this.isDownloading) {
      notify('A stream download is already running', 'error');
      return;
    }

    const input = document.getElementById('media-url');
    const url = (input?.value || '').trim();
    if (!url) {
      notify('No URL specified', 'error');
      return;
    }

    const selectedFmt = this.selectedFormat || (this.meta?.video_formats ? this.meta.video_formats[0] : { quality: 'best', format_type: 'video' });
    const isAudio = (this.activeTab === 'audio' || selectedFmt.format_type === 'audio');

    const cropStart = (document.getElementById('crop-start')?.value || '').trim();
    const cropEnd = (document.getElementById('crop-end')?.value || '').trim();
    const embedThumb = document.getElementById('embed-thumb')?.checked ?? true;
    const dlPlaylist = document.getElementById('dl-playlist')?.checked ?? false;

    this.isDownloading = true;

    // Show Progress State
    const progBox = document.getElementById('fetcher-prog');
    const resultCard = document.getElementById('fetcher-result-card');
    const errorBox = document.getElementById('fetcher-error-box');
    const fillEl = document.getElementById('fetcher-fill');
    const pctEl = document.getElementById('fetcher-pct');
    const stageEl = document.getElementById('fetcher-stage');
    const statusTextEl = document.getElementById('fetcher-status-text');
    const speedEtaEl = document.getElementById('fetcher-speed-eta');

    if (errorBox) errorBox.style.display = 'none';
    if (progBox) progBox.style.display = 'block';
    if (resultCard) resultCard.style.display = 'none';
    if (fillEl) fillEl.style.width = '5%';
    if (pctEl) pctEl.textContent = '5%';
    if (stageEl) stageEl.textContent = `Connecting to stream (${selectedFmt.label || selectedFmt.quality || 'Auto'})...`;
    if (statusTextEl) statusTextEl.textContent = 'Initializing engine & stream buffers...';
    if (speedEtaEl) speedEtaEl.textContent = '';

    const payload = {
      url: url,
      format_type: isAudio ? 'audio' : 'both',
      quality: selectedFmt.quality || 'best',
      start_time: cropStart || null,
      end_time: cropEnd || null,
      embed_thumbnail: embedThumb,
      download_playlist: dlPlaylist
    };

    try {
      let res = await fetch(`${CFG.BASE}/api/fetch/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => null);

      if (!res || !res.ok) {
        res = await fetch(`${CFG.BASE}/api/media-fetch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      this.currentTaskId = data.task_id;
      this.streamProgress(data.task_id);

    } catch (err) {
      this.isDownloading = false;
      if (progBox) progBox.style.display = 'none';
      if (errorBox) {
        errorBox.style.display = 'block';
        const msgEl = document.getElementById('fetcher-error-msg');
        if (msgEl) msgEl.textContent = `Download initiation error: ${err.message}`;
      }
      notify(`Download execution failed: ${err.message}`, 'error');
    }
  },

  streamProgress(taskId) {
    const progBox = document.getElementById('fetcher-prog');
    const resultCard = document.getElementById('fetcher-result-card');
    const fillEl = document.getElementById('fetcher-fill');
    const pctEl = document.getElementById('fetcher-pct');
    const stageEl = document.getElementById('fetcher-stage');
    const statusTextEl = document.getElementById('fetcher-status-text');
    const speedEtaEl = document.getElementById('fetcher-speed-eta');
    const dlBtn = document.getElementById('fetcher-download-btn');
    const metaEl = document.getElementById('fetcher-result-meta');

    let isFinished = false;
    let sseSource = null;
    let pollInterval = null;

    const onComplete = (data) => {
      if (isFinished) return;
      isFinished = true;
      this.isDownloading = false;
      if (sseSource) { sseSource.close(); sseSource = null; }
      if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }

      if (progBox) progBox.style.display = 'none';
      if (resultCard) resultCard.style.display = 'block';

      const dlUrl = data.download_url || `/download/${taskId}/${data.filename || 'media.mp4'}`;
      if (dlBtn) {
        dlBtn.href = dlUrl.startsWith('http') ? dlUrl : `${CFG.BASE}${dlUrl}`;
        dlBtn.download = data.filename || 'downloaded_media.mp4';
      }
      if (metaEl) {
        const sz = data.file_size ? `${(data.file_size / (1024 * 1024)).toFixed(1)} MB` : '';
        metaEl.textContent = `${data.filename || 'media.mp4'} ${sz ? '· ' + sz : ''}`;
      }

      notify('🎉 Stream download & merge complete!');
    };

    const onError = (errMsg) => {
      if (isFinished) return;
      isFinished = true;
      this.isDownloading = false;
      if (sseSource) { sseSource.close(); sseSource = null; }
      if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }

      if (progBox) progBox.style.display = 'none';
      const errorBox = document.getElementById('fetcher-error-box');
      if (errorBox) {
        errorBox.style.display = 'block';
        const msgEl = document.getElementById('fetcher-error-msg');
        if (msgEl) msgEl.textContent = `Download failed: ${errMsg}`;
      }
      notify(`Download error: ${errMsg}`, 'error');
    };

    const startHttpPolling = () => {
      if (pollInterval) return;
      pollInterval = setInterval(async () => {
        try {
          const res = await fetch(`${CFG.BASE}/api/status/${taskId}`, { signal: AbortSignal.timeout(4500) });
          if (!res.ok) return;
          const data = await res.json();
          const pct = data.progress || 0;
          if (fillEl) fillEl.style.width = `${pct}%`;
          if (pctEl) pctEl.textContent = `${pct}%`;
          if (data.stage && stageEl) stageEl.textContent = data.stage;
          if (data.status_text && statusTextEl) statusTextEl.textContent = data.status_text;
          if (data.speed_eta && speedEtaEl) speedEtaEl.textContent = data.speed_eta;

          if (data.status === 'done') onComplete(data);
          else if (data.status === 'error') onError(data.error);
        } catch (err) {
          console.debug('Polling check:', err);
        }
      }, 800);
    };

    if (window.EventSource) {
      try {
        sseSource = new EventSource(`${CFG.BASE}/api/status/stream/${taskId}`);
        sseSource.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            const pct = data.progress || 0;
            if (fillEl) fillEl.style.width = `${pct}%`;
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (data.stage && stageEl) stageEl.textContent = data.stage;
            if (data.status_text && statusTextEl) statusTextEl.textContent = data.status_text;
            if (data.speed_eta && speedEtaEl) speedEtaEl.textContent = data.speed_eta;

            if (data.status === 'done') onComplete(data);
            else if (data.status === 'error') onError(data.error);
          } catch (err) {
            console.error('SSE JSON error:', err);
          }
        };

        sseSource.onerror = () => {
          if (sseSource) { sseSource.close(); sseSource = null; }
          startHttpPolling();
        };
      } catch (e) {
        startHttpPolling();
      }
    } else {
      startHttpPolling();
    }
  },

  resetFetcher() {
    this.resetState();
    const input = document.getElementById('media-url');
    if (input) input.value = '';
    const cropStart = document.getElementById('crop-start');
    const cropEnd = document.getElementById('crop-end');
    if (cropStart) cropStart.value = '';
    if (cropEnd) cropEnd.value = '';
    this._lastClipboardUrl = '';
  },

  resetState() {
    this.meta = null;
    this.selectedFormat = null;
    this.isDownloading = false;
    this.currentTaskId = null;

    const loader = document.getElementById('fetcher-loader');
    const card = document.getElementById('media-card');
    const prog = document.getElementById('fetcher-prog');
    const result = document.getElementById('fetcher-result-card');
    const errBox = document.getElementById('fetcher-error-box');

    if (loader) loader.style.display = 'none';
    if (card) card.style.display = 'none';
    if (prog) prog.style.display = 'none';
    if (result) result.style.display = 'none';
    if (errBox) errBox.style.display = 'none';
  }
};

// Global Fetcher Initializer
function initFetcherView() {
  MediaFetcherUI.init();
  MediaFetcherUI.autoPasteAndFetch(false);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => MediaFetcherUI.init());
} else {
  MediaFetcherUI.init();
}

/* ── Omni Campaign ── */

async function runOmniCampaign() {
    const text = $('omni-input-text').value.trim();
    if(!text) return;

    const apiKey = $('omni-api-key').value.trim();

    showProg('omni-campaign', true);
    $('run-omni').disabled = true;
    setProgress('omni-campaign', 10, apiKey ? 'Connecting to Gemini 1.5 Flash…' : 'Connecting to LLM API (Mocked)…');
    $('omni-results-card').style.display = 'none';

    try {
        const res = await fetch(`${CFG.BASE}/api/omni-campaign`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transcript: text, api_key: apiKey }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        startPoll(data.task_id, 'omni-campaign');
    } catch(err) {
        notify(err.message, 'error');
        showProg('omni-campaign', false);
        $('run-omni').disabled = false;
    }
}/* ═══════════════════════════════════════════════════════════════════════════════
   10. PROGRESS & DRAG/DROP
═══════════════════════════════════════════════════════════════════════════════ */
function showProg(type, show) { const el = $(`${type}-prog`); if (el) el.style.display = show ? 'block' : 'none'; }
function setProgress(type, pct, label = '') {
  const fill = $(`${type}-fill`), stage = $(`${type}-stage`), txt = $(`${type}-pct`);
  if (fill) fill.style.width = pct + '%';
  if (stage && label) stage.textContent = label;
  if (txt) txt.textContent = pct + '%';
  const stEl = $(`${type}-status-text`);
  if (stEl) stEl.textContent = '';
  showProg(type, true);
}

function bindDrop(id, type) {
  const zone = $(id);
  if (!zone) return;

  const prevent = e => { e.preventDefault(); e.stopPropagation(); };
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eName => zone.addEventListener(eName, prevent, false));

  zone.addEventListener('dragover', () => zone.classList.add('drag-over'));
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    zone.classList.remove('drag-over');
    if (type === 'batch') window.onFile(e.dataTransfer.files, 'batch');
    else window.onFile(e.dataTransfer.files[0], type);
  });
  zone.addEventListener('click', () => { const input = document.getElementById(`${type}-input`); if(input) input.click(); });
}



/* ═══════════════════════════════════════════════════════════════════════════════
   11. DOM READY INIT
═══════════════════════════════════════════════════════════════════════════════ */



document.addEventListener('DOMContentLoaded', () => {
  // Drop zones
  try {
    ['batch', 'sonic', 'upscale', 'clean-plate', 'transcribe'].forEach(t => bindDrop(`${t}-drop`, t));
  } catch (e) {
    console.error('Drop zones setup failed:', e);
  }

  // Sonic button
  try {
    const sonicBtn = $('sonic-render-btn');
    if (sonicBtn) sonicBtn.addEventListener('click', runSonic);
  } catch (e) {
    console.error('Sonic button listener failed:', e);
  }

  // ── Fetcher: zero-click auto-resolve ──────────────────────────────────────
  try {
    const fetcherInput = $('media-url');
    if (fetcherInput) {
      // Debounced input (for manual typing)
      fetcherInput.addEventListener('input', () => {
        clearTimeout(FetcherState.resolveTimer);
        FetcherState.resolveTimer = setTimeout(autoResolveMeta, 800);
      });
      // Instant trigger on paste event
      fetcherInput.addEventListener('paste', () => {
        clearTimeout(FetcherState.resolveTimer);
        setTimeout(autoResolveMeta, 80);
      });
    }

    // Paste button
    const pasteBtn = $('btn-auto-paste');
    if (pasteBtn) {
      pasteBtn.addEventListener('click', () => {
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          navigator.clipboard.readText().then(text => {
            const url = (text || '').trim();
            const input = $('media-url');
            if (!url) { notify('Clipboard is empty', 'error'); return; }
            if (input) input.value = url;
            if (url.startsWith('http')) {
              notify('URL pasted 🚀');
              autoResolveMeta();
            } else {
              notify('No valid URL found in clipboard', 'error');
            }
          }).catch(() => notify('Clipboard access blocked — paste manually', 'error'));
        } else {
          notify('Clipboard API not supported in this browser', 'error');
        }
      });
    }

    // Bind Retry button
    const retryBtn = $('fetcher-btn-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => autoResolveMeta());
    }

    // Bind Cover DL button
    const coverDlBtn = $('btn-cover-dl');
    if (coverDlBtn) {
      coverDlBtn.addEventListener('click', downloadThumbnail);
    }

    // Clear Trim button
    const clearTrimBtn = $('btn-clear-trim');
    if (clearTrimBtn) {
      clearTrimBtn.addEventListener('click', window.clearTrim);
    }

    // Audio-Only toggle: show/hide video section
    const audioToggle = $('fetcher-audio-toggle');
    if (audioToggle) {
      audioToggle.addEventListener('change', (e) => {
        const videoSection = $('fetcher-video-actions');
        const audioSection = $('fetcher-audio-actions');
        if (e.target.checked) {
          if (videoSection) videoSection.style.display = 'none';
          if (audioSection) audioSection.style.display = '';
          notify('Audio-only extraction mode activated 🎧');
        } else {
          if (videoSection) videoSection.style.display = '';
          if (audioSection) audioSection.style.display = '';
          notify('Video stream mode activated 📹');
        }
      });
    }

  } catch (e) {
    console.error('Fetcher event bindings setup failed:', e);
  }

  // Load API Key
  try {
    const storedKey = localStorage.getItem('gemini_api_key');
    if (storedKey && $('omni-api-key')) $('omni-api-key').value = storedKey;
  } catch (e) {
    console.error('API key loading failed:', e);
  }
});

window.saveApiKey = (val) => {
  localStorage.setItem('gemini_api_key', val.trim());
};

window.copyTextToClipboard = (text, platformName) => {
  navigator.clipboard.writeText(text).then(() => {
    notify(`${platformName} copywriting copied to clipboard ✓`);
  }).catch(err => {
    notify('Failed to copy text', 'error');
  });
};

/* ═══════════════════════════════════════════════════════════════════════════════
   UNIVERSAL MEDIA CONVERTER & PROCESSOR (PRO STUDIO CONTROLLER)
═══════════════════════════════════════════════════════════════════════════════ */

const MediaConverterUI = {
  stagedFiles: [],
  queue: [],
  aspectLocked: true,
  primaryImageAspect: null,
  activeCategory: 'video',

  init() {
    const dropzone = document.getElementById('converter-dropzone');
    const fileInput = document.getElementById('converter-file-input');
    const browseBtn = document.getElementById('converter-browse-btn');
    const clearBtn = document.getElementById('converter-clear-staged-btn');

    if (!dropzone || dropzone.dataset.bound === 'true') return;
    dropzone.dataset.bound = 'true';

    // Click triggers
    dropzone.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('.drop-action-row')) return;
      if (fileInput) fileInput.click();
    });

    if (browseBtn) {
      browseBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (fileInput) fileInput.click();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.resetStudio();
      });
    }

    // Drag & Drop
    ['dragenter', 'dragover'].forEach(evt => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('active', 'drag-over');
      });
    });

    ['dragleave', 'drop'].forEach(evt => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('active', 'drag-over');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer ? e.dataTransfer.files : null;
      if (files && files.length > 0) {
        this.handleFiles(Array.from(files));
      }
    });

    if (fileInput) {
      fileInput.addEventListener('change', () => {
        if (fileInput.files && fileInput.files.length > 0) {
          this.handleFiles(Array.from(fileInput.files));
        }
      });
    }
  },

  handleFiles(fileList) {
    if (!fileList || fileList.length === 0) return;

    // 0-Byte Validation: Reject empty or corrupt files immediately
    const validFiles = [];
    for (const f of fileList) {
      if (!f || f.size === 0) {
        notify(`Rejected empty/corrupted file (0 KB): ${f ? f.name : 'Unknown'}`, 'error');
      } else {
        validFiles.push(f);
      }
    }

    if (validFiles.length === 0) return;

    this.stagedFiles = validFiles;
    const primary = validFiles[0];
    const ext = primary.name.split('.').pop().toLowerCase();

    // Determine MIME category
    let cat = 'video';
    let icon = '🎬';
    let badgeText = 'VIDEO STUDIO';

    if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff', 'tif', 'ico', 'svg'].includes(ext)) {
      cat = 'image';
      icon = '🖼️';
      badgeText = 'IMAGE STUDIO';
    } else if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma', 'opus', 'aiff'].includes(ext)) {
      cat = 'audio';
      icon = '🎧';
      badgeText = 'AUDIO STUDIO';
    }

    this.activeCategory = cat;

    // Update Staged Summary Bar
    const nameEl = document.getElementById('staged-primary-name');
    const sizeEl = document.getElementById('staged-primary-size');
    const iconEl = document.getElementById('staged-type-icon');
    const badgeEl = document.getElementById('staged-type-badge');
    const batchBadgeEl = document.getElementById('staged-batch-badge');
    const clearBtn = document.getElementById('converter-clear-staged-btn');

    if (nameEl) nameEl.textContent = primary.name;
    if (sizeEl) sizeEl.textContent = formatBytes(primary.size);
    if (iconEl) iconEl.textContent = icon;
    if (badgeEl) {
      badgeEl.textContent = badgeText;
      badgeEl.className = `media-type-badge ${cat}`;
    }

    if (batchBadgeEl) {
      if (validFiles.length > 1) {
        batchBadgeEl.textContent = `+${validFiles.length - 1} more file${validFiles.length > 2 ? 's' : ''}`;
        batchBadgeEl.classList.remove('hidden');
      } else {
        batchBadgeEl.classList.add('hidden');
      }
    }

    if (clearBtn) clearBtn.style.display = 'inline-block';

    // Show/Hide applicable Pro Panels
    const configStage = document.getElementById('converter-config-stage');
    const videoPanel = document.getElementById('panel-video-config');
    const audioPanel = document.getElementById('panel-audio-config');
    const imagePanel = document.getElementById('panel-image-config');

    if (configStage) configStage.classList.remove('hidden');
    if (videoPanel) videoPanel.classList.toggle('hidden', cat !== 'video');
    if (audioPanel) audioPanel.classList.toggle('hidden', cat !== 'audio');
    if (imagePanel) imagePanel.classList.toggle('hidden', cat !== 'image');

    // If image, read natural dimensions for aspect ratio auto-lock
    if (cat === 'image') {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          this.primaryImageAspect = img.naturalWidth / img.naturalHeight;
          const wInput = document.getElementById('resize-width');
          const hInput = document.getElementById('resize-height');
          if (wInput) wInput.placeholder = `${img.naturalWidth}`;
          if (hInput) hInput.placeholder = `${img.naturalHeight}`;
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(primary);
    }

    // Refresh dynamic sub-options
    if (cat === 'video') this.onVideoCodecChange();
    if (cat === 'audio') this.onAudioFormatChange();
    if (cat === 'image') this.onImageFormatChange();
  },

  onVideoFormatChange() {
    // Format change handler
  },

  onVideoCodecChange() {
    const codecSelect = document.getElementById('video-codec');
    const crfSlider = document.getElementById('video-crf');
    const crfBadge = document.getElementById('video-crf-val');
    if (!codecSelect || !crfSlider || !crfBadge) return;

    const codec = codecSelect.value;
    if (codec === 'prores') {
      crfSlider.disabled = true;
      crfBadge.textContent = 'ProRes 422 HQ (Profile-Managed)';
      crfBadge.style.opacity = '0.6';
    } else {
      crfSlider.disabled = false;
      crfBadge.style.opacity = '1.0';
      this.updateCrfVal(crfSlider.value);
    }
  },

  updateCrfVal(val) {
    const badge = document.getElementById('video-crf-val');
    if (!badge) return;
    const n = parseInt(val, 10);
    let desc = 'Balanced Web';
    if (n <= 19) desc = 'Visually Lossless';
    else if (n <= 22) desc = 'High Quality';
    else if (n >= 26) desc = 'Compact Stream';
    badge.textContent = `CRF ${n} (${desc})`;
  },

  onAudioFormatChange() {
    const fmtSelect = document.getElementById('audio-target-format');
    const bitrateSelect = document.getElementById('audio-bitrate');
    const bitrateStatus = document.getElementById('audio-bitrate-status');
    if (!fmtSelect || !bitrateSelect || !bitrateStatus) return;

    const fmt = fmtSelect.value.toLowerCase();
    if (fmt === 'wav' || fmt === 'flac') {
      bitrateSelect.disabled = true;
      bitrateStatus.textContent = fmt === 'wav' ? 'Lossless PCM (N/A)' : 'FLAC Lossless (N/A)';
      bitrateStatus.style.opacity = '0.6';
    } else {
      bitrateSelect.disabled = false;
      bitrateStatus.textContent = `${bitrateSelect.value} kbps`;
      bitrateStatus.style.opacity = '1.0';
    }
  },

  onImageFormatChange() {
    const fmtSelect = document.getElementById('image-target-format');
    const qualitySlider = document.getElementById('image-quality');
    const qualityBadge = document.getElementById('image-quality-val');
    if (!fmtSelect || !qualitySlider || !qualityBadge) return;

    const fmt = fmtSelect.value.toLowerCase();
    if (fmt === 'png' || fmt === 'tiff') {
      qualitySlider.disabled = true;
      qualityBadge.textContent = 'Lossless (100%)';
      qualityBadge.style.opacity = '0.6';
    } else {
      qualitySlider.disabled = false;
      qualityBadge.style.opacity = '1.0';
      this.updateImageQualityVal(qualitySlider.value);
    }
  },

  updateImageQualityVal(val) {
    const badge = document.getElementById('image-quality-val');
    if (!badge) return;
    badge.textContent = `${val}% Quality`;
  },

  toggleAspectLock() {
    this.aspectLocked = !this.aspectLocked;
    const btn = document.getElementById('aspect-lock-btn');
    const icon = document.getElementById('aspect-lock-icon');
    if (btn) btn.classList.toggle('active', this.aspectLocked);
    if (icon) icon.textContent = this.aspectLocked ? '🔒' : '🔓';
  },

  onDimensionInput(axis) {
    if (!this.aspectLocked || !this.primaryImageAspect) return;
    const wInput = document.getElementById('resize-width');
    const hInput = document.getElementById('resize-height');
    if (!wInput || !hInput) return;

    if (axis === 'w') {
      const wVal = parseInt(wInput.value, 10);
      if (wVal > 0) {
        hInput.value = Math.round(wVal / this.primaryImageAspect);
      }
    } else if (axis === 'h') {
      const hVal = parseInt(hInput.value, 10);
      if (hVal > 0) {
        wInput.value = Math.round(hVal * this.primaryImageAspect);
      }
    }
  },

  resetDimensions() {
    const wInput = document.getElementById('resize-width');
    const hInput = document.getElementById('resize-height');
    if (wInput) wInput.value = '';
    if (hInput) hInput.value = '';
  },

  resetStudio() {
    this.stagedFiles = [];
    const configStage = document.getElementById('converter-config-stage');
    const queueContainer = document.getElementById('converter-queue-container');
    const fileInput = document.getElementById('converter-file-input');
    const clearBtn = document.getElementById('converter-clear-staged-btn');

    if (configStage) configStage.classList.add('hidden');
    if (queueContainer) queueContainer.classList.add('hidden');
    if (fileInput) fileInput.value = '';
    if (clearBtn) clearBtn.style.display = 'none';
    this.resetDimensions();
  },

  async startProcessing() {
    if (!this.stagedFiles || this.stagedFiles.length === 0) {
      notify('Please select media files first', 'error');
      return;
    }

    const filesToProcess = [...this.stagedFiles];
    const cat = this.activeCategory;

    // Collect configurations
    let targetFormat = 'mp4';
    let videoCodec = 'h264';
    let crf = 23;
    let gpuAccel = true;
    let audioBitrate = '320';
    let sampleRate = '44100';
    let imageQuality = 95;
    let resizeW = '';
    let resizeH = '';

    if (cat === 'video') {
      targetFormat = (document.getElementById('video-target-format')?.value || 'mp4').toLowerCase();
      videoCodec = document.getElementById('video-codec')?.value || 'h264';
      crf = document.getElementById('video-crf')?.value || 23;
      gpuAccel = document.getElementById('video-gpu-accel')?.checked ?? true;
    } else if (cat === 'audio') {
      targetFormat = (document.getElementById('audio-target-format')?.value || 'wav').toLowerCase();
      audioBitrate = document.getElementById('audio-bitrate')?.value || '320';
      sampleRate = document.getElementById('audio-sample-rate')?.value || '44100';
    } else if (cat === 'image') {
      targetFormat = (document.getElementById('image-target-format')?.value || 'png').toLowerCase();
      imageQuality = document.getElementById('image-quality')?.value || 95;
      resizeW = document.getElementById('resize-width')?.value || '';
      resizeH = document.getElementById('resize-height')?.value || '';
    }

    // Hide stage, render queue container
    const configStage = document.getElementById('converter-config-stage');
    const queueContainer = document.getElementById('converter-queue-container');
    const queueList = document.getElementById('converter-queue-list');
    const queueCountEl = document.getElementById('queue-count');

    if (configStage) configStage.classList.add('hidden');
    if (queueContainer) queueContainer.classList.remove('hidden');
    if (queueCountEl) queueCountEl.textContent = `${filesToProcess.length}`;
    if (queueList) queueList.innerHTML = '';

    this.queue = [];

    // Build Queue Items in UI
    filesToProcess.forEach((file, idx) => {
      const itemId = `queue-item-${idx}`;
      const itemObj = {
        id: itemId,
        file: file,
        targetFormat: targetFormat,
        status: 'pending',
        taskId: null,
        downloadUrl: null,
        downloadFilename: null
      };
      this.queue.push(itemObj);

      const div = document.createElement('div');
      div.className = 'queue-item';
      div.id = itemId;
      div.innerHTML = `
        <div class="queue-item-header">
          <div class="queue-item-info">
            <span class="staged-icon" style="font-size: 18px;">${cat === 'video' ? '🎬' : (cat === 'audio' ? '🎧' : '🖼️')}</span>
            <div>
              <div class="queue-item-name" title="${file.name}">${file.name}</div>
              <div class="queue-item-meta">${formatBytes(file.size)} → ${targetFormat.toUpperCase()}</div>
            </div>
          </div>
          <span class="queue-status-tag pending" id="${itemId}-status-tag">PENDING</span>
        </div>
        <div class="queue-prog-wrap">
          <div class="queue-prog-head">
            <span class="queue-prog-stage" id="${itemId}-stage">Waiting in queue...</span>
            <span class="queue-prog-pct" id="${itemId}-pct">0%</span>
          </div>
          <div class="rail"><div class="fill" id="${itemId}-fill" style="width: 0%;"></div></div>
        </div>
        <div class="queue-item-actions" id="${itemId}-actions" style="display: none;">
          <a class="btn-neon btn-sm" id="${itemId}-dl-btn" href="#" download>💾 Download ${targetFormat.toUpperCase()}</a>
        </div>
      `;
      if (queueList) queueList.appendChild(div);
    });

    // Process Queue sequentially or in small parallel batches
    for (const item of this.queue) {
      await this.processQueueItem(item, {
        targetFormat,
        videoCodec,
        crf,
        gpuAccel,
        audioBitrate,
        sampleRate,
        imageQuality,
        resizeW,
        resizeH
      });
    }

    // Check if any completed to show "Download All"
    const completedCount = this.queue.filter(q => q.status === 'done').length;
    const dlAllBtn = document.getElementById('btn-dl-all-queue');
    if (dlAllBtn && completedCount > 1) {
      dlAllBtn.style.display = 'inline-block';
    }
  },

  async processQueueItem(item, opts) {
    const itemEl = document.getElementById(item.id);
    const tagEl = document.getElementById(`${item.id}-status-tag`);
    const stageEl = document.getElementById(`${item.id}-stage`);
    const pctEl = document.getElementById(`${item.id}-pct`);
    const fillEl = document.getElementById(`${item.id}-fill`);
    const actionsEl = document.getElementById(`${item.id}-actions`);
    const dlBtn = document.getElementById(`${item.id}-dl-btn`);

    if (itemEl) itemEl.className = 'queue-item processing';
    if (tagEl) {
      tagEl.textContent = 'PROCESSING';
      tagEl.className = 'queue-status-tag processing';
    }
    if (stageEl) stageEl.textContent = 'Uploading media to engine...';

    const formData = new FormData();
    formData.append('file', item.file);
    formData.append('target_format', opts.targetFormat);
    formData.append('video_codec', opts.videoCodec);
    formData.append('crf', opts.crf);
    formData.append('gpu_accel', opts.gpuAccel ? 'true' : 'false');
    formData.append('audio_bitrate', opts.audioBitrate);
    formData.append('sample_rate', opts.sampleRate);
    formData.append('image_quality', opts.imageQuality);
    if (opts.resizeW) formData.append('resize_w', opts.resizeW);
    if (opts.resizeH) formData.append('resize_h', opts.resizeH);

    try {
      const res = await fetch(`${CFG.BASE}/api/convert/process`, {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Upload failed with status ${res.status}`);
      }

      const data = await res.json();
      if (!data.task_id) throw new Error(data.error || 'Server did not return a valid task_id.');

      item.taskId = data.task_id;

      // Track Progress via Server-Sent Events (SSE) with Polling Fallback
      await this.streamTaskProgress(item, data.task_id);

    } catch (err) {
      item.status = 'error';
      if (itemEl) itemEl.className = 'queue-item error';
      if (tagEl) {
        tagEl.textContent = 'ERROR';
        tagEl.className = 'queue-status-tag error';
      }
      if (stageEl) stageEl.textContent = err.message || 'Processing failed.';
      notify(`Conversion failed: ${err.message}`, 'error');
    }
  },

  streamTaskProgress(item, taskId) {
    return new Promise((resolve) => {
      const itemEl = document.getElementById(item.id);
      const tagEl = document.getElementById(`${item.id}-status-tag`);
      const stageEl = document.getElementById(`${item.id}-stage`);
      const pctEl = document.getElementById(`${item.id}-pct`);
      const fillEl = document.getElementById(`${item.id}-fill`);
      const actionsEl = document.getElementById(`${item.id}-actions`);
      const dlBtn = document.getElementById(`${item.id}-dl-btn`);

      let resolved = false;
      let sseSource = null;

      const finishSuccess = (taskData) => {
        if (resolved) return;
        resolved = true;
        if (sseSource) sseSource.close();

        item.status = 'done';
        const dlUrl = taskData.result_url || taskData.download_url || `/download/${taskId}/${taskData.filename || 'converted'}`;
        item.downloadUrl = `${CFG.BASE}${dlUrl}`;
        item.downloadFilename = taskData.filename || 'converted_file';

        if (itemEl) itemEl.className = 'queue-item done';
        if (tagEl) {
          tagEl.textContent = 'DONE';
          tagEl.className = 'queue-status-tag done';
        }
        if (stageEl) stageEl.textContent = 'Ready for Download ✓';
        if (pctEl) pctEl.textContent = '100%';
        if (fillEl) fillEl.style.width = '100%';

        if (dlBtn) {
          dlBtn.href = item.downloadUrl;
          dlBtn.download = item.downloadFilename;
          dlBtn.onclick = (e) => {
            setTimeout(() => {
              fetch(`${CFG.BASE}/api/convert/cleanup/${taskId}`, { method: 'POST' }).catch(() => {});
            }, 2000);
          };
        }
        if (actionsEl) actionsEl.style.display = 'flex';

        notify(`Completed: ${taskData.filename || item.file.name}`);
        resolve();
      };

      const finishError = (errorMsg) => {
        if (resolved) return;
        resolved = true;
        if (sseSource) sseSource.close();

        item.status = 'error';
        if (itemEl) itemEl.className = 'queue-item error';
        if (tagEl) {
          tagEl.textContent = 'ERROR';
          tagEl.className = 'queue-status-tag error';
        }
        if (stageEl) stageEl.textContent = errorMsg || 'Transcoding error.';
        notify(`Error on ${item.file.name}: ${errorMsg}`, 'error');
        resolve();
      };

      // Connect SSE
      try {
        sseSource = new EventSource(`${CFG.BASE}/api/status/stream/${taskId}`);

        sseSource.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            const pct = data.progress || 0;
            if (fillEl) fillEl.style.width = `${pct}%`;
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (data.stage && stageEl) stageEl.textContent = data.stage;

            if (data.status === 'done') {
              finishSuccess(data);
            } else if (data.status === 'error') {
              finishError(data.error);
            }
          } catch (err) {
            console.error('SSE JSON parse error:', err);
          }
        };

        sseSource.onerror = () => {
          // If SSE connection fails, fall back to interval polling
          if (sseSource) sseSource.close();
          this.pollTaskFallback(taskId, (progressData) => {
            const pct = progressData.progress || 0;
            if (fillEl) fillEl.style.width = `${pct}%`;
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (progressData.stage && stageEl) stageEl.textContent = progressData.stage;

            if (progressData.status === 'done') {
              finishSuccess(progressData);
            } else if (progressData.status === 'error') {
              finishError(progressData.error);
            }
          });
        };
      } catch (err) {
        // Direct polling fallback
        this.pollTaskFallback(taskId, (progressData) => {
          if (progressData.status === 'done') finishSuccess(progressData);
          else if (progressData.status === 'error') finishError(progressData.error);
        });
      }
    });
  },

  pollTaskFallback(taskId, onUpdate) {
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${CFG.BASE}/api/status/${taskId}`);
        if (!res.ok) return;
        const data = await res.json();
        onUpdate(data);
        if (data.status === 'done' || data.status === 'error') {
          clearInterval(timer);
        }
      } catch (err) {
        console.error('Task polling error:', err);
      }
    }, 3000);
  },

  downloadAllCompleted() {
    const doneItems = this.queue.filter(q => q.status === 'done' && q.downloadUrl);
    doneItems.forEach((item, idx) => {
      setTimeout(() => {
        const a = document.createElement('a');
        a.href = item.downloadUrl;
        a.download = item.downloadFilename || 'converted_media';
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (item.taskId) {
          setTimeout(() => {
            fetch(`${CFG.BASE}/api/convert/cleanup/${item.taskId}`, { method: 'POST' }).catch(() => {});
          }, 3000);
        }
      }, idx * 600);
    });
  }
};

// Global backward-compatible initializer
function initConverterView() {
  MediaConverterUI.init();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    MediaConverterUI.init();
    NeuralVoiceUI.init();
  });
} else {
  MediaConverterUI.init();
  NeuralVoiceUI.init();
}

/* ═══════════════════════════════════════════════════════════════════════════════
   14. NEURAL VOICE STUDIO CONTROLLER (VoiceStudio Headless Engine)
═══════════════════════════════════════════════════════════════════════════════ */
window.NeuralVoiceUI = {
  mode: 'design',
  selectedPreset: 'saudi_warm',
  refAudioFile: null,
  activeTaskId: null,
  eventSource: null,
  audioPlayer: null,
  isPlaying: false,

  presetsData: {
    saudi_warm: {
      name: "Saudi Warm Pro",
      lang: "ar",
      instruct: "Warm, confident Gulf Arabic male voice with professional broadcaster pacing and natural resonance",
      speed: 1.0,
      dsp: "broadcast"
    },
    saudi_female_energetic: {
      name: "Saudi Dynamic Narrator",
      lang: "ar",
      instruct: "Energetic, clear Gulf Arabic female narrator, engaging marketing tone with crisp articulation",
      speed: 1.05,
      dsp: "podcast"
    },
    british_documentary: {
      name: "British Documentary Master",
      lang: "en",
      instruct: "Deep, calm British male voice with rich baritone timbre and authoritative documentary pacing",
      speed: 0.95,
      dsp: "broadcast"
    },
    us_podcast_host: {
      name: "US Casual Podcast Host",
      lang: "en",
      instruct: "Friendly, expressive American female voice with warm conversational tone and natural micro-pauses",
      speed: 1.0,
      dsp: "podcast"
    },
    movie_trailer: {
      name: "Cinematic Movie Trailer",
      lang: "en",
      instruct: "Gravelly, ultra-deep dramatic male voice, intense cinematic theatrical trailer delivery",
      speed: 0.9,
      dsp: "broadcast"
    },
    calm_meditation: {
      name: "Zen Meditation Guide",
      lang: "en",
      instruct: "Gentle, soothing soft-spoken female voice with gentle breathing cadence and tranquil warmth",
      speed: 0.85,
      dsp: "crisp"
    }
  },

  sampleScripts: {
    ar: "مرحباً بكم في إيثرفلو أو إس. النظام الإبداعي العصبي الأقوى لمعالجة وتوليد الوسائط الرقمية بدقة سينمائية استثنائية.",
    en: "Welcome to AetherFlow OS. The next-generation neural creative suite for high-end audio engineering, zero-shot voice cloning, and broadcast post-production."
  },

  init() {
    this.setupDropzone();
    this.audioPlayer = new Audio();
    this.audioPlayer.addEventListener('timeupdate', () => this.onTimeUpdate());
    this.audioPlayer.addEventListener('ended', () => this.onAudioEnded());
  },

  setupDropzone() {
    const dz = $('nv-ref-dropzone');
    if (!dz) return;

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evt => {
      dz.addEventListener(evt, e => {
        e.preventDefault();
        e.stopPropagation();
      });
    });

    ['dragenter', 'dragover'].forEach(evt => {
      dz.addEventListener(evt, () => dz.classList.add('dragover'));
    });

    ['dragleave', 'drop'].forEach(evt => {
      dz.addEventListener(evt, () => dz.classList.remove('dragover'));
    });

    dz.addEventListener('drop', e => {
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        this.onRefAudioSelected(files[0]);
      }
    });

    dz.addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') {
        const inp = $('nv-ref-input');
        if (inp) inp.click();
      }
    });
  },

  setMode(mode) {
    this.mode = mode;
    const tabDesign = $('nv-tab-design');
    const tabClone = $('nv-tab-clone');
    const panelDesign = $('nv-panel-design');
    const panelClone = $('nv-panel-clone');

    if (mode === 'design') {
      if (tabDesign) tabDesign.classList.add('active');
      if (tabClone) tabClone.classList.remove('active');
      if (panelDesign) panelDesign.classList.remove('hidden');
      if (panelClone) panelClone.classList.add('hidden');
    } else {
      if (tabDesign) tabDesign.classList.remove('active');
      if (tabClone) tabClone.classList.add('active');
      if (panelDesign) panelDesign.classList.add('hidden');
      if (panelClone) panelClone.classList.remove('hidden');
    }
  },

  onScriptInput(text) {
    const charSpan = $('nv-char-count');
    if (!charSpan) return;
    const trimmed = (text || '').trim();
    const chars = trimmed.length;
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    charSpan.textContent = `${chars} characters · ~${words} words`;
  },

  selectPreset(presetId) {
    this.selectedPreset = presetId;
    document.querySelectorAll('.preset-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.id === presetId);
    });

    const data = this.presetsData[presetId];
    if (data) {
      const instructInp = $('nv-instruct-input');
      const badge = $('nv-preset-badge');
      const langSel = $('nv-language');
      const dspSel = $('nv-dsp-preset');
      const speedInp = $('nv-speed');

      if (instructInp) instructInp.value = data.instruct;
      if (badge) badge.textContent = data.name;
      if (langSel && data.lang) langSel.value = data.lang;
      if (dspSel && data.dsp) dspSel.value = data.dsp;
      if (speedInp && data.speed) {
        speedInp.value = data.speed;
        this.updateSpeedVal(data.speed);
      }
    }
  },

  loadSampleScript() {
    const lang = ($('nv-language') && $('nv-language').value) || 'Auto';
    const sample = (lang === 'ar') ? this.sampleScripts.ar : this.sampleScripts.en;
    const textarea = $('nv-script-text');
    if (textarea) {
      textarea.value = sample;
      this.onScriptInput(sample);
      notify('Sample script loaded into editor', 'info');
    }
  },

  onRefAudioSelected(file) {
    if (!file) return;

    // Validate audio file type and extension
    const validAudioRegex = /\.(wav|mp3|m4a|ogg|flac|aac)$/i;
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
  },

  updateSpeedVal(val) {
    const el = $('nv-speed-val');
    if (el) el.textContent = `${parseFloat(val).toFixed(2)}x`;
  },

  updateStepsVal(val) {
    const el = $('nv-steps-val');
    if (el) {
      const intVal = parseInt(val, 10);
      let note = 'Optimal';
      if (intVal <= 12) note = 'Fast';
      else if (intVal >= 28) note = 'Studio Master';
      el.textContent = `${intVal} Steps (${note})`;
    }
  },

  updateGuidanceVal(val) {
    const el = $('nv-guidance-val');
    if (el) el.textContent = parseFloat(val).toFixed(1);
  },

  async startGeneration() {
    const scriptText = ($('nv-script-text') && $('nv-script-text').value) || '';
    if (!scriptText.trim()) {
      notify('Please enter a speech script to synthesize', 'error');
      $('nv-script-text').focus();
      return;
    }

    if (this.mode === 'clone' && !this.refAudioFile) {
      notify('Please upload a reference voice audio clip for cloning', 'error');
      return;
    }

    const btn = $('nv-generate-btn');
    if (btn) btn.disabled = true;

    // Show Progress Bar
    const prog = $('nv-prog');
    const fill = $('nv-fill');
    const stage = $('nv-stage');
    const pct = $('nv-pct');
    const statusText = $('nv-status-text');
    const resultCard = $('nv-result-card');

    if (resultCard) resultCard.style.display = 'none';
    if (prog) prog.style.display = 'block';
    if (fill) fill.style.width = '5%';
    if (stage) stage.textContent = 'Preparing Request…';
    if (pct) pct.textContent = '5%';
    if (statusText) statusText.textContent = 'Connecting to Neural Speech Engine…';

    try {
      const formData = new FormData();
      formData.append('text', scriptText.trim());
      formData.append('language', ($('nv-language') && $('nv-language').value) || 'Auto');
      formData.append('speed', ($('nv-speed') && $('nv-speed').value) || '1.0');
      formData.append('num_step', ($('nv-steps') && $('nv-steps').value) || '16');
      formData.append('guidance_scale', ($('nv-guidance') && $('nv-guidance').value) || '2.0');
      formData.append('effect_preset', ($('nv-dsp-preset') && $('nv-dsp-preset').value) || 'broadcast');

      if (this.mode === 'design') {
        const instruct = ($('nv-instruct-input') && $('nv-instruct-input').value) || '';
        if (instruct) formData.append('instruct', instruct);
      } else {
        if (this.refAudioFile) {
          formData.append('ref_audio', this.refAudioFile);
        }
        const refText = ($('nv-ref-text-input') && $('nv-ref-text-input').value) || '';
        if (refText) formData.append('ref_text', refText);
      }

      const res = await fetch(`${CFG.BASE}/api/neural-voice/generate`, {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with status ${res.status}`);
      }

      const data = await res.json();
      const taskId = data.task_id;
      this.activeTaskId = taskId;

      // Connect to SSE stream for real-time progress
      this.listenToSSE(taskId);

    } catch (err) {
      console.error('Neural voice generation error:', err);
      notify(`Synthesis Failed: ${err.message}`, 'error');
      if (prog) prog.style.display = 'none';
      if (btn) btn.disabled = false;
    }
  },

  listenToSSE(taskId) {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }

    const fill = $('nv-fill');
    const stage = $('nv-stage');
    const pct = $('nv-pct');
    const statusText = $('nv-status-text');
    const btn = $('nv-generate-btn');

    const sseUrl = `${CFG.BASE}/api/status/stream/${taskId}`;
    const es = new EventSource(sseUrl);
    this.eventSource = es;

    es.onmessage = (e) => {
      try {
        const d = JSON.parse(e.data);
        if (fill) fill.style.width = `${d.progress || 0}%`;
        if (pct) pct.textContent = `${d.progress || 0}%`;
        if (stage && d.stage) stage.textContent = d.stage;
        if (statusText && (d.status_text || d.stage)) statusText.textContent = d.status_text || d.stage;

        if (d.status === 'done') {
          es.close();
          this.eventSource = null;
          if (btn) btn.disabled = false;
          this.onGenerationSuccess(d);
        } else if (d.status === 'error') {
          es.close();
          this.eventSource = null;
          if (btn) btn.disabled = false;
          notify(`Synthesis error: ${d.error || 'Unknown failure'}`, 'error');
        }
      } catch (err) {
        console.error('SSE JSON error:', err);
      }
    };

    es.onerror = () => {
      es.close();
      this.eventSource = null;
      // Fallback polling
      this.pollFallback(taskId);
    };
  },

  pollFallback(taskId) {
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
  },

  onGenerationSuccess(taskData) {
    const prog = $('nv-prog');
    if (prog) prog.style.display = 'none';

    const resultCard = $('nv-result-card');
    const dlBtn = $('nv-download-btn');
    const durBadge = $('nv-res-dur');
    const devBadge = $('nv-res-dev');
    const audioLabel = $('nv-audio-label');

    const downloadUrl = taskData.download_url || `${CFG.BASE}/download/${this.activeTaskId}/${taskData.result_file}`;
    
    if (dlBtn) {
      dlBtn.href = downloadUrl;
      dlBtn.download = taskData.result_file || 'neural_speech.wav';
    }

    if (durBadge) durBadge.textContent = `${taskData.duration || 0}s Duration`;
    if (devBadge) devBadge.textContent = taskData.device ? `${taskData.device.toUpperCase()}` : 'Neural Core';
    if (audioLabel) audioLabel.textContent = taskData.result_file || 'Neural Master Audio';

    if (resultCard) {
      resultCard.style.display = 'block';
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // Setup player
    if (this.audioPlayer) {
      this.audioPlayer.src = downloadUrl;
      this.audioPlayer.load();
    }

    notify('✨ Neural Speech Synthesis Completed Successfully!', 'info');
  },

  togglePlay() {
    if (!this.audioPlayer || !this.audioPlayer.src) return;
    const playBtn = $('nv-play-btn');

    if (this.isPlaying) {
      this.audioPlayer.pause();
      this.isPlaying = false;
      if (playBtn) playBtn.textContent = '▶';
    } else {
      this.audioPlayer.play().then(() => {
        this.isPlaying = true;
        if (playBtn) playBtn.textContent = '⏸';
      }).catch(err => {
        console.error('Playback error:', err);
      });
    }
  },

  onTimeUpdate() {
    if (!this.audioPlayer) return;
    const cur = this.audioPlayer.currentTime || 0;
    const dur = this.audioPlayer.duration || 0;

    const fill = $('nv-seek-fill');
    const thumb = $('nv-seek-thumb');
    const timeEl = $('nv-audio-time');

    if (dur > 0) {
      const pct = (cur / dur) * 100;
      if (fill) fill.style.width = `${pct}%`;
      if (thumb) thumb.style.left = `${pct}%`;
    }

    if (timeEl) {
      timeEl.textContent = `${this.fmtTime(cur)} / ${this.fmtTime(dur)}`;
    }
  },

  onAudioEnded() {
    this.isPlaying = false;
    const playBtn = $('nv-play-btn');
    if (playBtn) playBtn.textContent = '▶';
    const fill = $('nv-seek-fill');
    const thumb = $('nv-seek-thumb');
    if (fill) fill.style.width = '0%';
    if (thumb) thumb.style.left = '0%';
  },

  onSeek(e) {
    if (!this.audioPlayer || !this.audioPlayer.duration) return;
    const rail = $('nv-seek-rail');
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    this.audioPlayer.currentTime = pct * this.audioPlayer.duration;
  },

  setVolume(val) {
    if (this.audioPlayer) {
      this.audioPlayer.volume = val / 100.0;
    }
    const volVal = $('nv-vol-val');
    if (volVal) volVal.textContent = `${val}%`;
  },

  fmtTime(secs) {
    if (!secs || isNaN(secs)) return '00:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  },

  resetStudio() {
    if (this.audioPlayer) {
      this.audioPlayer.pause();
      this.isPlaying = false;
    }
    const resultCard = $('nv-result-card');
    if (resultCard) resultCard.style.display = 'none';
    const playBtn = $('nv-play-btn');
    if (playBtn) playBtn.textContent = '▶';
    const fill = $('nv-seek-fill');
    const thumb = $('nv-seek-thumb');
    if (fill) fill.style.width = '0%';
    if (thumb) thumb.style.left = '0%';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
};




