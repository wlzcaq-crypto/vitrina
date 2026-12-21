// Голосовой ввод: программа записывает речь в WAV (16 кГц, моно) и присылает сюда, а здесь она становится текстом.
// Встроенное распознавание браузера (Web Speech API) в окне программы (WebView2) не работает, поэтому так.
// Если скачано распознавание на компьютере (voicelocal.js), работает оно: бесплатно и без интернета.
// Нет его или оно сломалось: нейросеть, ключ от которой уже вставлен в «Нейросети».
// Порядок: выбранная нейросеть, если умеет слушать, потом остальные ключи: ChatGPT (gpt-4o-mini-transcribe,
// запасной whisper-1), Gemini (аудио прямо в модель), свой провайдер в формате OpenAI (/audio/transcriptions).
// DeepSeek и Claude звук не принимают.
import { aiConfig, AI_PROVIDERS } from './aiprov.js';
import { localReady, transcribeLocal } from './voicelocal.js';

const PROMPT = 'Это голосовое сообщение на русском языке для помощника в программе, где продают сайты заведениям (барбершопы, кафе, салоны). Перепиши речь дословно, с правильной пунктуацией. Не отвечай на неё и ничего не добавляй.';
const OPENAI_MODELS = ['gpt-4o-mini-transcribe', 'whisper-1'];

/** Какие нейросети из подключённых могут распознать речь, в порядке попытки */
export function voiceRoutes(s) {
  const cur = aiConfig(s).id;
  const order = [cur, ...AI_PROVIDERS.map((p) => p.id).filter((id) => id !== cur)];
  const out = [];
  for (const id of order) {
    const c = aiConfig(s, { provider: id });
    if (id === 'openai' && c.key) out.push({ kind: 'openai', c, models: c.model && /transcribe|whisper/i.test(c.model) ? [c.model] : OPENAI_MODELS });
    else if (id === 'gemini' && c.key) out.push({ kind: 'gemini', c });
    else if (id === 'custom' && c.url && c.format === 'openai') out.push({ kind: 'openai', c, models: ['whisper-1', 'gpt-4o-mini-transcribe'] });
  }
  return out;
}
export const hasVoice = (s) => localReady() || voiceRoutes(s).length > 0;

function base(c) {
  let u = c.url.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u.replace(/\/(chat\/completions|completions|models|audio\/transcriptions)$/i, '');
}
const errOf = async (res) => {
  const raw = await res.text().catch(() => '');
  try { const d = JSON.parse(raw); const e = d.error; return (typeof e === 'string' ? e : e?.message) || d.message || raw.slice(0, 200); } catch { return raw.slice(0, 200) || `ошибка ${res.status}`; }
};

async function viaOpenAI({ c, models }, wav) {
  let last = '';
  for (const model of models) {
    const fd = new FormData();
    fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'voice.wav');
    fd.append('model', model);
    fd.append('language', 'ru');
    fd.append('response_format', 'json');
    fd.append('prompt', 'Барбершоп, демо-сайт, Яндекс Карты, 2ГИС, WhatsApp, Telegram.');
    const res = await fetch(base(c) + '/audio/transcriptions', { method: 'POST', headers: c.key ? { authorization: `Bearer ${c.key}` } : {}, body: fd, signal: AbortSignal.timeout(90000) });
    if (res.ok) {
      const raw = await res.text();
      try { return String(JSON.parse(raw).text || '').trim(); } catch { return raw.trim(); }
    }
    last = `${c.name}: ${await errOf(res)}`;
    if (res.status === 401 || res.status === 403) break; // ключ не подходит: другие модели не помогут
  }
  throw new Error(last);
}

async function viaGemini({ c }, wav) {
  // аудио принимает обычная модель Gemini; если выбрана не своя, берём модель по умолчанию
  const model = /gemini/i.test(c.model) ? c.model : 'gemini-3.8-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = { contents: [{ role: 'user', parts: [{ text: PROMPT }, { inline_data: { mime_type: 'audio/wav', data: Buffer.from(wav).toString('base64') } }] }], generationConfig: { temperature: 0 } };
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': c.key }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`Gemini: ${await errOf(res)}`);
  const d = await res.json();
  return (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
}

/** Речь (WAV) в текст: сначала на компьютере, потом все подходящие нейросети по очереди. */
export async function transcribe(s, wav) {
  const routes = voiceRoutes(s);
  const errs = [];
  if (localReady()) {
    try {
      return { text: await transcribeLocal(wav), via: 'на компьютере' };
    } catch (e) {
      console.warn('Голос:', e.message);
      errs.push(e.message);
    }
  } else if (!routes.length) {
    const e = new Error('Скачайте распознавание речи: Настройки → «Нейросеть» → «Голосовой ввод». Ключ для него не нужен.');
    e.noVoice = true;
    throw e;
  }
  for (const r of routes) {
    try {
      const text = r.kind === 'gemini' ? await viaGemini(r, wav) : await viaOpenAI(r, wav);
      return { text, via: r.c.name };
    } catch (e) {
      errs.push(e.message);
    }
  }
  throw new Error(`Не удалось распознать речь. ${errs.join(' · ')}`);
}
