import sys
import re

with open('app.js', 'r', encoding='utf-8', errors='ignore') as f:
    content = f.read()

# Fix FetcherState definition and redundant headers
broken_fetcher = """/** Internal fetcher state */
const FetcherState = {
/* ═══════════════════════════════════════════════════════════════════════════════
   FUTURISTIC MEDIA FETCHER & STREAM INTERCEPTOR (PRO CONTROLLER)
   - Zero-Click Auto Clipboard Link Resolving.
   - Comprehensive Smart Stream Format Parsing (Best, 4K, 1080p, 720p, 480p, 320k MP3, M4A, WAV, FLAC).
   - Precision In/Out Time Range Trimming with validation.
   - SSE Realtime Speed / ETA / Stage Tracking with Polling Fallback.
═══════════════════════════════════════════════════════════════════════════════ */"""

fixed_fetcher = """/* ═══════════════════════════════════════════════════════════════════════════════
   9. FUTURISTIC MEDIA FETCHER & STREAM INTERCEPTOR (PRO CONTROLLER)
   - Zero-Click Auto Clipboard Link Resolving.
   - Smart Stream Format Parsing (Best, 4K, 1080p, 720p, 480p, 320k MP3, M4A, WAV, FLAC).
   - Precision In/Out Time Range Trimming with validation.
   - SSE Realtime Speed / ETA / Stage Tracking with Polling Fallback.
═══════════════════════════════════════════════════════════════════════════════ */

/** Internal fetcher state */
const FetcherState = {
  downloading: false,
  resolveTimer: null
};"""

content = content.replace(broken_fetcher, fixed_fetcher)

with open('app.js', 'w', encoding='utf-8') as f:
    f.write(content)

print('Updated FetcherState definition')
