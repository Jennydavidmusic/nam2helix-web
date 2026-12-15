from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from pathlib import Path
from tempfile import mkdtemp
from starlette.background import BackgroundTask
import shutil
import soundfile as sf
from engine.pipeline import generate

app=FastAPI(title="NAM2Helix")
ROOT=Path(__file__).resolve().parent
BANK=ROOT/"references"

class Request(BaseModel):
    reference_id:str
    taps:int=2048

@app.get("/")
def home():
    return FileResponse(ROOT/"index.html")

@app.get("/api/references")
def references():
    return sorted(p.name for p in BANK.iterdir() if p.is_dir()) if BANK.exists() else []

def read(path):
    x,fs=sf.read(path)
    if fs!=48000 or x.ndim!=1: raise ValueError("Expected mono 48 kHz")
    return x

@app.post("/api/correction")
def correction(req:Request):
    if req.reference_id not in references():
        raise HTTPException(404,"No calibrated reference available")
    folder=BANK/req.reference_id
    def pairs(kind):
        return [(read(p),read(p.with_name(p.name.replace("_source.wav","_target.wav")))) for p in sorted(folder.glob(kind+"*_source.wav"))]
    tmp=Path(mkdtemp())
    out=tmp/"correction.wav"
    try:
        report=generate(pairs("train"),pairs("validation"),out,req.taps)
    except (ValueError,OSError,RuntimeError) as e:
        shutil.rmtree(tmp)
        raise HTTPException(422,str(e))
    return FileResponse(out,filename="NAM2Helix.wav",media_type="audio/wav",headers={"X-Error-Before":str(report["before_db"]),"X-Error-After":str(report["after_db"])},background=BackgroundTask(shutil.rmtree,tmp))


# Serve only the frontend modules. Reference recordings and server files are private.
FRONTEND_MODULES={"app.js","tone3000.js","capture-types.js","dsp.js",
                  "extract-ir.js","ir-variants.js","local-link.js"}

@app.get("/{module}")
def frontend_module(module:str):
    if module not in FRONTEND_MODULES:
        raise HTTPException(404,"Not found")
    return FileResponse(ROOT/module,media_type="text/javascript")
