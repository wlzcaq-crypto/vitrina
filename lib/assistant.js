// Чат-помощник в углу программы: переписка с выбранной нейросетью (aiprov.js, карточка «Нейросеть»).
// Помощник видит всю базу кратко и открытое заведение целиком: данные, сайт, слабые места из отзывов,
// статус, касания, заметки, демо, сделку. Ключи и пароли в нейросеть не уходят.
import * as store from './store.js';
import { chat, hasAi, aiConfig } from './aiprov.js';
import { STATUSES, KIND_LABEL } from './taxonomy.js';
import { problemsOf } from './pitch.js';
import { hostOf, PRESENCE_LABEL } from './analyze.js';
import { competitors } from './market.js';

const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s.name]));
const PRESENCE = PRESENCE_LABEL;
const TOUCH = { first: 'первое сообщение', follow: 'повторное' };
const day = (t) => (t ? new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/ г\.$/, '') : null);
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
const clean = (o) => {
  // убираем пустое, чтобы не тратить токены
  if (Array.isArray(o)) { const a = o.map(clean).filter((v) => v !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const r = {};
    for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined) r[k] = c; }
    return Object.keys(r).length ? r : undefined;
  }
  return o === null || o === '' || o === false || Number.isNaN(o) ? undefined : o;
};

const CONTACT_KEYS = ['phone', 'phones', 'website', 'whatsapp', 'telegram', 'instagram', 'vk', 'max', 'email'];
function contactsOf(l) {
  const c = l.contacts || {};
  const out = {};
  for (const k of CONTACT_KEYS) {
    const v = c[k];
    if (Array.isArray(v) ? v.length : v) out[k] = Array.isArray(v) ? v.slice(0, 4).join(', ') : cut(v, 160);
  }
  return out;
}

// Одна строка на заведение для обзора всей базы
function briefLine(l0, decorate) {
  const l = decorate ? decorate(l0) : l0;
  const c = l.contacts || {};
  const bits = [
    l.name,
    KIND_LABEL[l.kind] || l.kind,
    l.city,
    STATUS[l.status] || l.status,
    l.rating ? `★${l.rating}${l.reviews ? ` (${l.reviews})` : ''}` : '',
    PRESENCE[l.presence] || l.presence || '',
    hostOf(c.website || '') || '',
    l.demo?.publishedUrl ? 'демо опубликовано' : l.demo?.config ? 'демо есть' : '',
    l.deal?.price ? `сделка ${l.deal.price} ₽` : '',
    l.followupAt && l.followupAt <= Date.now() ? 'пора написать ещё раз' : '',
    l.notes ? `заметка: ${cut(l.notes, 60)}` : '',
  ].filter(Boolean);
  return `- [${l.id}] ${bits.join(' · ')}`;
}

// Тексты демо-сайта (без картинок и служебных полей), коротко
function demoTexts(cfg) {
  if (!cfg || typeof cfg !== 'object') return undefined;
  const out = [];
  const walk = (v, key, depth) => {
    if (out.join(' ').length > 2500 || depth > 5) return;
    if (typeof v === 'string') {
      if (/^(https?:|data:|#[0-9a-f]{3,8}$|\/)/i.test(v) || /photo|image|img|icon|color|font|palette|theme|style|url|href|id$/i.test(key || '')) return;
      if (v.trim().length > 2) out.push(cut(v, 200));
    } else if (Array.isArray(v)) v.slice(0, 20).forEach((x) => walk(x, key, depth + 1));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
  };
  walk(cfg, '', 0);
  return out.length ? cut(out.join(' | '), 2500) : undefined;
}

// Всё, что известно о заведении, для подробного разговора
function fullLead(l, decorate) {
  const d = decorate ? decorate(l) : l;
  let rivals = (l.rivals || []).slice(0, 4).map((r) => cut(`${r.name}${r.site ? ' (сайт ' + hostOf(r.site) + ')' : ''}${r.rating ? ' ★' + r.rating : ''}`, 120));
  if (!rivals.length) {
    try { rivals = competitors(l, { extra: store.allLeads(), limit: 4 }).map((r) => cut(`${r.name}${r.rating ? ' ★' + r.rating : ''}${r.dist ? ', ' + Math.round(r.dist) + ' м' : ''}${r.site ? ', сайт ' + hostOf(r.site) : ''}`, 120)); } catch { /* нет точки на карте */ }
  }
  return clean({
    id: l.id,
    название: l.name,
    тип: KIND_LABEL[l.kind] || l.kind,
    рубрики: (l.rubrics || []).slice(0, 8),
    город: l.city,
    адрес: l.address,
    рейтинг: l.rating,
    отзывов: l.reviews,
    сеть: l.chain ? (typeof l.chain === 'string' ? l.chain : 'да') : undefined,
    филиалов: l.branchCount > 1 ? l.branchCount : undefined,
    описание: cut(l.description, 600),
    часы: cut(l.hours, 200),
    особенности: (l.features || []).slice(0, 15).map((x) => cut(typeof x === 'string' ? x : x?.name || x?.title || JSON.stringify(x), 80)),
    услуги_и_цены: (l.goods || []).slice(0, 40).map((g) => cut(typeof g === 'string' ? g : [g.name || g.title, g.price].filter(Boolean).join(' — '), 100)),
    мастера: (l.staff || []).map((x) => [x.name, x.role].filter(Boolean).join(', ')),
    онлайн_запись: l.booking ? (l.booking.via && l.booking.via !== 'other' ? `есть (${l.booking.via})` : 'есть') : 'нет',
    контакты: contactsOf(l),
    что_в_интернете: PRESENCE[d.presence] || d.presence,
    сайт: l.site ? clean({ адрес: hostOf(l.contacts?.website || '') || undefined, состояние: l.site.status, проблемы: (l.site.issues || []).slice(0, 10).map((i) => cut(typeof i === 'string' ? i : i.t || i.text, 160)) }) : undefined,
    на_телефоне: l.mobile && typeof l.mobile === 'object' ? clean({ состояние: l.mobile.status, проблемы: (l.mobile.issues || []).slice(0, 8).map((i) => cut(`${i.t}${i.why ? ' (' + i.why + ')' : ''}`, 200)) }) : undefined,
    проблемы_для_сообщения: problemsOf(d).slice(0, 6).map((p) => `${p.what}; из-за этого ${p.then}${p.fix ? '; решение: ' + p.fix : ''}`),
    слабые_места_из_отзывов: (l.weak || []).slice(0, 6).map((w) => cut(`${w.label || w.id}${w.count ? ` (${w.count} отзывов)` : ''}${w.quote ? `: «${w.quote}»` : ''}`, 220)),
    конкуренты_рядом: rivals,
    потенциал: d.potential,
    статус: STATUS[l.status] || l.status,
    статус_с: day(l.statusAt),
    в_базе_с: day(l.createdAt),
    заметки: cut(l.notes, 1500),
    касания: (l.touches || []).slice(-10).map((t) => cut(`${day(t.at) || ''}: ${TOUCH[t.kind] || t.kind || 'сообщение'}${t.variant ? ', подход ' + t.variant : ''}${t.via ? ', через ' + t.via : ''}`, 200)),
    напомнить: d.followupAt ? day(d.followupAt) : undefined,
    демо: l.demo ? clean({ сделано: day(l.demo.savedAt), опубликовано: l.demo.publishedUrl, тексты_сайта: demoTexts(l.demo.config) }) : undefined,
    открывали_демо: l.demo?.opens,
    заявки_с_демо: (l.inquiries || []).slice(-5).map((q) => cut(`${day(q.at) || ''} ${Object.values(q.f || {}).join(', ')} ${q.text || ''}`, 300)),
    сделка: l.deal ? clean({ цена: l.deal.price, предоплата_проц: l.deal.prepay, срок_дней: l.deal.days, абонплата: l.deal.support, оплачено: (l.deal.payments || []).reduce((a, p) => a + (p.amount || 0), 0) || undefined }) : undefined,
    в_чёрном_списке: l.blocked,
  });
}

// Заведения, названные в вопросе: целиком или по характерному слову из названия («Зерно», «в Чубе»)
const GENERIC = new Set('барбершоп барбершопа салон салона студия студии кофейня кофейни кафе ресторан бар пекарня пекарни фитнес клуб центр школа магазин сервис автосервис мастерская маникюр маникюра красоты красота beauty studio salon barber cafe coffee shop club'.split(' '));
const words = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9]+/g) || [];
function mentioned(text, all, skip) {
  const q = String(text || '').toLowerCase().replace(/ё/g, 'е');
  if (q.length < 3) return [];
  const qw = words(q);
  const score = (l) => {
    const name = String(l.name || '').toLowerCase().replace(/ё/g, 'е');
    if (name.length >= 3 && q.includes(name)) return 3;
    if (new RegExp(`\\b${l.id}\\b`).test(q)) return 3;
    const key = words(name).filter((w) => w.length >= 3 && !GENERIC.has(w));
    // совпадение по основе слова: «зерно» ~ «зерна»; короткие слова («Лак», «Чуб») только целиком
    const same = (w, x) => (w.length < 4 ? x === w : x.length >= 4 && x.slice(0, Math.max(4, w.length - 2)) === w.slice(0, Math.max(4, w.length - 2)));
    return key.some((w) => qw.some((x) => same(w, x))) ? 1 : 0;
  };
  return all
    .filter((l) => l.id !== skip && l.name)
    .map((l) => [l, score(l)])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([l]) => l);
}

function systemPrompt({ lead, others, view, decorate }) {
  const s = store.settings();
  const all = store.allLeads();
  const by = {};
  for (const l of all) by[l.status] = (by[l.status] || 0) + 1;
  const list = [...all].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 250).map((l) => briefLine(l, decorate)).join('\n');
  const me = clean({ имя: s.senderName, цена_от: s.priceFrom, мой_опыт: cut(s.caseWork, 400) });
  const parts = [
    'Ты помощник внутри программы «Витрина». Хозяин программы делает сайты небольшим местным заведениям: находит их на Яндекс Картах и в 2ГИС, ' +
      'делает демо-сайт, пишет владельцу в WhatsApp или Telegram, созванивается и продаёт сайт. Ты знаешь его базу заведений и отвечаешь на вопросы по ней: ' +
      'что за заведение, чем ему поможет сайт, что написать или сказать по телефону, как ответить на возражение, кому писать в первую очередь, сколько просить.',
    'Пиши по-русски, просто, коротко и по делу, как опытный коллега. Без воды и без канцелярита. Если просят текст сообщения или скрипт звонка, дай готовый текст. ' +
      'Опирайся только на данные ниже. Чего в данных нет, так и скажи, не выдумывай цифры, отзывы и факты. Сам ничего в базе не меняешь: предложи, что сделать, а сделает хозяин.',
    `Сегодня ${day(Date.now())}${view ? ` Сейчас открыт раздел: ${cut(view, 60)}.` : ''}`,
    me ? `О хозяине: ${JSON.stringify(me)}` : '',
    `База: всего ${all.length}. По статусам: ${STATUSES.map((x) => `${x.name} ${by[x.id] || 0}`).join(', ')}.`,
    all.length ? `Все заведения (последние изменённые сверху, id в скобках):\n${list}${all.length > 250 ? `\n…и ещё ${all.length - 250}` : ''}` : 'База пока пустая.',
    lead ? `ОТКРЫТО СЕЙЧАС (вопросы «про него», «это заведение» — про него):\n${JSON.stringify(fullLead(lead, decorate), null, 1)}` : 'Сейчас ни одно заведение не открыто.',
    ...others.map((l) => `Упомянутое в вопросе заведение:\n${JSON.stringify(fullLead(l, decorate), null, 1)}`),
  ];
  return parts.filter(Boolean).join('\n\n');
}

export function assistantApi(req, res, url, { json, readBody, decorate }) {
  const p = url.pathname;
  if (p === '/api/assistant/info' && req.method === 'GET') {
    const s = store.settings();
    const c = aiConfig(s);
    return json(res, 200, { ok: true, ai: hasAi(s), name: c.name, model: c.model });
  }
  if (p === '/api/assistant' && req.method === 'POST') {
    return (async () => {
      const s = store.settings();
      if (!hasAi(s)) return json(res, 200, { ok: false, noAi: true, message: 'Нейросеть не подключена. Вставьте ключ в Настройках, в карточке «Нейросеть».' });
      try {
        const b = await readBody(req, 2e6);
        const history = (Array.isArray(b.messages) ? b.messages : [])
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim())
          .slice(-20)
          .map((m) => ({ role: m.role, content: cut(m.content, 6000) }));
        if (!history.length || history[history.length - 1].role !== 'user') return json(res, 400, { error: 'Пустой вопрос' });
        const lead = b.leadId ? store.getLead(String(b.leadId)) : null;
        const lastUser = history[history.length - 1].content;
        const others = mentioned(lastUser, store.allLeads(), lead?.id);
        const system = systemPrompt({ lead, others, view: b.view, decorate });
        // у Anthropic-формата первая реплика должна быть от пользователя
        while (history.length && history[0].role !== 'user') history.shift();
        const text = await chat(s, [{ role: 'system', content: system }, ...history], { temperature: 0.5, max: 1800 });
        return json(res, 200, { ok: true, text: String(text || '').trim(), lead: lead ? { id: lead.id, name: lead.name } : null, also: others.map((l) => l.name) });
      } catch (e) {
        return json(res, 200, { ok: false, message: e.message });
      }
    })();
  }
  return json(res, 404, { error: 'Нет такого действия' });
}
