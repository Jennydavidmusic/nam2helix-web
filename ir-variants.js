// Takes an already extracted 2048-sample IR at 48 kHz.
export function variants(ir){
 if(ir.length!==2048||!Array.from(ir).every(Number.isFinite))throw Error('Invalid extracted IR');
 function shape(low,high){
  let l=0,h=0;const a=1-Math.exp(-2*Math.PI*250/48000),b=1-Math.exp(-2*Math.PI*3000/48000);
  return Float64Array.from(ir,x=>{l+=a*(x-l);h+=b*(x-h);return x+(10**(low/20)-1)*l+(10**(high/20)-1)*(x-h)});
 }
 const result={Fat:shape(2,-2),Classic:Float64Array.from(ir),Sparkle:shape(-1,2)};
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

// Regularized spectral division, zero-padded to avoid short circular convolution.
export function isolateCab(full,amp){
 const N=4096;function fft(re,im,inverse=false){for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}for(let len=2;len<=N;len*=2){for(let i=0;i<N;i+=len)for(let j=0;j<len/2;j++){const a=(inverse?2:-2)*Math.PI*j/len,c=Math.cos(a),s=Math.sin(a),k=i+j,l=k+len/2,u=re[l]*c-im[l]*s,v=re[l]*s+im[l]*c;re[l]=re[k]-u;im[l]=im[k]-v;re[k]+=u;im[k]+=v}}if(inverse)for(let i=0;i<N;i++){re[i]/=N;im[i]/=N}}
 const f=new Float64Array(N),fi=new Float64Array(N),a=new Float64Array(N),ai=new Float64Array(N);f.set(full);a.set(amp);fft(f,fi);fft(a,ai);const power=a.map((x,i)=>x*x+ai[i]*ai[i]),floor=Math.max(...power)*1e-5;if(!(floor>0))throw Error('Silent amp reference');for(let i=0;i<N;i++){const x=f[i],y=fi[i],d=power[i]+floor;f[i]=(x*a[i]+y*ai[i])/d;fi[i]=(y*a[i]-x*ai[i])/d}fft(f,fi,true);const out=f.slice(0,2048);for(let i=1792;i<2048;i++)out[i]*=.5+.5*Math.cos(Math.PI*(i-1792)/255);return out;
}
