// Owner-private, deterministic preview. No request, send or flag recording.
import { variantsFor, VARIANT_LABEL } from '../public/js/pitch.js';
import { OBJECTIONS, objectionText } from '../public/js/objections.js';
import { pitchMessage } from './pitch.js';
import { followupMessage } from './followup.js';
import { verifiedDemoUrl } from './public-demo-record.js';

export const DRAFT_LABELS = { ...Object.fromEntries(['demo','mix','problem','auto','case','followup'].map(k => [k, VARIANT_LABEL[k]])), ...Object.fromEntries(OBJECTIONS.map(x => ['r_'+x.id,x.label])) };
const keys = new Set(['demo','mix','problem','auto','case','followup']);
export function saveLocalDraft(previous, key, value) {
  if (!keys.has(key) || typeof value !== 'string' || value.length > 12000) throw new Error('Проверьте вариант и длину текста (до 12 000 знаков).');
  const records = {};
  for (const k of keys) if (typeof previous?.[k] === 'string') records[k]=previous[k];
  if (value.trim()) records[key]=value; else delete records[key];
  return records;
}
export function botDraftPack(l,s={}) {
  if (!l || l.blocked || l.source === 'demo') return {};
  const url=verifiedDemoUrl(l.demo);
  // Never send a local/unverified demo URL to the owner via the cloud.
  const source={...l,demo:url?{...l.demo,publishedUrl:url}:l.demo?.slug?{slug:l.demo.slug}:null};
  const out={};
  for (const {id} of variantsFor(s)) out[id]=pitchMessage(source,s,id,url);
  if(l.touches?.length) out.followup=followupMessage(source,s,url);
  for (const {id} of OBJECTIONS) out['r_'+id]=objectionText(id,source,s,url);
  for (const k of keys) if(typeof l.tgDrafts?.[k]==='string' && l.tgDrafts[k].trim()) out[k]=l.tgDrafts[k];
  return out;
}