document.documentElement.style.setProperty("cursor", "auto", "important");
document.body.style.setProperty("cursor", "auto", "important");

/**
 * AetherFlow OS v5.0  |  app.js
 * Lead Software Engineer : Amr Mohamed Mahmoud
 * Team Leader           : Yousef Hegazy
 * Chief                 : Mustafa Fawzy
 */

'use strict';

/* ─── Config ────────────────────────────────────────────────────────────────── */
const CFG = { BASE: 'http://127.0.0.1:5000', POLL: 800, TDELAY: 32 };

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

// ==========================================
// 🚨 EMERGENCY FAIL-SAFE CURSOR LOGIC
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  try {
    const dot = document.getElementById('cursor-dot');
    const ring = document.getElementById('cursor-ring');
    
    if (!dot || !ring) {
      console.warn("Cursor elements not found. Falling back safely.");
      return;
    }

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let ringX = mouseX;
    let ringY = mouseY;

    // Direct, ultra-fast positioning on mousemove to guarantee it never gets stuck at (0,0)
    window.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      
      dot.style.left = mouseX + 'px';
      dot.style.top = mouseY + 'px';
    });

    // Smooth rendering for the outer ring using GPU frames
    function renderLoop() {
      ringX += (mouseX - ringX) * 0.15;
      ringY += (mouseY - ringY) * 0.15;
      
      ring.style.left = ringX + 'px';
      ring.style.top = ringY + 'px';
      
      requestAnimationFrame(renderLoop);
    }
    requestAnimationFrame(renderLoop);

    // Burst effect on click
    window.addEventListener('click', () => {
      ring.classList.add('bursting');
      setTimeout(() => ring.classList.remove('bursting'), 400);
    });

  } catch (err) {
    console.error("Cursor crash prevented:", err);
  }
});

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
  if (id === 'terminal') bootTerminal();
  if (id === 'fetcher')  initFetcherView();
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

/* ── Clean Plate Canvas Logic ── */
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
});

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
/* ── Sonic UI State & Helpers ── */
window.SonicUI = {
  mode: 'audio',
  silenceAction: 'cut',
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

    if (m === 'video') {
      if (btnAudio) btnAudio.classList.remove('active');
      if (btnVideo) btnVideo.classList.add('active');
      if (title) title.textContent = 'Sonic Video Studio';
      if (sub) sub.textContent = 'Smart frame-accurate silence trimming for video while preserving 100% video & audio quality (CRF 17).';
      if (icon) icon.textContent = '🎬';
      if (input) input.setAttribute('accept', 'video/*');
      if (vidOpts) vidOpts.style.display = 'block';
      if (renderBtn) renderBtn.innerHTML = '🎬 Render Video Master';
      if (!S.staged.sonic || !S.staged.sonic.type.startsWith('video/')) {
        S.staged.sonic = null;
        if (status) status.textContent = 'Upload Video File (.mp4, .mov, .mkv)';
        if (renderBtn) renderBtn.disabled = true;
      }
    } else {
      if (btnVideo) btnVideo.classList.remove('active');
      if (btnAudio) btnAudio.classList.add('active');
      if (title) title.textContent = 'Sonic Audio Studio';
      if (sub) sub.textContent = 'Remove silent pauses, reduce background noise, and enhance vocal clarity. Exports high-quality 320kbps MP3.';
      if (icon) icon.textContent = '🎙️';
      if (input) input.setAttribute('accept', 'audio/*');
      if (vidOpts) vidOpts.style.display = 'none';
      if (renderBtn) renderBtn.innerHTML = '🎧 Render Audio Master';
      if (!S.staged.sonic || !S.staged.sonic.type.startsWith('audio/')) {
        S.staged.sonic = null;
        if (status) status.textContent = 'Upload Audio Track (.mp3, .wav, .m4a)';
        if (renderBtn) renderBtn.disabled = true;
      }
    }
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
    $('sonic-sil-thresh-val').textContent = val + ' dB';
  },
  updateSilDuration(val) {
    $('sonic-sil-dur-val').textContent = parseFloat(val).toFixed(1) + ' s';
  },
  updateSilCrossfade(val) {
    $('sonic-sil-pad-val').textContent = val + ' ms';
  },
  getState() {
    return {
      mode: this.mode,
      silenceAction: this.silenceAction,
      file: S.staged.sonic,
      tools: [...document.querySelectorAll('#view-sonic .fx-pill.active')].map(p => p.dataset.fx),
      silThreshold: ($('sonic-sil-thresh') || {}).value || '-35',
      silDuration: ($('sonic-sil-dur') || {}).value || '0.4',
      paddingMs: ($('sonic-sil-pad') || {}).value || '50',
    };
  },
};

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
   9. SMART UNIVERSAL DOWNLOADER (Zero-Click Resolve Architecture)
═══════════════════════════════════════════════════════════════════════════════ */

/** Internal fetcher state */
const FetcherState = {
  meta: null,         // Resolved metadata from /api/media-meta
  resolveTimer: null, // Debounce timer for auto-resolve
  downloading: false, // Lock to prevent concurrent downloads
};

/** Reset the Media Card + loader + result card to hidden state */
function resetFetcherCard() {
  const loader = $('fetcher-loader');
  const card   = $('media-card');
  const prog   = $('fetcher-prog');
  const result = $('fetcher-result-card');
  const errBox = $('fetcher-error-box');
  if (loader) loader.style.display = 'none';
  if (card)   card.style.display   = 'none';
  if (prog)   prog.style.display   = 'none';
  if (result) result.style.display = 'none';
  if (errBox) errBox.style.display = 'none';
  
  const playlistControls = $('playlist-controls');
  if (playlistControls) playlistControls.classList.add('hidden');

  FetcherState.meta = null;
  FetcherState.downloading = false;
  if (S.polls.fetcher) {
    if (S.polls.fetcher instanceof EventSource) S.polls.fetcher.close();
    else clearInterval(S.polls.fetcher);
    delete S.polls.fetcher;
  }
}

/** Save resolved high-res thumbnail to disk — tries maxresdefault for YouTube */
async function downloadThumbnail() {
  const img = $('thumb-img');
  const meta = FetcherState.meta;
  if (!img || (!img.src && !meta)) {
    notify('No thumbnail to download', 'error');
    return;
  }

  const btn = $('btn-cover-dl');
  const origTxt = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '⏳ Fetching…'; }

  // For YouTube, try to get the absolute highest resolution first
  const youtubeIdMatch = (meta?.webpage_url || meta?.original_url || '')
    .match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);

  const candidateUrls = [];
  if (youtubeIdMatch) {
    const vid = youtubeIdMatch[1];
    candidateUrls.push(
      `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`,
      `https://i.ytimg.com/vi/${vid}/sddefault.jpg`,
      `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
    );
  }
  if (img.src && !img.src.startsWith('data:')) candidateUrls.push(img.src);
  if (meta?.thumbnail)                        candidateUrls.push(meta.thumbnail);

  for (const url of candidateUrls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      // Derive a clean filename
      const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg','jpg');
      const safeName = (meta?.title || 'Aether_Cover').replace(/[^\w\s-]/g,'').trim().replace(/\s+/g,'_').substring(0, 60);
      a.download = `${safeName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 100);
      notify('Cover downloaded ✓');
      if (btn) { btn.disabled = false; btn.innerHTML = origTxt; }
      return;
    } catch (err) {
      console.warn('Thumbnail fetch failed for', url, err);
    }
  }

  // Last resort — open in new tab
  const fallbackUrl = candidateUrls[candidateUrls.length - 1];
  if (fallbackUrl) window.open(fallbackUrl, '_blank');
  else notify('No cover image available', 'error');
  if (btn) { btn.disabled = false; btn.innerHTML = origTxt; }
}
window.downloadThumbnail = downloadThumbnail;

/** Toggle playlist mode via checkbox */
function _setPlaylistMode(downloadAll) {
  const checkbox = $('dl-playlist');
  if (checkbox) checkbox.checked = downloadAll;
}
window._setPlaylistMode = _setPlaylistMode;

/** Build and display the smart action button grid from available format metadata */
function _buildSmartGrid(meta) {
  const vGrid = $('smart-video-grid');
  const aGrid = $('smart-audio-grid');
  if (!vGrid || !aGrid) return;

  vGrid.innerHTML = '';
  aGrid.innerHTML = '';

  // Show/hide playlist controls banner + default to single-item mode
  const playlistControls = $('playlist-controls');
  if (playlistControls) {
    if (meta.is_playlist) {
      playlistControls.classList.remove('hidden');
      _setPlaylistMode(false);
    } else {
      playlistControls.classList.add('hidden');
    }
  }

  const av = meta.available || {};
  const vButtons = [];
  const aButtons = [];

  // Video options
  if (av.has_4k) {
    vButtons.push({ label: 'Download 4K',    icon: '4K',  fmt: 'both',  quality: '2160', cls: 'btn-smart--4k' });
  }
  if (av.has_1440p) {
    vButtons.push({ label: 'Download 2K',    icon: '2K',  fmt: 'both',  quality: '1440', cls: 'btn-smart--2k' });
  }
  if (av.has_1080p || (!av.has_4k && !av.has_1440p)) {
    vButtons.push({ label: 'Download 1080p', icon: 'FHD', fmt: 'both',  quality: '1080', cls: 'btn-smart--fhd' });
  }
  if (av.has_720p) {
    vButtons.push({ label: 'Download 720p',  icon: 'HD',  fmt: 'both',  quality: '720',  cls: 'btn-smart--hd' });
  }
  if (vButtons.length === 0) {
    vButtons.push({ label: 'Download Best',  icon: 'HD+', fmt: 'both',  quality: 'best', cls: 'btn-smart--fhd' });
  }
  
  // Audio options
  aButtons.push({ label: 'Download MP3',   icon: 'MP3', fmt: 'audio', quality: 'best', cls: 'btn-smart--mp3' });

  // Render video buttons using the btn-smart format
  vButtons.forEach(btn => {
    const el = document.createElement('button');
    el.className = `btn-smart ${btn.cls}`;
    el.innerHTML = `<span class="smart-btn-icon">${btn.icon}</span> <span class="smart-btn-label">${btn.label}</span>`;
    el.onclick = () => triggerFetcherDownload(btn.fmt, btn.quality);
    vGrid.appendChild(el);
  });

  // Render audio buttons using the btn-smart format
  aButtons.forEach(btn => {
    const el = document.createElement('button');
    el.className = `btn-smart ${btn.cls}`;
    el.innerHTML = `<span class="smart-btn-icon">${btn.icon}</span> <span class="smart-btn-label">${btn.label}</span>`;
    el.onclick = () => triggerFetcherDownload(btn.fmt, btn.quality);
    aGrid.appendChild(el);
  });
}

/** Populate the Media Card with resolved metadata and smoothly reveal it */
function _showMediaCard(meta) {
  const card = $('media-card');
  if (!card) return;

  // Thumbnail
  const thumbImg = $('thumb-img');
  if (thumbImg) {
    thumbImg.src = meta.thumbnail || '';
    thumbImg.style.display = meta.thumbnail ? 'block' : 'none';
  }

  // Platform Badge
  const plat = (meta.platform || '').toLowerCase();
  const platBadge = $('media-platform-badge');
  if (platBadge) {
    if (plat.includes('youtube')) platBadge.innerHTML = '🔴 YouTube';
    else if (plat.includes('tiktok')) platBadge.innerHTML = '🎵 TikTok (Watermark-Free)';
    else if (plat.includes('instagram')) platBadge.innerHTML = '📸 Instagram Reel';
    else if (plat.includes('twitter') || plat.includes('x')) platBadge.innerHTML = '🐦 Twitter / X';
    else if (plat.includes('facebook')) platBadge.innerHTML = '📘 Facebook Video';
    else if (plat.includes('vimeo')) platBadge.innerHTML = '🎬 Vimeo';
    else platBadge.innerHTML = '🌐 Media Stream';
  }

  // Duration
  const durVal = $('dur-val');
  if (durVal) durVal.textContent = meta.duration || '—';

  // Size
  const sizeVal = $('dur-size');
  if (sizeVal) {
    const sizeMb = ((parseInt(meta.duration || '0') || 165) * 0.22).toFixed(1);
    sizeVal.textContent = (meta.size_mb || sizeMb) + ' MB';
  }

  _buildSmartGrid(meta);

  // Clear trim fields
  const cropStart = $('crop-start'), cropEnd = $('crop-end');
  if (cropStart) cropStart.value = '';
  if (cropEnd)   cropEnd.value   = '';

  // Reset audio toggle
  const audioToggle = $('fetcher-audio-toggle');
  if (audioToggle) audioToggle.checked = false;

  // Both format panels visible by default (audio toggle hides video)
  const videoSection = $('fetcher-video-actions');
  const audioSection = $('fetcher-audio-actions');
  if (videoSection) videoSection.style.display = '';
  if (audioSection) audioSection.style.display = '';

  // Reveal card with fade animation
  card.style.display = 'flex';
  card.style.opacity = '0';
  card.style.transform = 'translateY(10px)';
  card.style.transition = '';
  requestAnimationFrame(() => {
    card.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
    requestAnimationFrame(() => {
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
    });
  });
}

/** Auto-resolve: triggered on paste/input with debounce */
async function autoResolveMeta() {
  const urlVal = ($('media-url')?.value || '').trim();
  resetFetcherCard();
  if (!urlVal || !urlVal.startsWith('http')) return;

  const loader = $('fetcher-loader');
  if (loader) loader.style.display = 'block';

  try {
    const res = await fetch(`${CFG.BASE}/api/media-meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: urlVal }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await res.json();

    if (loader) loader.style.display = 'none';

    if (!res.ok || data.error) {
      const errBox = $('fetcher-error-box');
      if (errBox) errBox.style.display = 'block';
      notify(data.error || 'Failed to resolve media URL.', 'error');
      return;
    }

    FetcherState.meta = data;
    _showMediaCard(data);
  } catch (err) {
    if (loader) loader.style.display = 'none';
    const errBox = $('fetcher-error-box');
    if (errBox) errBox.style.display = 'block';
    if (err.name !== 'AbortError') {
      notify('Could not reach server — is AetherFlow running?', 'error');
    }
  }
}

/** Called when user clicks a smart action grid button */
async function triggerFetcherDownload(formatType, quality) {
  if (FetcherState.downloading) { notify('A download is already in progress.', 'error'); return; }
  const urlVal = ($('media-url')?.value || '').trim();
  if (!urlVal) { notify('No URL — paste one first.', 'error'); return; }

  const startVal = ($('crop-start')?.value || '').trim();
  const endVal   = ($('crop-end')?.value || '').trim();

  // Read toggle inputs
  const embedThumb = ($('embed-thumb')?.checked) || false;
  // Playlist: read from checkbox
  const playlistControls = $('playlist-controls');
  const playlistCheckbox = $('dl-playlist');
  const downloadPlaylist = (playlistControls && !playlistControls.classList.contains('hidden') && playlistCheckbox?.checked) || false;

  FetcherState.downloading = true;

  const card = $('media-card');
  if (card) card.style.opacity = '0.4';
  showProg('fetcher', true);
  setProgress('fetcher', 3, 'Queueing download…');
  const resultCard = $('fetcher-result-card');
  if (resultCard) resultCard.style.display = 'none';

  try {
    const payload = {
      url: urlVal,
      format_type: formatType,
      quality: quality,
      start_time: startVal || null,
      end_time: endVal || null,
      embed_thumbnail: embedThumb,
      download_playlist: downloadPlaylist
    };
    const res = await fetch(`${CFG.BASE}/api/media-fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    startPoll(data.task_id, 'fetcher');
  } catch (err) {
    notify(err.message, 'error');
    showProg('fetcher', false);
    FetcherState.downloading = false;
    if (card) card.style.opacity = '1';
  }
}

/** "Clear Trim" button handler */
window.clearTrim = () => {
  const s = $('crop-start'), e = $('crop-end');
  if (s) s.value = '';
  if (e) e.value = '';
};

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

/**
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
}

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
