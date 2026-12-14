import math
import os
from typing import Optional

from audio_silence import read_wav_peaks
from classifier import classify_track


def detect_bpm_from_wavs(
    wav_paths: list[str],
    min_bpm: float = 60.0,
    max_bpm: float = 175.0,
) -> tuple[float, float]:
    """
    Estimate project BPM from a list of WAV stem paths using a weighted
    log-energy onset envelope and harmonic-comb autocorrelation.
    Returns (bpm, confidence_score).
    """
    if not wav_paths:
        return 120.0, 0.0

    scored: list[tuple[int, str]] = []
    for p in wav_paths:
        if not p or not os.path.isfile(p):
            continue
        nm = os.path.splitext(os.path.basename(p))[0]
        bus = classify_track(nm) or "VOCAL"
        low = nm.lower()
        if any(k in low for k in ("kick", "snare", "drum")):
            prio = 10
        elif bus == "DRUM BUS":
            prio = 8
        elif bus == "BASS BUS":
            prio = 5
        elif bus in ("GUITAR BUS", "KEY BUS"):
            prio = 4
        elif bus == "STRINGS BUS":
            prio = 2
        else:
            prio = 1
        scored.append((prio, p))

    if not scored:
        return 120.0, 0.0

    scored.sort(key=lambda x: -x[0])
    chosen = scored[:4]

    hop = 0.01  # 10 ms = 100 Hz
    combined_onset: Optional[list[float]] = None

    for prio, p in chosen:
        info = read_wav_peaks(p, hop_sec=hop)
        if not info or not info["peaks"]:
            continue
        pks = info["peaks"]
        n = len(pks)
        log_e = [math.log1p(50.0 * x) for x in pks]
        onset = [0.0] * n
        for i in range(1, n):
            d = log_e[i] - log_e[i - 1]
            if d > 0.0:
                onset[i] = d
        w = 2.0 if prio >= 8 else 1.0
        if combined_onset is None:
            combined_onset = [x * w for x in onset]
        else:
            m = min(len(combined_onset), n)
            for i in range(m):
                combined_onset[i] += onset[i] * w

    if not combined_onset:
        return 120.0, 0.0

    mx = max(combined_onset)
    if mx <= 1e-6:
        return 120.0, 0.0
    nz = [i for i, v in enumerate(combined_onset) if v > mx * 0.1]
    if len(nz) < 10:
        return 120.0, 0.0

    s_i = nz[0]
    e_i = min(nz[-1] + 1, s_i + int(90.0 / hop))
    env = combined_onset[s_i:e_i]
    m = len(env)
    if m < 400:
        return 120.0, 0.0

    mean_v = sum(env) / m
    env = [max(0.0, x - mean_v * 0.5) for x in env]

    min_lag = int(round(60.0 / (max_bpm * hop)))
    max_lag = int(round(60.0 / (min_bpm * hop)))
    lim = min(m // 2, max_lag * 2 + 4)

    acf: dict[int, float] = {}
    for lag in range(max(10, min_lag // 2), lim):
        s = 0.0
        for i in range(m - lag):
            s += env[i] * env[i + lag]
        acf[lag] = s / (m - lag)

    def _interp_acf(lf: float) -> float:
        lo = int(math.floor(lf))
        if lo not in acf or (lo + 1) not in acf:
            return 0.0
        frac = lf - lo
        return acf[lo] * (1.0 - frac) + acf[lo + 1] * frac

    best_bpm = 120.0
    best_score = -1.0
    for bpm2 in range(int(min_bpm * 2), int(max_bpm * 2) + 1):
        bpm = bpm2 * 0.5
        lag_f = 60.0 / (bpm * hop)
        sc = _interp_acf(lag_f) + 0.8 * _interp_acf(lag_f * 2.0) + 0.35 * _interp_acf(lag_f * 0.5)
        if sc > best_score:
            best_score = sc
            best_bpm = bpm

    nearest_int = round(best_bpm)
    if abs(best_bpm - nearest_int) <= 0.25:
        best_bpm = float(nearest_int)
    else:
        best_bpm = round(best_bpm * 2.0) / 2.0
    return best_bpm, max(0.0, best_score)


def is_default_daw_tempo(bpm: float, daw_ext: str) -> bool:
    ext = (daw_ext or "").lower()
    if ext == ".flp":
        return abs(bpm - 130.0) < 0.05
    return abs(bpm - 120.0) < 0.05


def resolve_project_tempo(
    current_bpm: float,
    daw_ext: str,
    wav_paths: list[str],
    auto_tempo: bool = True,
    bpm_override: Optional[float] = None,
) -> tuple[float, bool]:
    """Return (final_bpm, was_updated)."""
    if bpm_override is not None and 20.0 <= bpm_override <= 300.0:
        final_b = round(float(bpm_override), 2)
        return final_b, abs(final_b - current_bpm) > 0.05

    if auto_tempo and is_default_daw_tempo(current_bpm, daw_ext) and wav_paths:
        det, score = detect_bpm_from_wavs(wav_paths)
        if score > 0.02 and 20.0 <= det <= 300.0:
            return det, abs(det - current_bpm) > 0.05

    return current_bpm, False
