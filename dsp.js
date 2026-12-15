// Complex FFT and regularized deconvolution at 48 kHz.
export const IR_LENGTH=2048;
export function fft(re,im,inverse=false) {
  const n=re.length;
  if (im.length!==n || n<2 || (n & (n-1))) throw Error('FFT requires equal power-of-two arrays');
  for (let i=1,j=0;i<n;i++) {
    let bit=n>>1;
    for (;j&bit;bit>>=1) j^=bit;
    j^=bit;
    if (i<j) { [re[i],re[j]]=[re[j],re[i]]; [im[i],im[j]]=[im[j],im[i]]; }
  }
  for (let len=2;len<=n;len*=2) {
    for (let j=0;j<len/2;j++) {
      const angle=(inverse?2:-2)*Math.PI*j/len, c=Math.cos(angle), s=Math.sin(angle);
      for (let k=j;k<n;k+=len) {
        const l=k+len/2, u=re[l]*c-im[l]*s, v=re[l]*s+im[l]*c;
        re[l]=re[k]-u; im[l]=im[k]-v; re[k]+=u; im[k]+=v;
      }
    }
  }
  if (inverse) for (let i=0;i<n;i++) {re[i]/=n;im[i]/=n;}
}

function valid(x) {
  if (!x || !x.length || !Array.from(x).every(Number.isFinite)) throw Error('Invalid impulse response');
}
export function truncateIR(input) {
  valid(input);
  const out=new Float64Array(IR_LENGTH);
  out.set(Array.from(input).slice(0,IR_LENGTH));
  for (let i=1792;i<IR_LENGTH;i++) out[i]*=.5+.5*Math.cos(Math.PI*(i-1792)/255);
  if (!out.some(x=>Math.abs(x)>1e-12)) throw Error('Silent impulse response');
  return out;
}

export function isolateCab(full,amp,{regularization=1e-5,maxBoostDb=24}={}) {
  valid(full); valid(amp);
  if (!(regularization>0 && regularization<1) || !(maxBoostDb>0 && maxBoostDb<=60))
    throw Error('Invalid deconvolution settings');
  // Zero padding avoids circular wrap of the measured impulse responses.
  let n=1;
  while (n<2*Math.max(full.length,amp.length,IR_LENGTH)) n*=2;
  const f=new Float64Array(n), fi=new Float64Array(n), a=new Float64Array(n), ai=new Float64Array(n);
  f.set(full); a.set(amp); fft(f,fi); fft(a,ai);
  let peak=0;
  for (let i=0;i<n;i++) peak=Math.max(peak,a[i]*a[i]+ai[i]*ai[i]);
  if (!(peak>1e-20)) throw Error('Silent Amp Only reference');
  const floor=peak*regularization, maxGain=10**(maxBoostDb/20);
  let regularized=0;
  for (let i=0;i<n;i++) {
    const power=a[i]*a[i]+ai[i]*ai[i], denominator=power+floor;
    if (power<floor) regularized++;
    const real=(f[i]*a[i]+fi[i]*ai[i])/denominator;
    const imag=(fi[i]*a[i]-f[i]*ai[i])/denominator;
    // Bound the inverse of the amp response in poorly excited bins.
    const gain=Math.hypot(real,imag), scale=gain>maxGain ? maxGain/gain : 1;
    f[i]=real*scale; fi[i]=imag*scale;
  }
  fft(f,fi,true);
  return {ir:truncateIR(f),regularizedFraction:regularized/n};
}

// Windowed sinc resampling of impulse coefficients. The rate factor
// preserves the approximate transfer gain when the sample rate changes.
export function resampleIR(input,from,to=48000) {
  valid(input);
  if (!(from>0 && to>0 && Number.isFinite(from) && Number.isFinite(to))) throw Error('Invalid sample rate');
  if (from===to) return Float64Array.from(input);
  const ratio=from/to, out=new Float64Array(Math.round(input.length/ratio)), radius=32;
  for (let i=0;i<out.length;i++) {
    const x=i*ratio, center=Math.floor(x);
    let sum=0;
    for (let j=Math.max(0,center-radius+1);j<=Math.min(input.length-1,center+radius);j++) {
      const d=x-j, cutoff=Math.min(1,to/from), z=Math.PI*d*cutoff;
      const sinc=Math.abs(z)<1e-12?1:Math.sin(z)/z;
      const window=.5+.5*Math.cos(Math.PI*d/radius);
      sum+=input[j]*cutoff*sinc*window;
    }
    out[i]=sum*ratio;
  }
  return out;
}
