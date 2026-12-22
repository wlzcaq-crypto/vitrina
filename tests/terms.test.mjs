import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { editionOf, termsReason, termsHtml } from '../public/js/terms.js';

const md = fs.readFileSync(new URL('../public/terms.md', import.meta.url), 'utf8');

test('окно: первый запуск, обновление, новая редакция', () => {
  const ok = { edition: '1', app: '0.5.4', at: 1, data: true };
  assert.equal(termsReason(null, '0.5.4', '1'), 'first');
  assert.equal(termsReason(ok, '0.5.4', '1'), '');
  assert.equal(termsReason(ok, '0.5.5', '1'), 'update');
  assert.equal(termsReason(ok, '0.5.4', '2'), 'text');
  assert.equal(termsReason(ok, '0.5.4', ''), '', 'текст не загрузился: согласие уже есть, не мешаем');
  assert.equal(termsReason({ ...ok, data: false }, '0.5.4', '1'), 'text', 'без согласия на сведения об установке спрашиваем');
});

test('текст: есть редакция и дата, номера пунктов идут подряд', () => {
  assert.match(md, /^Редакция \d+ от \d{2}\.\d{2}\.\d{4}$/m);
  assert.ok(editionOf(md));
  let sec = 0, n = 0;
  for (const l of md.split(/\r?\n/)) {
    const h = l.match(/^## (\d+)\./), p = l.match(/^(\d+)\.(\d+)\. /);
    if (h) { assert.equal(Number(h[1]), ++sec, l); n = 0; }
    if (p) assert.deepEqual([Number(p[1]), Number(p[2])], [sec, ++n], l);
  }
  assert.ok(sec > 10);
});

test('вид: разметка закрыта, ссылки без точки в конце, чужой html не проходит', () => {
  const h = termsHtml(md);
  assert.equal(h.split('<ul>').length, h.split('</ul>').length);
  assert.ok(h.includes('href="https://github.com/wlzcaq-crypto/vitrina"'));
  assert.ok(!/href="[^"]*\."/.test(h));
  assert.equal(termsHtml('<img src=x>'), '<p>&lt;img src=x&gt;</p>');
});
