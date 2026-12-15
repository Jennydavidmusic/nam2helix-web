const API = 'https://www.tone3000.com/api/v1';
const CLIENT = 't3k_pub__Blx0PamGN2hiA-p-ptqn8RDzCzRlTvE';
const KEY = 'nam2helix.oauth';
const redirect = () => location.origin + location.pathname;
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2,'0')).join('');
export async function browse(architecture = '2') {
  const verifier = random(), state = random();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...hash)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
  sessionStorage.setItem(KEY, JSON.stringify({verifier,state,architecture}));
  location.assign(API + '/oauth/authorize?' + new URLSearchParams({client_id:CLIENT,redirect_uri:redirect(),response_type:'code',code_challenge:challenge,code_challenge_method:'S256',state,prompt:'select_tone',gears:'amp-cab',format:'nam',architecture,preview:'true'}));
}
async function checked(response) {
  if (!response.ok) throw new Error('TONE3000 HTTP ' + response.status);
  return response;
}
export async function callback() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error') && !p.has('canceled')) return null;
  const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  if (!saved || p.get('state') !== saved.state) throw new Error('Invalid OAuth state');
  sessionStorage.removeItem(KEY);
  history.replaceState(null,'',redirect());
  if (p.has('error')) throw new Error('Authorization failed');
  if (p.get('canceled') === 'true') return null;
  const tokens = await (await checked(await fetch(API+'/oauth/token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code:p.get('code'),code_verifier:saved.verifier,redirect_uri:redirect(),client_id:CLIENT})}))).json();
  const headers = {Authorization:'Bearer '+tokens.access_token};
  const id = p.get('tone_id');
  if (!/^\d+$/.test(id || '')) throw new Error('Missing tone ID');
  const get = async path => (await checked(await fetch(API+path,{headers}))).json();
  const tone = await get('/tones/'+id+'?architecture='+saved.architecture);
  const models = await get('/models?'+new URLSearchParams({tone_id:id,architecture:saved.architecture,page_size:'300'}));
  return {tone,models:models.data,async findReference(model) {
 const makes=Array.isArray(tone.makes)?tone.makes.filter(x=>typeof x==='string'&&x.trim()):[];
 if(!makes.length||!model.id)throw Error('No reliable amplifier identity; import Amp Only manually');
 const res=await (await checked(await fetch(API+'/models/similar',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({model_id:model.id,gear:['amp'],makes,limit:10})}))).json();
 const creator=t=>t.creator?.username||t.user?.username||t.username;
 const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const candidates=(res.data||[]).filter(x=>creator(tone)&&creator(x.tone)===creator(tone)&&x.tone?.makes?.some(m=>makes.includes(m))&&norm(x.model?.name)===norm(model.name)&&x.model?.model_url);
 if(candidates.length!==1)throw Error('No unambiguous Amp Only match; import manually');
 const match=candidates[0];return {file:await downloadModel(match.model),label:match.tone.title+' / '+match.model.name};
 },async importModel(model) {
    if (!models.data.includes(model)) throw new Error('Unknown model');
    return downloadModel(model);
  }};
  async function downloadModel(model){
    const url = new URL(model.model_url);
    if (url.origin !== 'https://www.tone3000.com') throw new Error('Unverified download origin');
    const blob = await (await checked(await fetch(url,{headers}))).blob();
    const data = JSON.parse(await blob.text());
    if (!data.architecture || !Array.isArray(data.weights)) throw new Error('Invalid NAM model');
    return new File([blob],String(model.name || 'capture').replace(/\.nam$/i,'')+'.nam',{type:'application/json'});
  }
}
