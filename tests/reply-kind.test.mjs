// Отказ, интерес или «пусть посмотрит человек», когда нейросети нет. Без сети.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isRefusal, plainKind, misread, isAuto } from '../lib/replies.js';

const all = (kind, list) => { for (const t of list) assert.equal(plainKind(t), kind, t); };

test('интерес не принимается за отказ', () => {
  all('yes', ['Мне интересно, расскажите', 'мне интересно', 'Да, интересно, скиньте ссылку', 'Сколько мне это будет стоить', 'Здравствуйте, сколько стоит?', 'Да', 'Хотим', 'Мне нужно подробнее', 'Нет, мне интересно']);
});

test('отказ остаётся отказом', () => {
  const no = ['Не интересно', 'Неинтересно', 'Нам не нужно', 'Спасибо, но нам не нужно', 'Спасибо, не нужен', 'Нет', 'нет.', 'Нет, спасибо', 'Спасибо, нет', 'Не хочу', 'Не хотим', 'Не звоните нам больше', 'Не присылайте', 'У нас уже есть сайт', 'Сайт есть', 'Это спам', 'Удалите мой номер', 'Да нет, не надо', 'Отказываемся', 'not interested'];
  all('no', no);
  for (const t of no) assert.equal(isRefusal(t), true, t);
  all('no', ['отстаньте', 'идите лесом', 'Отвали']);
});

test('спорное не отбрасывается: решает нейросеть, без неё человек', () => {
  const doubt = ['У нас есть сайт, но хотим новый', 'Спамом не занимаетесь?', 'Сами удалите старый?', 'Не звоните, напишите в ватсап', 'Не надо звонить, пришлите на почту', 'Да, спасибо, не нужно'];
  all('other', doubt);
  for (const t of doubt) assert.equal(isRefusal(t), false, t);
  all('other', ['Мне надо подумать', 'Когда будет готово', 'Всегда рады гостям', 'Здравствуйте', 'У нас сайт отвалился']);
});

test('прошлая ошибка узнаётся, а решения нейросети не трогаем', () => {
  assert.equal(misread('Мне интересно, расскажите'), 'yes');
  assert.equal(misread('Мне надо подумать'), 'other');
  for (const t of ['Не интересно', 'Мне не интересно', 'Давайте в другой раз', 'Мне это не нужно', 'Мне надо подумать, но скорее всего не нужно']) assert.equal(misread(t), '', t);
});

test('«мне интересно» внутри заготовки не делает её ответом человека', () => {
  assert.equal(isAuto('Спасибо за обращение! Напишите, что вам нужно и в каком размере интересно, мы скоро ответим'), true);
});

test('старые карточки с этой ошибкой возвращаются из «Отказа»', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-kind-'));
  process.env.VITRINA_DATA_DIR = dir;
  const at = Date.now() - 864e5;
  const card = (id, text, more = {}, reply = {}) => ({ id, name: id, status: 'rejected', statusAt: at, contacts: {}, touches: [{ at: at - 1000, ch: 'tg', auto: true }], reply: { at, ch: 'tg', text, kind: 'no', v: 3, ...reply }, firstReply: { at, ch: 'tg', text, kind: 'no', v: 3 }, ...more });
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries([
    card('a', 'Мне интересно, расскажите', {}, { rude: false }), card('b', 'Не интересно'), card('c', 'Мне интересно', { statusAt: at + 60000 }), card('d', 'Давайте в другой раз'),
  ].map((l) => [l.id, l])), settings: { outreach: { repliesFixedV: 3 } } }));
  const store = await import('../lib/store.js');
  const { fixOldReplies } = await import('../lib/outreach.js');
  assert.equal(fixOldReplies(), 1);
  const a = store.getLead('a');
  assert.deepEqual([a.status, a.reply.kind, a.reply.rude, a.firstReply.kind], ['replied', 'yes', undefined, 'yes']);
  for (const id of ['b', 'c', 'd']) assert.equal(store.getLead(id).status, 'rejected', id);
  assert.equal(fixOldReplies(), 0);
});
