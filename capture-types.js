// TONE3000 uses amp, amp-cab and cab. Older full-rig metadata is accepted.
export function captureType(value) {
  const s = String(value || '').toLowerCase().trim().replace(/[\s_+]+/g, '-');
  if (['amp-cab','amp-and-cab','full-rig','fullrig'].includes(s)) return 'amp-cab';
  if (['amp','amp-only','amp-head','head','di','direct'].includes(s)) return 'amp';
  if (['cab','cab-only','cabinet','cabinet-only','ir'].includes(s)) return 'cab';
  return null;
}

export const typeLabels = { 'amp-cab':'Amp + Cab', amp:'Amp Only', cab:'Cab Only' };

export function detectType(model, tone) {
  return captureType(tone?.gear) || captureType(model?.metadata?.gear_type);
}

export function companionType(type) {
  if (type === 'amp-cab') return 'amp';
  if (type === 'amp') return 'amp-cab';
  if (type === 'cab') return null;
  throw Error('Choose a capture type first.');
}

const normalize = s => String(s || '').toLowerCase()
  .replace(/amp[\s_+/-]*(?:and[\s_+/-]*)?cab(?:inet)?/g,' ')
  .replace(/full[\s_-]*rig|amp[\s_-]*only|cab[\s_-]*only|no[\s_-]*cab(?:inet)?|without[\s_-]*cab(?:inet)?|with[\s_-]*cab(?:inet)?/g,' ')
  .replace(/\b(?:di|direct|capture|captures|nam|amp|cab|cabinet|head)\b/g,' ')
  .replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');

const generic = new Set(['','default','model','clean','crunch','lead','high gain','low gain','rhythm','channel 1','channel 2']);
function identity(s) { const n=normalize(s); return generic.has(n) ? '' : n; }
function makeNames(tone) {
  return new Set((tone?.makes || []).map(m=>String(typeof m==='string'?m:m?.name || '').trim().toLowerCase()).filter(m=>m && m!=='t3k-null'));
}

export function possibleTone(source,t,wanted) {
  if (!t || t.gear!==wanted || t.format!=='nam' || t.id===source?.id ||
      !source?.user?.id || t.user?.id!==source.user.id) return false;
  const makes=makeNames(source), other=makeNames(t);
  return (!!identity(source.title) && identity(source.title)===identity(t.title)) ||
    [...makes].some(x=>other.has(x));
}

// Similarity alone cannot establish that two captures share an amplifier.
export function matchEvidence(sourceTone, sourceModel, candidate, wanted) {
  const t=candidate?.tone, m=candidate?.model;
  if (!t || !m?.id || !m.model_url || t.gear !== wanted || t.format !== 'nam' || t.id===sourceTone?.id) return 0;
  if (!sourceTone?.user?.id || t.user?.id !== sourceTone.user.id) return 0;
  const makes=makeNames(sourceTone), other=makeNames(t);
  const sameMake=[...makes].some(x=>other.has(x));
  const title=identity(sourceTone.title), otherTitle=identity(t.title);
  const sameTitle=!!title && title===otherTitle;
  const name=identity(sourceModel?.name), otherName=identity(m.name);
  const sameModel=!!name && name===otherName;
  if (name && otherName && !sameModel) return 0;
  if (!sameTitle && !(sameMake && sameModel)) return 0;
  return (sameTitle ? 4 : 0) + (sameMake ? 2 : 0) + (sameModel ? 4 : 0);
}

export function chooseMatch(sourceTone, sourceModel, candidates, wanted) {
  const ranked=candidates.map(c=>({c,score:matchEvidence(sourceTone,sourceModel,c,wanted)}))
    .filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
  if (!ranked.length) throw Error('No matching companion found. Import the corresponding NAM manually.');
  if (ranked[1] && ranked[0].score===ranked[1].score)
    throw Error('Several matching companions found. Import the correct NAM manually.');
  return ranked[0].c;
}
