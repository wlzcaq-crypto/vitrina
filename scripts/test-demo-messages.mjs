// Run with node scripts/test-demo-messages.mjs. No database or external requests.
import assert from 'node:assert/strict';
import { explainDemo } from '../public/js/pitch.js';
import { OBJECTIONS, objectionText } from '../public/js/objections.js';
import { templateMessage, writeMessage } from '../lib/ai.js';
import { followupMessage } from '../lib/followup.js';

const url = 'https://example.invalid/demo?a=123&b=42#x';
const base = { name: 'Тест', kind: 'cafe', contacts: {}, presence: 'phone', draft: 'Личный текст' };
let count = 0;
function check(text, note, link) {
  assert.equal(text.split('Это демо-шаблон').length - 1, Number(note), text);
  assert.equal(text.split(url).length - 1, Number(link), text);
  if (note) assert.equal(explainDemo(text), text);
  count++;
}

let response;
globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{message: { content: response }}] }) });
for (const shortMsg of [false, true]) for (const linkFirst of [true, false]) {
  const s = { shortMsg, linkFirst, caseWork: 'меню для кафе', deepseekKey: 'fixture' };
  for (const type of ['none', 'local', 'published']) {
    const demo = type !== 'none';
    const link = type === 'published' ? url : '';
    const l = Object.freeze({ ...base, demo: demo ? { slug: 'test', publishedUrl: link } : undefined });
    for (const mode of ['demo','mix','warm','direct','problem','auto','case','short']) {
      const shown = demo && ['demo','mix','warm','direct'].includes(mode);
      const text = templateMessage(l,s,mode,link);
      check(text,shown,shown && linkFirst && !!link);
      if (!demo) assert.doesNotMatch(text,/демо|скрин/i);
      response = shown ? 'Здравствуйте! Сделал демо-сайт. Скинуть посмотреть?' : 'Здравствуйте! Обсудим идею?';
      const out = await writeMessage(l,s,mode,link);
      assert(out.ai);
      check(out.text,shown,shown && linkFirst && !!link);
      response = 'Сделал демо-сайт. https://incorrect.invalid/';
      assert.equal((await writeMessage(l,s,mode,link)).text,text);
    }
    check(followupMessage(l,s,link,3),!!link,!!link);
    check(followupMessage(l,s,link,2),false,false);
    for (const {id} of OBJECTIONS) {
      const text = objectionText(id,l,s,link);
      if (!demo) assert.doesNotMatch(text,/демо|скрин|черновик/i);
      const hasLink = !!link && ['yes','portfolio','who','have','noneed','busy','nosite',...(shortMsg?[]:['think'])].includes(id);
      check(text,hasLink || (id==='yes' && demo),hasLink);
    }
    assert.equal(l.draft,base.draft);
  }
}
console.log(count, 'message checks OK');
