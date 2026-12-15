"""Measure a user-configured Helix Native VST3 preset locally.
Install: pip install pedalboard numpy scipy
Configure and save an amp-only preset in the plugin before measuring.
"""
import argparse, json
from pathlib import Path
import numpy as np
from scipy.signal import chirp
from pedalboard import load_plugin

p=argparse.ArgumentParser()
p.add_argument("plugin")
p.add_argument("model")
p.add_argument("--output",required=True)
p.add_argument("--preset",required=True,help="VST3 preset file")
a=p.parse_args()
sr=48000
plugin=load_plugin(a.plugin)
plugin.load_preset(a.preset)
t=np.arange(sr*8)/sr
x=chirp(t,20,t[-1],20000,method="logarithmic")*0.01
x=x.astype(np.float32)
y=np.asarray(plugin.process(x[None,:],sr,reset=True)).reshape(-1)
if len(y)!=len(x): raise RuntimeError("Unexpected output length; check mono routing")
X=np.fft.rfft(x); Y=np.fft.rfft(y)
H=Y*np.conj(X)/(abs(X)**2+max(abs(X)**2)*1e-8)
freq=np.fft.rfftfreq(len(x),1/sr)
f=np.geomspace(30,18000,512)
db=np.interp(f,freq,20*np.log10(np.maximum(abs(H),1e-9)))
Path(a.output).write_text(json.dumps({"model":a.model,"sample_rate":sr,"input_peak":0.01,"frequency_hz":f.tolist(),"magnitude_db":db.tolist(),"method":"low-level logarithmic sweep","preset":Path(a.preset).name},indent=2))
