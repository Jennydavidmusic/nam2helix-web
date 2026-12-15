"""V1 approximation, not a measured Helix correction or legacy reproduction."""
import numpy as np
from .nam_reader import render
from .minimum_phase import estimate_minimum_phase
from .correction import export

def extract(target_nam, destination, reference_nam=None, input_db=-18, reference_input_db=None):
    rng=np.random.default_rng(20261215)
    pairs=[]
    for offset in (-6,0,6):
        x=rng.normal(size=131072)
        x=x/np.max(np.abs(x))*10**((input_db+offset)/20)
        target=render(target_nam,x)
        source=x if reference_nam is None else render(reference_nam,x*10**(((input_db if reference_input_db is None else reference_input_db)-input_db)/20))
        # Match RMS to estimate spectral color rather than absolute gain.
        rms=lambda a: np.sqrt(np.mean(a*a))
        if min(rms(source),rms(target))<1e-10:
            raise ValueError("Silent NAM response")
        target=target*rms(source)/rms(target)
        pairs.append((source,target))
    fir=estimate_minimum_phase(pairs,taps=2048,max_db=12)
    export(destination,fir)
    return {"mode":"NAM spectral approximation" if reference_nam is None else "NAM-to-NAM spectral approximation","helix_calibrated":False,"legacy_identical":False}
