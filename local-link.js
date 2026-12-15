// Keep a local capture across the TONE3000 OAuth redirect in this browser.
const DB='nam2helix-local-link', STORE='pending', FLAG='nam2helix.link';
function open() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
    req.onerror=()=>reject(req.error); req.onsuccess=()=>resolve(req.result);
  });
}
async function transaction(action) {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite');
    const req=action(tx.objectStore(STORE));
    tx.oncomplete=()=>{db.close();resolve(req.result);};
    tx.onerror=()=>{db.close();reject(tx.error);};
    tx.onabort=()=>{db.close();reject(tx.error || Error('Local storage was interrupted.'));};
  });
}
export async function savePending(file,type) {
  await transaction(store=>store.put({file,type},'capture'));
  sessionStorage.setItem(FLAG,'1');
}
export async function takePending() {
  if (sessionStorage.getItem(FLAG)!=='1') return null;
  sessionStorage.removeItem(FLAG);
  const item=await transaction(store=>store.get('capture'));
  await transaction(store=>store.delete('capture'));
  return item || null;
}
export async function clearPending() {
  sessionStorage.removeItem(FLAG);
  await transaction(store=>store.delete('capture'));
}
// Metadata may be edited locally. Compare the inference configuration and weights.
export function sameNAM(a,b) {
  return a?.architecture===b?.architecture && a?.sample_rate===b?.sample_rate && JSON.stringify(a?.config)===JSON.stringify(b?.config) &&
    JSON.stringify(a?.weights)===JSON.stringify(b?.weights);
}
