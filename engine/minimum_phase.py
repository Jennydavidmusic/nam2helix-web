import numpy as np
from scipy import signal, ndimage

def estimate_minimum_phase(pairs, taps=2048, max_db=9):
    """Matched mono recordings at 48 kHz, one pair per drive level."""
    if taps not in (1024,2048) or not pairs:
        raise ValueError("Invalid taps or missing calibration")
    n=8192
    curves=[]; weights=[]
    for x,y in pairs:
        x,y=np.asarray(x,float),np.asarray(y,float)
        if x.ndim!=1 or x.shape!=y.shape or len(x)<n or not np.isfinite(x).all() or not np.isfinite(y).all():
            raise ValueError("Invalid calibration pair")
        _,xx=signal.welch(x,nperseg=n)
        _,yy=signal.welch(y,nperseg=n)
        if min(xx.max(),yy.max())<1e-16:
            raise ValueError("Silent calibration")
        floor=xx.max()*1e-5
        confidence=xx/(xx+floor)
        curves.append(np.clip(10*np.log10((yy+floor)/(xx+floor)),-max_db,max_db))
        weights.append(confidence)
    w=np.asarray(weights)
    db=np.sum(w*np.asarray(curves),axis=0)/np.maximum(w.sum(axis=0),1e-12)
    db*=w.mean(axis=0)
    db=ndimage.gaussian_filter1d(db,3)
    f=np.fft.rfftfreq(n,1/48000)
    db*=np.clip((f-30)/40,0,1)*np.clip((18000-f)/4000,0,1)
    logmag=db*np.log(10)/20
    cep=np.fft.irfft(logmag,n)
    causal=np.zeros(n);causal[0]=cep[0];causal[1:n//2]=2*cep[1:n//2];causal[n//2]=cep[n//2]
    fir=np.fft.irfft(np.exp(np.fft.rfft(causal)),n)[:taps]
    fir[-taps//4:]*=np.linspace(1,0,taps//4)
    return fir

def spectral_error_db(reference,target,fir):
    """Evaluate on held-out matched recordings, excluding startup transient."""
    predicted=signal.lfilter(fir,[1.],reference)
    n=8192
    if len(predicted)<n+len(fir):
        raise ValueError("Validation recording too short")
    f,p=signal.welch(predicted[len(fir):],48000,nperseg=n)
    _,q=signal.welch(np.asarray(target)[len(fir):],48000,nperseg=n)
    floor=max(q.max()*1e-5,1e-20)
    mask=(f>=80)&(f<=8000)&(q>floor)
    if not mask.any(): raise ValueError("No useful validation energy")
    return float(np.sqrt(np.mean((10*np.log10((p[mask]+floor)/(q[mask]+floor)))**2)))
