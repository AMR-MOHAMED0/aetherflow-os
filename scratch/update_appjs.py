import sys

with open('app.js', 'r', encoding='utf-8', errors='ignore') as f:
    code = f.read()

new_media_fetcher = '''const MediaFetcherUI = {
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
}'''

# Replace from 'const MediaFetcherUI = {' up to '/* ── Omni Campaign ── */'
start_marker = 'const MediaFetcherUI = {'
end_marker = '/* ── Omni Campaign ── */'

start_idx = code.find(start_marker)
end_idx = code.find(end_marker)

if start_idx != -1 and end_idx != -1:
    updated_code = code[:start_idx] + new_media_fetcher + '\n\n' + code[end_idx:]
    with open('app.js', 'w', encoding='utf-8') as f:
        f.write(updated_code)
    print('Updated MediaFetcherUI successfully in app.js!')
else:
    print('Markers not found!')
