import numpy as np
from .minimum_phase import estimate_minimum_phase, spectral_error_db
from .correction import export

def generate(calibration, validation, destination, taps=2048):
    if not calibration or not validation:
        raise ValueError("Independent calibration and validation recordings required")
    def score(fir):
        return float(np.mean([spectral_error_db(x,y,fir) for x,y in validation]))
    baseline=np.zeros(taps);baseline[0]=1
    before=score(baseline)
    candidates=[]
    for limit in (3,6,9,12):
        fir=estimate_minimum_phase(calibration,taps=taps,max_db=limit)
        candidates.append((score(fir),limit,fir))
    after,limit,fir=min(candidates,key=lambda item:item[0])
    if after>=before:
        raise ValueError("Correction did not improve held-out spectral error")
    metadata=export(destination,fir)
    metadata.pop("design_delay_samples",None)
    return dict(metadata,before_db=before,after_db=after,max_correction_db=limit,taps=taps,sample_rate=48000)
