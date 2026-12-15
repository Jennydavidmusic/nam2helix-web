# Helix calibration bank

Each amplifier and settings combination needs a separate reference ID.
Store matched mono 48 kHz recordings of the same DI excitation, without cabinet,
effects, clipping at the interface, or automatic gain changes.

For a selected NAM model, render the original DI through NAM to obtain target
audio; the Helix recording is the source to be corrected.

Use independent train and validation DI recordings, covering clean, moderate
and strong input levels. Record interface gain, amp settings, firmware version,
cabinet state and alignment metadata. Never label an unmeasured amp as calibrated.

Current server prototype accepts paired files named train01_source.wav,
train01_target.wav, validation01_source.wav and validation01_target.wav
inside a reference ID directory. These are intermediate files, not a requirement
for the eventual end-user interface.

No calibrated Helix recordings are bundled yet.
