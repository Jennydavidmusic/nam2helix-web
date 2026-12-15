// Run with the official v3.0.7 worklet, wasm binary and a local NAM fixture:
// node tools/test-wasm.mjs /path/nam-worklet.js /path/nam-engine.wasm /path/model.nam
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {extractIR} from '../extract-ir.js';
import {isolateCab} from '../dsp.js';

const [workletPath,wasmPath,modelPath]=process.argv.slice(2);
if (!workletPath || !wasmPath || !modelPath) {
  console.error('Usage: node tools/test-wasm.mjs worklet.js engine.wasm model.nam');
  process.exit(2);
}
const model=JSON.parse(await readFile(modelPath,'utf8'));
const bytes=await readFile(wasmPath);
let Processor;
globalThis.sampleRate=model.sample_rate || 48000;
globalThis.AudioWorkletProcessor=class {
  constructor() {this.port={postMessage:m=>this.response=m};}
};
globalThis.registerProcessor=(_name,p)=>Processor=p;
await import(pathToFileURL(resolve(workletPath)).href);

class OfflineContext {
  constructor(_channels,length,sr) {
    this.length=length; this.sr=sr; this.destination={};
    globalThis.sampleRate=sr;
  }
  createBuffer(_channels,n) {
    const data=new Float32Array(n);
    return {getChannelData:()=>data};
  }
  createBufferSource() {return {connect(){},start(){}};}
  async startRendering() {
    const output=new Float32Array(this.length),input=this.source.buffer.getChannelData(0);
    for (let i=0;i<output.length;i+=128) {
      const out=new Float32Array(128);
      this.processor.process([[input.subarray(i,i+128)]],[[out]]);
      output.set(out,i);
    }
    return {getChannelData:()=>output};
  }
}
// Execute the real worklet's NAM processor in Node, using Web Audio-sized blocks.
// This checks DSP integration. Browser AudioWorklet scheduling still needs a browser.
const originalSource=OfflineContext.prototype.createBufferSource;
OfflineContext.prototype.createBufferSource=function() {
  const source=originalSource.call(this); this.source=source; return source;
};
globalThis.OfflineAudioContext=OfflineContext;
const engineLoader=async()=>({NamEngine:{attach:async ctx=>{
  const p=new Processor(); ctx.processor=p;
  await p.handleRequest({type:'init',requestId:1,wasmBytes:bytes});
  assert.ok(p.response.ok,p.response.error);
  return {createNode:async()=>({
    async loadModel(json) {
      await p.handleRequest({type:'load-model',requestId:2,json,slimSize:-1});
      assert.ok(p.response.ok,p.response.error);
    },
    connect(){},disconnect(){},port:{close(){}},
    async dispose(){await p.handleRequest({type:'destroy',requestId:3});}
  })};
}}});
const amp=await extractIR(model,{engineLoader});
assert.ok(amp.every(Number.isFinite));
const cab=[.5,.2,-.1,.05],full=new Float64Array(amp.length+cab.length-1);
for (let i=0;i<amp.length;i++) for (let j=0;j<cab.length;j++) full[i+j]+=amp[i]*cab[j];
const {ir,regularizedFraction}=isolateCab(full,amp);
assert.ok(ir.every(Number.isFinite));
console.log(JSON.stringify({architecture:model.architecture,sampleRate:model.sample_rate,
  recoveredFirstSamples:Array.from(ir.slice(0,4)),regularizedFraction},null,2));
