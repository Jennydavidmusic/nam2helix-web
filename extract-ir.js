import {resampleIR,truncateIR} from './dsp.js';

function deadline(promise,label,ms=90000) {
  let timer;
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out.')),ms);});
  return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}

// The official WASM engine runs the NAM in an AudioWorklet. The difference
// between positive and negative probes removes the response's DC component.
export async function extractIR(model, {engineLoader=loadEngine}={}) {
  const sr=model.sample_rate || 48000;
  if (![44100,48000].includes(sr)) throw Error('NAM sample rate must be 44.1 or 48 kHz.');
  const {NamEngine}=await deadline(engineLoader(),'NAM engine download');
  const length=32768, at=8192, amplitude=.01, responseLength=8192;
  async function render(sign) {
    const ctx=new OfflineAudioContext(1,length,sr);
    const engine=await deadline(NamEngine.attach(ctx,{
      assetBaseUrl:'https://cdn.jsdelivr.net/npm/neural-amp-modeler-wasm@3.0.7/dist/engine/'
    }),'NAM engine initialization');
    const node=await deadline(engine.createNode(),'NAM node initialization');
    try {
      await deadline(node.loadModel(JSON.stringify(model)),'NAM loading');
      const buffer=ctx.createBuffer(1,length,sr);
      buffer.getChannelData(0)[at]=sign*amplitude;
      const source=ctx.createBufferSource();
      source.buffer=buffer; source.connect(node); node.connect(ctx.destination); source.start();
      const rendered=await deadline(ctx.startRendering(),'NAM rendering');
      return Float32Array.from(rendered.getChannelData(0).subarray(at,at+responseLength));
    } finally {
      // An offline context has finished rendering. Never wait for a worklet
      // reply after rendering has stopped.
      node.disconnect();
      void node.dispose().catch(()=>{}).finally(()=>node.port?.close());
    }
  }
  const plus=await render(1), minus=await render(-1);
  const impulse=Float64Array.from(plus,(x,i)=>(x-minus[i])/(2*amplitude));
  return resampleIR(impulse,sr);
}
async function loadEngine() {
  // The engine-only entry point avoids importing the React player.
  return import('https://cdn.jsdelivr.net/npm/neural-amp-modeler-wasm@3.0.7/dist/engine/index.js');
}

export async function decodeCab(file) {
  const ctx=new OfflineAudioContext(1,1,48000);
  const audio=await ctx.decodeAudioData(await file.arrayBuffer());
  if (!audio.numberOfChannels) throw Error('Empty cabinet IR');
  // Use the first channel to avoid phase cancellation in stereo files.
  return truncateIR(audio.getChannelData(0));
}
