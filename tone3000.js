import {captureType, companionType, chooseMatch, possibleTone} from './capture-types.js';

const API='https://www.tone3000.com/api/v1';
const CLIENT='t3k_pub__Blx0PamGN2hiA-p-ptqn8RDzCzRlTvE';
const KEY='nam2helix.oauth';
const redirect=()=>location.origin+location.pathname;
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');

export async function browse(architecture='2') {
  if (!['1','2','custom'].includes(architecture)) throw Error('Unsupported architecture filter');
  const verifier=random(),state=random();
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
  const challenge=btoa(String.fromCharCode(...hash)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
  sessionStorage.setItem(KEY,JSON.stringify({verifier,state,architecture}));
  const params=new URLSearchParams({client_id:CLIENT,redirect_uri:redirect(),response_type:'code',
    code_challenge:challenge,code_challenge_method:'S256',state,prompt:'select_tone',
    gears:'amp_amp-cab_cab',architecture,preview:'true'});
  // Omit format so both NAM and cab IR WAV tones can be selected.
  location.assign(API+'/oauth/authorize?'+params);
}

async function checked(response) {
  if (!response.ok) {
    if (response.status===429) throw Error('TONE3000 rate limit reached. Try again later.');
    if (response.status===403) throw Error('TONE3000 denied access to this resource.');
    throw Error('TONE3000 HTTP '+response.status);
  }
  return response;
}

export function createClient(token, fetcher=fetch) {
  const headers={Authorization:'Bearer '+token};
  const get=async path=>(await checked(await fetcher(API+path,{headers,credentials:'omit'}))).json();
  async function listModels(toneId,architecture) {
    const all=[];
    for (let page=1; page<=100; page++) {
      const params=new URLSearchParams({tone_id:String(toneId),page:String(page),page_size:'300'});
      if (architecture) params.set('architecture',architecture);
      const result=await get('/models?'+params);
      if (!Array.isArray(result.data)) throw Error('Invalid TONE3000 model list');
      all.push(...result.data);
      if (page >= (result.total_pages || 1)) return all;
    }
    throw Error('TONE3000 model list exceeds pagination limit');
  }
  async function download(model,format='nam') {
    const url=new URL(model.model_url);
    if (url.protocol!=='https:' || url.username || url.password) throw Error('Invalid model URL');
    // Signed external URLs do not receive the OAuth bearer token.
    const options={credentials:'omit'};
    if (url.origin===new URL(API).origin) options.headers=headers;
    const blob=await (await checked(await fetcher(url.href,options))).blob();
    const name=String(model.name || 'capture').replace(/\.(nam|wav)$/i,'');
    if (format==='ir') return new File([blob],name+'.wav',{type:'audio/wav'});
    const data=JSON.parse(await blob.text());
    if (!data?.architecture || !Array.isArray(data.weights)) throw Error('Invalid NAM download');
    return new File([blob],name+'.nam',{type:'application/json'});
  }
  async function libraryTones(wanted) {
    const tones=[];
    for (const list of ['created','favorited','downloaded']) {
      for (let page=1;page<=10;page++) {
        const params=new URLSearchParams({gear:wanted,page:String(page),page_size:'100'});
        const result=await get('/tones/'+list+'?'+params);
        if (!Array.isArray(result.data)) throw Error('Invalid TONE3000 library');
        tones.push(...result.data);
        if (page>=(result.total_pages||1)) break;
      }
    }
    for (const list of ['trending','latest']) {
      const result=await get('/tones/'+list+'?'+new URLSearchParams({gear:wanted}));
      if (!Array.isArray(result.data)) throw Error('Invalid TONE3000 feed');
      tones.push(...result.data);
    }
    return tones;
  }
  async function findReference(tone,model,type,architecture,fullAccess=false) {
    const wanted=companionType(type);
    if (!wanted) return null;
    if (!model?.id || !tone?.user?.id) throw Error('Missing TONE3000 capture identity. Import the companion manually.');
    let tones;
    if (fullAccess) {
      // The full API requires the appropriate TONE3000 agreement.
      const res=await (await checked(await fetcher(API+'/models/similar',{
        method:'POST',credentials:'omit',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({model_id:model.id,gear:[wanted],limit:10})
      }))).json();
      if (!Array.isArray(res.data)) throw Error('Invalid TONE3000 similarity response');
      tones=res.data.map(hit=>hit.tone);
    } else {
      tones=await libraryTones(wanted);
    }
    const candidates=[], seen=new Set();
    for (const t of tones) {
      if (!possibleTone(tone,t,wanted) || seen.has(t.id)) continue;
      seen.add(t.id);
      if (seen.size>20) throw Error('Too many possible companions. Import the correct NAM manually.');
      // Inspect every model in a tone to preserve the selected channel or gain setting.
      const models=await listModels(t.id,architecture);
      for (const m of models) candidates.push({tone:t,model:m});
    }
    const match=chooseMatch(tone,model,candidates,wanted);
    return {file:await download(match.model),label:match.tone.title+' / '+match.model.name};
  }
  return {get,listModels,download,findReference};
}

export async function callback() {
  const p=new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error') && !p.has('canceled')) return null;
  const saved=JSON.parse(sessionStorage.getItem(KEY)||'null');
  if (!saved || p.get('state')!==saved.state) throw Error('Invalid OAuth state');
  sessionStorage.removeItem(KEY);
  history.replaceState(null,'',redirect());
  if (p.has('error')) throw Error('Authorization failed');
  if (p.get('canceled')==='true') return null;
  if (!p.get('code') || !/^\d+$/.test(p.get('tone_id')||'')) throw Error('Missing authorization code or tone ID');
  const tokens=await (await checked(await fetch(API+'/oauth/token',{method:'POST',
    body:new URLSearchParams({grant_type:'authorization_code',code:p.get('code'),
      code_verifier:saved.verifier,redirect_uri:redirect(),client_id:CLIENT})}))).json();
  const client=createClient(tokens.access_token);
  const tone=await client.get('/tones/'+p.get('tone_id')+'?'+new URLSearchParams({architecture:saved.architecture}));
  const type=captureType(tone.gear);
  if (!type || !['nam','ir'].includes(tone.format) || (tone.format==='ir' && type!=='cab'))
    throw Error('Select an Amp, Amp + Cab or Cab NAM/IR tone.');
  const models=await client.listModels(tone.id,tone.format==='nam'?saved.architecture:null);
  return {tone,type,models,importModel:model=>client.download(model,tone.format),
    findReference:(model,fullAccess=false)=>client.findReference(tone,model,type,saved.architecture,fullAccess)};
}
