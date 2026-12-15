# NAM2Helix Web

Browser-based NAM-to-Helix corrective IR generator. No local installation or per-conversion Helix recordings.

## Requirements
- Import local NAM files and integrate TONE3000 through its documented API, subject to access and licensing.
- Complete Helix LT amplifier catalog, manual selection and automatic matching where references exist.
- Native NAM inference with explicit architecture compatibility checks, including A2 variants where supported.
- Optional cabinet IR, avoiding double cabinet processing.
- Export mono 48 kHz, 24-bit PCM, 2048-sample WAV.
- Recommend amp settings only when supported by reference data.

## DSP
Use repeatable probes at multiple levels; estimate regularized transfer functions against measured Helix references. Validate on held-out signals. Linear IRs cannot reproduce nonlinear distortion or dynamics. Never label unmeasured corrections as calibrated. If no reference exists, report that limitation and do not fabricate a transfer function.

## Architecture
React frontend, Python/FastAPI backend; credentials server-side. Private development repository. Separate deployment from all Jenny & David projects.

## Acceptance
Synthetic DSP tests, NAM inference tests, real Helix reference validation, WAV format checks, API integration tests. No production deployment until these are checked.
