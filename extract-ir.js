import {NamEngine} from 'https://cdn.jsdelivr.net/npm/neural-amp-modeler-wasm@3.0.7/+esm';
export async function extractIR(model){
 const sr=model.sample_rate||48000;
 if(sr!==48000)throw Error('This version requires a 48 kHz NAM capture.');
 const n=16384,at=8192,amp=0.01;
 async function render(sign){
  const ctx=new OfflineAudioContext(1,n,sr);
  const engine=await NamEngine.attach(ctx);
  const node=await engine.createNode();
  await node.loadModel(JSON.stringify(model),{slimSize:1});
  const buffer=ctx.createBuffer(1,n,sr);buffer.getChannelData(0)[at]=sign*amp;
  const source=ctx.createBufferSource();source.buffer=buffer;source.connect(node);node.connect(ctx.destination);source.start();
  try{return (await ctx.startRendering()).getChannelData(0)}finally{node.dispose()}
 }
 const plus=await render(1),minus=await render(-1);
 const ir=Float64Array.from({length:2048},(_,i)=>(plus[at+i]-minus[at+i])/(2*amp));
 for(let i=1792;i<2048;i++)ir[i]*=0.5+0.5*Math.cos(Math.PI*(i-1792)/255);
 if(!ir.every(Number.isFinite)||Math.max(...ir.map(Math.abs))<1e-8)throw Error('No valid NAM response');
 return ir;
}
