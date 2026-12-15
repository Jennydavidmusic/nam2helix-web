import numpy as np
from scipy import signal
from engine.minimum_phase import estimate_minimum_phase, spectral_error_db
from engine.correction import export
import soundfile as sf

def test_correction():
    rng=np.random.default_rng(42)
    b,a=signal.butter(1,3500,fs=48000)
    x=rng.normal(size=131072)
    y=signal.lfilter(b,a,x)
    fir=estimate_minimum_phase([(x,y)])
    z=rng.normal(size=131072)
    target=signal.lfilter(b,a,z)
    assert spectral_error_db(z,target,fir)<spectral_error_db(z,target,[1.])
    assert len(fir)==2048
    assert np.isfinite(fir).all()

def test_export(tmp_path):
    p=tmp_path/'test.wav'
    fir=np.zeros(2048);fir[0]=.5
    export(p,fir)
    info=sf.info(p)
    assert (info.samplerate,info.channels,info.frames,info.subtype)==(48000,1,2048,'PCM_24')
