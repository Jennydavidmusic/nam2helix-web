"""Render using the official neural-amp-modeler Python package."""
import json
from pathlib import Path
import numpy as np

def render(path, audio, sample_rate=48000):
    from nam.models import init_from_config
    import torch
    config=json.loads(Path(path).read_text())
    declared=config.get("sample_rate")
    if declared is None or declared != sample_rate:
        raise ValueError("NAM sample rate must be explicitly declared and match input")
    x=np.asarray(audio,dtype=np.float32)
    if x.ndim!=1 or not np.isfinite(x).all():
        raise ValueError("Finite mono input required")
    model=init_from_config(config["architecture"],config["config"])
    model.import_weights(config["weights"])
    model.eval()
    with torch.inference_mode():
        y=model(torch.from_numpy(x)[None,:],pad_start=True)
    y=y.detach().cpu().numpy().reshape(-1)
    if len(y)!=len(x) or not np.isfinite(y).all():
        raise ValueError("Unexpected NAM output")
    return y
