import test from 'node:test';
import assert from 'node:assert/strict';
import {fft,isolateCab,truncateIR,resampleIR} from '../dsp.js';
import {variants,wav24} from '../ir-variants.js';
const convolution=(a,b)=>{
  const out=new Float64Array(a.length+b.length-1);
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[i+j]+=a[i]*b[j];
  return out;
};
test('complex FFT round trip',()=>{
  const re=Float64Array.from([1,2,-3,4,0,1,2,0]), im=new Float64Array(8), original=re.slice();
  fft(re,im);fft(re,im,true);
  for(let i=0;i<8;i++){assert.ok(Math.abs(re[i]-original[i])<1e-10);assert.ok(Math.abs(im[i])<1e-10);}
  assert.throws(()=>fft(new Float64Array(3),new Float64Array(3)));
});
test('Full Rig / Amp Only recovers a known causal cabinet',()=>{
  const amp=Float64Array.from([1,.3,-.12,.04]);
  const cab=Float64Array.from([.4,.2,-.1,.07,.02]);
  const full=convolution(amp,cab);
  const {ir,regularizedFraction}=isolateCab(full,amp,{regularization:1e-9});
  assert.equal(ir.length,2048);assert.equal(regularizedFraction,0);
  cab.forEach((v,i)=>assert.ok(Math.abs(ir[i]-v)<1e-7));
});
test('regularization bounds inversion at spectral nulls',()=>{
  const {ir,regularizedFraction}=isolateCab([1],[1,-1]);
  assert.ok(ir.every(Number.isFinite));assert.ok(regularizedFraction>0);
  assert.throws(()=>isolateCab([1],[0,0]),/Silent/);
  assert.throws(()=>isolateCab([NaN],[1]),/Invalid/);
});
test('cab truncation, rate conversion and three 24-bit WAV variants',async()=>{
  assert.throws(()=>truncateIR([0,0]),/Silent/);
  const ir=truncateIR([.5,.25,-.1]);
  assert.equal(resampleIR(ir,48000).length,2048);
  assert.equal(resampleIR(ir,44100).length,Math.round(2048*48000/44100));
  const shaped=variants(ir);
  assert.deepEqual(Object.keys(shaped),['FAT','CLASSIC','SPARKLE']);
  assert.notDeepEqual(shaped.FAT,shaped.CLASSIC);
  for(const x of Object.values(shaped)){
    const bytes=await wav24(x).arrayBuffer(), v=new DataView(bytes);
    assert.equal(new TextDecoder().decode(bytes.slice(0,4)),'RIFF');
    assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),48000);
    assert.equal(v.getUint16(34,true),24);assert.equal(v.getUint32(40,true),2048*3);
    assert.equal(bytes.byteLength,44+2048*3);
  }
});
