"""Estimate a linear correction from aligned, matched amplifier recordings.
Requires calibrated reference data; does not emulate nonlinear NAM dynamics.
"""
import numpy as np
from scipy import signal
import soundfile as sf

def estimate(reference, target, fs=48000, taps=2048, max_db=12):
    x,y = np.asarray(reference,dtype=float),np.asarray(target,dtype=float)
    if fs != 48000 or taps not in (1024,2048):
        raise ValueError("Expected 48 kHz and 1024 or 2048 taps")
    if x.ndim != 1 or x.shape != y.shape or len(x)<8192 or not np.isfinite(x).all() or not np.isfinite(y).all():
        raise ValueError("Matched finite mono signals required")
    if np.std(x)<1e-8 or np.std(y)<1e-8:
        raise ValueError("Silent reference or target")
    nfft=8192
    f,xx=signal.welch(x,fs,nperseg=nfft)
    _,xy=signal.csd(x,y,fs,nperseg=nfft)
    floor=max(xx.max()*1e-5,1e-20)
    h=xy/(xx+floor)
    limit=10**(max_db/20)
    magnitude=np.clip(abs(h),1/limit,limit)
    # Low-confidence bins revert toward unity magnitude and zero phase.
    confidence=xx/(xx+floor)
    h=np.exp(confidence*np.log(magnitude)+1j*confidence*np.angle(h))
    # Causal FIR with explicit delay; window around the centered impulse.
    impulse=np.fft.fftshift(np.fft.irfft(h,nfft))
    start=nfft//2-taps//2
    fir=impulse[start:start+taps]*signal.windows.tukey(taps,.25)
    return fir

def export(path, fir):
    fir=np.asarray(fir,dtype=float)
    if fir.ndim!=1 or len(fir) not in (1024,2048) or not np.isfinite(fir).all():
        raise ValueError("Invalid FIR")
    scale=max(1.,np.max(abs(fir))/.999)
    sf.write(path,fir/scale,48000,subtype="PCM_24")
    return {"normalization_db":float(20*np.log10(scale)), "design_delay_samples":len(fir)//2}
