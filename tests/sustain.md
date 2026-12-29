# v92 sustain experiment

Compare livePitch to the unchanged v91 baselinePitch on eight profiles with node tests/sustain.cjs. The 8192-sample frames advance 40 ms. Each speed ratio is the median of nine alternating paired measurements in Node. The test rejects any detection/no-detection mismatch or deviation over five cents. This tests agreement, not ground-truth accuracy. The gate only applies to live, full-window analysis. Instrument limits and thresholds are experimental.

For optional isolated-note checks use mono float32 LE at 48000 Hz, e.g. node tests/sustain.cjs alto-sax:sample.raw. Local test inputs from https://github.com/nbrosowsky/tonejs-instruments/tree/master/samples (not redistributed), in order after the synthetic rows: saxophone C4, violin A4, cello C3, contrabass A2, saxophone C5, violin C5, cello G3, contrabass E2. Saxophone type unspecified. These were used during development. Do not treat them as independent validation or as a substitute for recordings of each instrument. No reliable speed gain on these strings. Retest on device before rollout.

```
profile Hz frames changed presenceMismatch over50c maxCents medianSpeedup
alto-sax 44100 71 28 0 0 0.06 1.35
alto-sax 48000 71 29 0 0 0.17 1.83
tenor-sax 44100 71 28 0 0 0.13 1.39
tenor-sax 48000 71 29 0 0 0.20 2.10
baritone-sax 44100 71 31 0 0 0.28 1.79
baritone-sax 48000 71 31 0 0 0.28 1.93
euphonium 44100 71 31 0 0 0.23 1.54
euphonium 48000 71 30 0 0 0.30 1.67
violin 44100 71 28 0 0 0.07 1.75
violin 48000 71 29 0 0 0.14 1.61
viola 44100 71 28 0 0 0.12 1.51
viola 48000 71 29 0 0 0.20 1.85
cello 44100 71 27 0 0 0.20 1.66
cello 48000 71 31 0 0 0.24 1.54
double-bass 44100 71 28 0 0 0.29 1.53
double-bass 48000 71 30 0 0 0.33 1.45
alto-sax 48000 153 50 0 0 0.35 1.44
violin 48000 351 0 0 0 0.00 0.92
cello 48000 75 0 0 0 0.00 1.09
double-bass 48000 300 2 0 0 0.68 0.95
alto-sax 48000 147 56 0 0 0.23 1.57
violin 48000 352 0 0 0 0.00 1.00
cello 48000 70 0 0 0 0.00 0.94
double-bass 48000 342 0 0 0 0.00 0.89
```
