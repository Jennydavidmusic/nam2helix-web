import {browse,callback} from './tone3000.js';
import {captureType,detectType,companionType,typeLabels} from './capture-types.js';
import {isolateCab} from './dsp.js';
import {variants,wav24} from './ir-variants.js';
import {extractIR,decodeCab} from './extract-ir.js';
import {savePending,takePending,clearPending,sameNAM} from './local-link.js';

const $=id=>document.getElementById(id);
let capture=null, type=null, remote=null, companion=null, revision=0, busy=false, urls=[];
function clearDownloads() {
  urls.forEach(URL.revokeObjectURL); urls=[]; $('downloads').replaceChildren();
}
function progress(value,message) {
  $('generationBar').value=value; $('generationStage').textContent=message;
}
function refresh() {
  $('generate').disabled=busy || !capture || !type || (type!=='cab' && !$('amp').value.trim());
  $('referenceButton').hidden=!capture || !type || type==='cab';
  $('referenceButton').disabled=busy;
  const linkVisible=!!capture && !remote && !!type && type!=='cab';
  $('linkButton').hidden=!linkVisible; $('linkHelp').hidden=!linkVisible;
  $('linkButton').disabled=busy;
  $('fullAccessLabel').hidden=!remote || !type || type==='cab';
  $('captureType').disabled=!!remote || busy;
}
function resetResult() {
  revision++; companion=null; clearDownloads();
  $('exportStatus').textContent='Ready when the capture and settings are selected.';
  progress(0,'Ready — select a capture and generate your IRs');
}
function updateType(next) {
  type=next; $('captureType').value=next||'';
  resetResult();
  $('referenceStatus').textContent=type==='cab' ? 'Cab Only: no companion needed.' :
    type ? (remote?'TONE3000 will search for the matching ':'Import the matching ')+typeLabels[companionType(type)]+'.' :
      'Choose the capture type.';
  refresh();
}
function validateNAM(n) {
  if (!n || typeof n.architecture!=='string' || !Array.isArray(n.weights) ||
      !n.weights.every(Number.isFinite) || (!n.weights.length && n.architecture!=='SlimmableContainer'))
    throw Error('Invalid or unsupported NAM file.');
  return n;
}
async function loadFile(file,source=null,model=null) {
  const v=++revision; capture=null; remote=null; companion=null; type=null;
  $('captureType').value=''; clearDownloads(); refresh();
  try {
    if (!file || file.size>25000000) throw Error('Missing file or file exceeds 25 MB.');
    const wav=/\.wav$/i.test(file.name);
    const data=wav ? file : validateNAM(JSON.parse(await file.text()));
    if (v!==revision) return;
    capture=data; remote=source?{source,model}:null;
    const detected=wav?'cab':detectType(data,source?.tone);
    $('meta').textContent=['✓ '+file.name, 'Type: '+(typeLabels[detected]||'Choose below'),
      wav?'Cabinet WAV':'Architecture: '+data.architecture,
      !wav && data.sample_rate?'Sample rate: '+data.sample_rate+' Hz':null].filter(Boolean).join('\n');
    if (source) $('status').textContent='Imported from TONE3000 · '+source.tone.title;
    else $('status').textContent='Local capture loaded.';
    updateType(detected);
  } catch(e) {
    if (v!==revision) return;
    $('meta').textContent='Unable to load capture: '+e.message;
    $('status').textContent='Import failed.'; refresh();
  }
}
$('local').onclick=()=>$('nam').click();
$('nam').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f){$('status').textContent='Checking capture…';await loadFile(f);}};
$('captureType').onchange=()=>{
  const selected=captureType($('captureType').value);
  if (capture instanceof Blob && selected!=='cab') { $('captureType').value='cab'; return; }
  updateType(selected);
};
$('amp').oninput=()=>{clearDownloads();refresh();};
$('referenceButton').onclick=()=>$('referenceFile').click();
$('referenceFile').onchange=async e=>{
  const f=e.target.files[0], v=revision; e.target.value=''; if (!f) return;
  try {
    if (f.size>25000000) throw Error('Companion exceeds 25 MB.');
    const n=validateNAM(JSON.parse(await f.text()));
    const found=captureType(n.metadata?.gear_type);
    if (found && found!==companionType(type)) throw Error('Companion has the wrong capture type.');
    if (v!==revision) return;
    companion={data:n,label:f.name}; clearDownloads();
    $('referenceStatus').textContent='Manual '+typeLabels[companionType(type)]+': '+f.name;
  } catch(err) { $('referenceStatus').textContent=err.message; }
};
$('generate').onclick=async()=>{
  if (busy || !capture || !type) return;
  busy=true; refresh(); clearDownloads();
  const v=revision, model=capture, mode=type, selectedAmp=$('amp').value.trim(), source=remote;
  const check=()=>{if(v!==revision || selectedAmp!==$('amp').value.trim()) throw Error('Selection changed. Generate again.');};
  try {
    let ir, regularized;
    if (mode==='cab') {
      progress(15,'Extracting the cabinet response…');
      ir=model instanceof Blob ? await decodeCab(model) : await extractIR(model);
    } else {
      let ref=companion;
      if (!ref && source) {
        progress(10,'Finding the matching '+typeLabels[companionType(mode)]+' on TONE3000…');
        const found=await source.source.findReference(source.model,$('fullAccess').checked);
        check();
        if (found) {
          ref={data:validateNAM(JSON.parse(await found.file.text())),label:found.label};
          companion=ref;
          $('referenceStatus').textContent='Automatic companion: '+ref.label;
        }
      }
      if (!ref) throw Error('Import the matching '+typeLabels[companionType(mode)]+' NAM.');
      progress(35,'Extracting Full Rig and Amp Only responses…');
      const full=await extractIR(mode==='amp-cab'?model:ref.data);
      check();
      const amp=await extractIR(mode==='amp'?model:ref.data);
      check(); progress(75,'Dividing Full Rig by Amp Only with regularization…');
      const result=isolateCab(full,amp); ir=result.ir; regularized=result.regularizedFraction;
    }
    check(); progress(90,'Creating FAT, CLASSIC and SPARKLE…');
    for (const [name,data] of Object.entries(variants(ir))) {
      const url=URL.createObjectURL(wav24(data)); urls.push(url);
      const a=document.createElement('a'); a.className='button'; a.href=url;
      a.download='NAM_'+(selectedAmp||'Cab').replace(/[^a-z0-9]+/gi,'_')+'_'+name+'_2048.wav';
      a.textContent='Download '+name; $('downloads').append(a,document.createTextNode(' '));
    }
    progress(100,'Complete — three IRs ready');
    $('exportStatus').textContent='Your three IRs are ready.'+
      (regularized>0.1?' Some frequency bins required strong regularization; check the result by ear.':'');
  } catch(e) {
    clearDownloads(); progress(0,'Generation failed — check the capture and companion.');
    $('exportStatus').textContent='Generation failed: '+e.message;
  } finally {busy=false;refresh();}
};
$('linkButton').onclick=async()=>{
  try {
    await savePending(new File([JSON.stringify(capture)],'local.nam',{type:'application/json'}),type);
    await browse($('architecture').value);
  } catch(e) { $('status').textContent='Unable to link: '+e.message; }
};
$('browse').onclick=async()=>{
  try { await clearPending(); } catch { /* IndexedDB is optional for normal browsing. */ }
  browse($('architecture').value).catch(e=>$('status').textContent=e.message);
};
try {
  let pending=null;
  try { pending=await takePending(); } catch(e) { $('status').textContent='Local link storage unavailable: '+e.message; }
  const result=await callback();
  const localModel=pending ? validateNAM(JSON.parse(await pending.file.text())) : null;
  if (result) {
    $('status').textContent='Choose a TONE3000 model.';
    const select=$('models'); select.replaceChildren(new Option('Choose a model…',''));
    result.models.forEach((m,i)=>select.add(new Option(m.name||'Model '+(i+1),String(i))));
    select.hidden=false;
    const load=async()=>{
      if (select.value==='') return;
      const m=result.models[Number(select.value)]; select.disabled=true;
      $('status').textContent='Downloading capture…';
      try {
        const file=await result.importModel(m);
        if (localModel) {
          const downloaded=validateNAM(JSON.parse(await file.text()));
          if (!sameNAM(localModel,downloaded)) {
            $('status').textContent='This model differs from the local NAM. Choose its original model.';
            return;
          }
          if (pending.type!==result.type) throw Error('The local capture type differs from the TONE3000 tone.');
        }
        await loadFile(file,result,m);
      }
      catch(e) {$('status').textContent=e.message;}
      finally {select.disabled=false;}
    };
    select.onchange=load;
    if (result.models.length===1) {select.value='0'; await load();}
  }
} catch(e) {$('status').textContent=e.message;}
refresh();
