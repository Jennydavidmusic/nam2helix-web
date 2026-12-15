# NAM2Helix Studio

A browser-based NAM and cabinet IR extractor for Helix. The interface exports
FAT, CLASSIC and SPARKLE as mono, 48 kHz, 24-bit PCM WAV files, 2048 samples long.
The progress bar remains visible throughout the workflow.

## Capture workflow

| Capture | Processing |
| --- | --- |
| Amp + Cab | Find or import the corresponding Amp Only NAM, then divide Full Rig by Amp Only in the frequency domain. |
| Amp Only | Find or import the corresponding Amp + Cab NAM, then perform the same division. |
| Cab Only | Extract the NAM's small-signal response or decode the supplied WAV directly. No companion is needed. |

TONE3000 selections use the tone's gear type. Local NAM metadata is used when
available, and the capture type can be selected manually. To link a local NAM
to TONE3000, select **Link original TONE3000 tone**, choose its original tone
and model, and the app checks that the inference configuration and weights
match. The local file is temporarily stored in IndexedDB during the redirect
and removed on return. Manual companion import remains available.

By default, matching searches the authenticated user's created, favorited and
downloaded tones and the latest/trending feeds. Each library search is limited
to ten pages of 100 tones. The optional full API search uses the documented
`models/similar` endpoint and requires the appropriate TONE3000 agreement.
The app checks creator, gear and model identity before accepting a companion.
Ambiguous or missing matches require a manual selection. Similarity and names
cannot prove that two captures were made with identical settings.

## DSP limitations

The NAM engine renders positive and negative low-level impulses and subtracts
them to reduce DC. The complex Full Rig / Amp Only division uses a power floor
and a gain limit, with a tapered 2048-sample output. The result is a linear
approximation. Nonlinear distortion, dynamics and differences in capture
settings cannot be recovered as a cabinet IR. NAM captures at 44.1 and 48 kHz
are supported; an unspecified sample rate is assumed to be 48 kHz. WAV input
is decoded at 48 kHz and the first channel is used for stereo files. FAT and
SPARKLE apply gentle tonal shaping to the CLASSIC result. All three share
the same peak normalization. Use a Helix IR block after an amp with its cab
disabled.

## Run locally

Install Python dependencies with `pip install -r requirements.txt`, then run
`uvicorn server:app --host 127.0.0.1 --port 8000` and open
`http://127.0.0.1:8000`. Static hosting also works if it serves the JavaScript
modules with the correct MIME type. Browser Web Audio, AudioWorklet, WebAssembly
and network access to the pinned TONE3000 WASM package are required. OAuth
requires a registered redirect URI and a secure context (HTTPS or localhost).
The browser uses the existing publishable TONE3000 client ID in `tone3000.js`.
No secret key belongs in frontend code.

The Python calibration prototype and reference-bank endpoints remain available
for separate measured Helix experiments. They require real aligned recordings
and are not used by the browser's cabinet extraction.

## Tests

Run `npm test` and `python -m pytest -q`. JavaScript tests cover matching,
API responses with mocked requests, spectral division and WAV output. Python
tests cover the separate calibration prototype.

For an additional real WASM DSP check, supply the official
`neural-amp-modeler-wasm@3.0.7` worklet and binary plus a NAM file you may use.

```sh
node tools/test-wasm.mjs /path/nam-worklet.js /path/nam-engine.wasm /path/model.nam
```

This runs the official worklet processor in Node with simulated 128-frame
blocks. Browser scheduling and live OAuth still require a browser and an
authenticated TONE3000 account.

## References

- [TONE3000 API documentation](https://www.tone3000.com/api)
- [Official API integration guide](https://github.com/tone-3000/api)
- [Official NAM WASM engine](https://github.com/tone-3000/neural-amp-modeler-wasm)
