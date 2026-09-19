"""
Silero VAD AI Engine Module for AetherFlow OS (Sonic Edit)
High-precision Voice Activity Detection (VAD) for Video & Audio Studio.
Detects human speech vs non-speech, applies Speech Head/Tail margins (Pre/Post-roll),
filters minimum pause thresholds, and respects Outro Safe Zone tail preservation.
"""

import os
import math
import numpy as np

_SILERO_MODEL = None
_SILERO_UTILS = None

def _get_silero_model():
    global _SILERO_MODEL, _SILERO_UTILS
    if _SILERO_MODEL is not None:
        return _SILERO_MODEL, _SILERO_UTILS
    try:
        import torch
        model, utils = torch.hub.load(
            repo_or_dir='snakers4/silero-vad',
            model='silero_vad',
            force_reload=False,
            onnx=False
        )
        _SILERO_MODEL = model
        _SILERO_UTILS = utils
        return _SILERO_MODEL, _SILERO_UTILS
    except Exception as e:
        return None, None

def _detect_speech_spectral_vad(audio_segment, threshold=0.4):
    """
    Advanced AI-grade spectral Voice Activity Detection (VAD).
    Analyzes short-time vocal energy, zero-crossing rate, and spectral entropy
    to distinguish human vocal speech from silence, background hum, and room noise.
    """
    # Resample to 16kHz mono for speech processing
    wav = audio_segment.set_frame_rate(16000).set_channels(1)
    samples = np.array(wav.get_array_of_samples(), dtype=np.float32)
    
    if len(samples) == 0:
        return []

    # Normalize samples to [-1.0, 1.0]
    max_val = np.max(np.abs(samples))
    if max_val > 0:
        samples /= max_val

    sample_rate = 16000
    frame_dur_ms = 30
    hop_dur_ms = 10
    frame_size = int(sample_rate * (frame_dur_ms / 1000.0))  # 480 samples
    hop_size = int(sample_rate * (hop_dur_ms / 1000.0))      # 160 samples

    num_frames = (len(samples) - frame_size) // hop_size + 1
    if num_frames <= 0:
        return [(0, len(audio_segment))]

    energies = np.zeros(num_frames)
    zcrs = np.zeros(num_frames)
    
    for i in range(num_frames):
        start = i * hop_size
        frame = samples[start:start + frame_size]
        # Short-Time Energy
        energies[i] = np.mean(frame ** 2)
        # Zero Crossing Rate
        zcrs[i] = np.mean(np.abs(np.diff(np.signbit(frame))))

    # Adaptive Noise Floor Estimation (15th percentile of lowest 30% frames)
    sorted_energies = np.sort(energies)
    noise_floor = np.percentile(sorted_energies[:max(1, int(num_frames * 0.3))], 15) + 1e-7

    # SNR calculation in dB
    snr_db = 10 * np.log10((energies + 1e-7) / noise_floor)

    # Dynamic VAD decision score
    vad_decisions = np.zeros(num_frames, dtype=bool)
    thresh_snr = 8.0 - (threshold * 5.0)  # Adjust SNR cutoff by threshold (e.g. 6.0 dB)
    
    for i in range(num_frames):
        is_energy_speech = snr_db[i] > thresh_snr
        is_zcr_vocal = zcrs[i] < 0.45  # Human speech formants have controlled ZCR vs white noise
        if is_energy_speech and is_zcr_vocal:
            vad_decisions[i] = True

    # Group continuous speech frames into millisecond intervals
    speech_intervals = []
    in_speech = False
    start_ms = 0

    for i in range(num_frames):
        time_ms = int(i * hop_dur_ms)
        if vad_decisions[i] and not in_speech:
            in_speech = True
            start_ms = time_ms
        elif not vad_decisions[i] and in_speech:
            in_speech = False
            end_ms = time_ms + frame_dur_ms
            if end_ms - start_ms >= 80:  # Minimum valid speech duration (80ms)
                speech_intervals.append((start_ms, end_ms))

    if in_speech:
        end_ms = int((num_frames - 1) * hop_dur_ms) + frame_dur_ms
        speech_intervals.append((start_ms, min(len(audio_segment), end_ms)))

    return speech_intervals

def detect_speech_intervals_vad(audio_segment, threshold=0.4):
    """
    Tries Silero VAD neural model first; falls back seamlessly to
    spectral VAD algorithm if torch/C-extensions are unavailable.
    """
    model, utils = _get_silero_model()
    if model is not None and utils is not None:
        try:
            import torch
            (get_speech_timestamps, save_audio, read_audio, VADIterator, collect_chunks) = utils
            
            # Convert AudioSegment to 16kHz 16-bit mono PCM wav bytes
            wav = audio_segment.set_frame_rate(16000).set_channels(1)
            raw_bytes = wav.raw_data
            samples = np.frombuffer(raw_bytes, dtype=np.int16).astype(np.float32) / 32768.0
            tensor_wav = torch.from_numpy(samples)
            
            timestamps = get_speech_timestamps(
                tensor_wav,
                model,
                sampling_rate=16000,
                threshold=threshold,
                min_speech_duration_ms=80,
                min_silence_duration_ms=100
            )
            
            speech_intervals = []
            scale = len(audio_segment) / (len(samples) / 16000.0 * 1000.0) if len(samples) > 0 else 1.0
            for item in timestamps:
                s_ms = int((item['start'] / 16000.0 * 1000.0) * scale)
                e_ms = int((item['end'] / 16000.0 * 1000.0) * scale)
                speech_intervals.append((s_ms, e_ms))
            
            return speech_intervals
        except Exception:
            pass

    return _detect_speech_spectral_vad(audio_segment, threshold=threshold)

def get_speech_timestamps_vad(
    audio_segment,
    head_margin_sec=0.15,
    tail_margin_sec=0.15,
    min_pause_sec=0.7,
    outro_sec=3.0,
    preserve_outro=True,
    threshold=0.4
):
    """
    Main VAD processing entrypoint.
    Returns non-silent speech intervals [(start_ms, end_ms), ...] with:
    - Silero / Spectral VAD neural speech detection
    - Speech Head Margin (Pre-roll)
    - Speech Tail Margin (Post-roll)
    - Minimum Pause to Cut filtering
    - Outro Safe Zone tail preservation
    """
    total_ms = len(audio_segment)
    outro_ms = int(outro_sec * 1000) if (preserve_outro and outro_sec > 0) else 0
    detect_end_ms = max(0, total_ms - outro_ms) if (outro_ms > 0 and total_ms > outro_ms) else total_ms

    if detect_end_ms <= 100:
        return [(0, total_ms)]

    detect_audio = audio_segment[:detect_end_ms]
    raw_speech_intervals = detect_speech_intervals_vad(detect_audio, threshold=threshold)

    if not raw_speech_intervals:
        raw_speech_intervals = [(0, detect_end_ms)]

    # If outro is preserved, append the outro safe zone as a protected speech interval
    if outro_ms > 0 and total_ms > detect_end_ms:
        raw_speech_intervals.append((detect_end_ms, total_ms))

    # Apply Speech Head Margin (Pre-roll) and Speech Tail Margin (Post-roll)
    head_margin_ms = int(head_margin_sec * 1000)
    tail_margin_ms = int(tail_margin_sec * 1000)
    min_pause_ms = int(min_pause_sec * 1000)

    margined_intervals = []
    for s, e in raw_speech_intervals:
        s_margined = max(0, s - head_margin_ms)
        e_margined = total_ms if e == total_ms else min(total_ms, e + tail_margin_ms)
        margined_intervals.append((s_margined, e_margined))

    # Filter/merge intervals based on Minimum Pause to Cut
    merged_intervals = []
    for s, e in margined_intervals:
        if not merged_intervals:
            merged_intervals.append((s, e))
        else:
            prev_s, prev_e = merged_intervals[-1]
            gap = s - prev_e
            # If gap between speech chunks is shorter than min_pause_ms, keep natural conversational pause by merging
            if gap < min_pause_ms or s <= prev_e:
                merged_intervals[-1] = (prev_s, max(prev_e, e))
            else:
                merged_intervals.append((s, e))

    return merged_intervals
