# Reflect FFT experiment (2026-12-30)

Source: [gen740/algorithm Reflect FFT](https://github.com/gen740/algorithm/tree/main/fft/reflect-fft) / [paper](https://github.com/gen740/algorithm/blob/main/fft/reflect-fft/paper/main.pdf). The 47-gate Reflect-8 schedule is MIT-licensed, with the original license in `licenses/Reflect-FFT-MIT.txt`. No FFTW GPL codelets are included.

## Implementation

- Retain the original Hann window, zero padding, real-to-complex packing, radix-2 JS and Wasm fallbacks, pitch detectors, and confidence thresholds.
- Tile the packed complex FFT with a 47-gate radix-8 Reflect kernel, running two independent frequencies per f64x2 SIMD vector. Use conventional SIMD or Relaxed SIMD where supported; neither is required for normal use. Complete leftover radix-2 stages.
- Separately recover the magnitudes of k and m-k together, sharing the last complex rotation. This saves work even without Reflect; it is not included in the attribution of Reflect-only speedups.
- No allocation or coefficient generation on repeated transforms of the same FFT size. Cache at most two Reflect sizes; prepare 4,096 and 8,192 packed points outside active audio.
- Device preflight compares the existing kernel and Reflect while audio is idle and only selects a size if raw results match and median time is at least 5% lower. If rehearsal starts before calibration completes, retain the existing path. A trap falls back to legacy SIMD/JS.
- `?fft=legacy` forces the legacy FFT; `?fft=reflect` forces the candidate when available. `fft-benchmark.html` compares the entire live pitch path on the device.
- Reproduce the small Wasm modules with `python3 scripts/generate_reflect_fft.py`.

## Local validation

Node 24, V8, x86-64 cloud environment (not an iPhone). Warmed median of 9 alternating rounds; timings are indicative, not a promise. A flat-spectrum impulse has no physically meaningful peak order; its full raw bins and magnitude are compared rather than arbitrary floating-point tie-breaks.

| Input samples | Previous SIMD (µs) | Paired magnitude only (µs) | Reflect + paired (µs) | Total speedup | Reflect-only speedup |
|---:|---:|---:|---:|---:|---:|
| 3528 | 65.29 | 57.60 | 46.64 | 1.40x | 1.24x |
| 3840 | 68.02 | 58.21 | 49.38 | 1.38x | 1.18x |
| 7056 | 138.82 | 118.91 | 97.83 | 1.42x | 1.22x |
| 7680 | 139.90 | 126.46 | 103.36 | 1.35x | 1.22x |
| 8192 | 142.54 | 126.09 | 103.95 | 1.37x | 1.21x |

640 spectrum comparisons (both SIMD modes, 4 sample rates, random/noisy/silent/impulse inputs), 1,152 confirmed Reflect transform invocations, maximum relative packed-bin discrepancy 7.50e-16, maximum peak frequency discrepancy 2.01e-11 Hz. 540 synthetic pitch frames across 15 wind-instrument profiles: zero presence mismatches, max difference 7.69e-13 cents. The existing FFT, odd-length, trap, cache, short gate, and sustain regression scripts passed.

Full live-pitch benchmark (450 frames across 90 synthetic cases): previous 162.39 ms; paired only 164.08 ms; Reflect + paired 159.73 ms. The ~1.7% improvement is much smaller than the FFT-only gain because other detector work dominates. Do not generalize these sample timings to phones or battery savings.

Run `node scripts/test_reflect_fft.cjs` for numerical and speed validation. CI additionally compares labelled real instrumental recordings using `node scripts/test_reflect_recordings.cjs` after the existing expanded recording preparation. Real-recording CI and Safari/iOS timing remain separate verification items.

## First GitHub Actions run

Both synthetic and recording jobs passed: [run 52753867176](https://github.com/physics11688/Otoawane/actions/runs/52753867176).

- FFT spectrum: 1.49–1.59x faster than the previous SIMD pipeline; Reflect-only 1.29–1.32x.
- Synthetic full tuner: 179.95 → 174.02 ms (3.3% reduction).
- Real recordings: 132 files, 1,584 frames, no detection-presence or note mismatches, max 1.16e-12 cents difference. The first forced-all-sizes run was slower (762.98 → 802.73 ms); it included cold plans and can select/evict more sizes than the production path. The revised real test separates coverage from performance: pre-warm, alternate five rounds, and select only the two calibrated hot sizes. Do not interpret the initial cold timing as a speed gain.
