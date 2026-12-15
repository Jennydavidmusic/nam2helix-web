// Takes an already extracted 2048-sample IR at 48 kHz.
export function variants(ir){
 if(ir.length!==2048||!Array.from(ir).every(Number.isFinite))throw Error('Invalid extracted IR');
 function shape(low,high){
  let l=0,h=0;const a=1-Math.exp(-2*Math.PI*250/48000),b=1-Math.exp(-2*Math.PI*3000/48000);
  return Float64Array.from(ir,x=>{l+=a*(x-l);h+=b*(x-h);return x+(10**(low/20)-1)*l+(10**(high/20)-1)*(x-h)});
 }
 const result={FAT:shape(2,-2),CLASSIC:Float64Array.from(ir),SPARKLE:shape(-1,2)};
 const peak=Math.max(...Object.values(result).map(x=>Math.max(...x.map(Math.abs))));
 if(peak<=0)throw Error('Silent IR');
 for(const x of Object.values(result))for(let i=0;i<x.length;i++)x[i]*=0.95/peak;
 return result;
}
export function wav24(ir){
 const n=ir.length*3,buf=new ArrayBuffer(44+n),v=new DataView(buf);
 const tag=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 tag(0,'RIFF');v.setUint32(4,36+n,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,48000,true);v.setUint32(28,144000,true);v.setUint16(32,3,true);v.setUint16(34,24,true);tag(36,'data');v.setUint32(40,n,true);
 ir.forEach((x,i)=>{const q=Math.round(Math.max(-1,Math.min(1,x))*8388607);for(let j=0;j<3;j++)v.setUint8(44+3*i+j,(q>>(8*j))&255)});
 return new Blob([buf],{type:'audio/wav'});
}

