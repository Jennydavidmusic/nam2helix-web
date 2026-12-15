from pathlib import Path
import soundfile as sf
from .nam_reader import render
from .pipeline import generate

def convert(nam_path, reference_folder, destination, taps=2048):
    folder=Path(reference_folder)
    def load(path):
        x,fs=sf.read(path)
        if fs!=48000 or x.ndim!=1:
            raise ValueError("Calibration must be mono 48 kHz")
        return x
    def pairs(prefix):
        result=[]
        for di in sorted(folder.glob(prefix+"*_di.wav")):
            source=load(di.with_name(di.name.replace("_di.wav","_helix.wav")))
            target=render(nam_path,load(di))
            if len(source)!=len(target):
                raise ValueError("Calibration alignment mismatch")
            result.append((source,target))
        return result
    return generate(pairs("train"),pairs("validation"),destination,taps)
