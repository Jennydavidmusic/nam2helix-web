import test from 'node:test';
import assert from 'node:assert/strict';
import {captureType,detectType,companionType,chooseMatch,matchEvidence} from '../capture-types.js';
import {createClient} from '../tone3000.js';
import {sameNAM} from '../local-link.js';

const tone=(id,gear,title='Marshall JCM800')=>({id,gear,title,format:'nam',
  user:{id:42},makes:[{id:7,name:'Marshall'}]});
const model=(id,name='JCM800 clean')=>({id,name,model_url:'https://www.tone3000.com/api/v1/models/'+id});
const full=tone(1,'amp-cab','Marshall JCM800 Full Rig');
const amp=tone(2,'amp','Marshall JCM800 Amp Only');

test('classifies the three types and their companions',()=>{
  assert.equal(captureType('Amp + Cab'),'amp-cab');
  assert.equal(captureType('full-rig'),'amp-cab');
  assert.equal(captureType('Amp Only'),'amp');
  assert.equal(captureType('Cab Only'),'cab');
  assert.equal(detectType({metadata:{gear_type:'amp'}},{gear:'cab'}),'cab');
  assert.deepEqual(['amp-cab','amp','cab'].map(companionType),['amp','amp-cab',null]);
  assert.throws(()=>companionType(null));
});
test('matches identity and channel in either direction, rejects ambiguity',()=>{
  const candidate={tone:amp,model:model(2)};
  assert.equal(chooseMatch(full,model(1),[candidate],'amp'),candidate);
  assert.equal(chooseMatch(amp,model(2),[{tone:full,model:model(1)}],'amp-cab').tone,full);
  assert.equal(matchEvidence(full,model(1),{tone:{...amp,user:{id:99}},model:model(2)},'amp'),0);
  assert.equal(matchEvidence(full,model(1),{tone:amp,model:model(3,'JCM800 lead')},'amp'),0);
  assert.throws(()=>chooseMatch(full,model(1),[candidate,{...candidate,model:model(4)}],'amp'),/Several/);
  assert.throws(()=>chooseMatch(full,model(1),[],'amp'),/No matching/);
});
test('API follows pagination and searches the opposite gear',async()=>{
  for (const [source,wanted,target] of [[full,'amp',amp],[amp,'amp-cab',full]]) {
    const calls=[];
    const fetcher=async(url,options={})=>{
      calls.push({url,options});
      if (url.endsWith('/models/similar')) {
        const body=JSON.parse(options.body);
        assert.deepEqual(body.gear,[wanted]); assert.equal(body.model_id,1);
        return Response.json({data:[{tone:target,model:model(2),similarity:.94}]});
      }
      if (url.includes('/models?')) {
        const page=new URL(url).searchParams.get('page');
        return Response.json({data:page==='1'?[model(3,'JCM800 lead')]:[model(2)],total_pages:2});
      }
      return Response.json({architecture:'WaveNet',config:{},weights:[1]});
    };
    const result=await createClient('token',fetcher).findReference(source,model(1),source.gear,'2',true);
    assert.match(result.label,/JCM800 clean/);
    assert.equal(JSON.parse(await result.file.text()).weights[0],1);
    assert.equal(calls.length,4);
  }
});
test('cab needs no search and bearer is never sent to external URLs',async()=>{
  const calls=[];
  const client=createClient('secret',async(url,options)=>{
    calls.push({url,options});return Response.json({architecture:'WaveNet',weights:[1]});
  });
  assert.equal(await client.findReference({gear:'cab'},model(1),'cab','2'),null);
  await client.download({...model(1),model_url:'https://storage.example/model.nam'});
  assert.equal(calls[0].options.headers,undefined);
  await assert.rejects(client.download({...model(1),model_url:'http://storage.example/model.nam'}));
});
test('local link compares inference data and ignores metadata',()=>{
  const a={architecture:'WaveNet',config:{a:1},weights:[1,2],metadata:{name:'A'}};
  assert.ok(sameNAM(a,{...a,metadata:{name:'B'}}));
  assert.ok(!sameNAM(a,{...a,weights:[2,1]}));
});
test('default matching searches bounded libraries without full API access',async()=>{
  const paths=[];
  const fetcher=async(url)=>{
    paths.push(url);
    if (url.includes('/tones/favorited?')) return Response.json({data:[amp],total_pages:1});
    if (url.includes('/tones/')) return Response.json({data:[],total_pages:1});
    if (url.includes('/models?')) return Response.json({data:[model(2)],total_pages:1});
    return Response.json({architecture:'WaveNet',config:{},weights:[1]});
  };
  const found=await createClient('token',fetcher).findReference(full,model(1),'amp-cab','2');
  assert.match(found.label,/JCM800 clean/);
  assert.ok(paths.some(p=>p.includes('/tones/favorited?')));
  assert.ok(!paths.some(p=>p.includes('/models/similar')));
});
