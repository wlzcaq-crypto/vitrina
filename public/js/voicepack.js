// Распознавание речи на компьютере (сервер: lib/voicelocal.js): карточка в Настройках → «Нейросеть»
// и предложение скачать его при первом нажатии на микрофон.
import { $, api, icon, toast } from './util.js';
import { confirmModal } from './modals.js';

const URL = '/api/assistant/voice';
const mb = (n) => Math.round(n / 1e6);
const busy = (v) => v.state === 'loading' || v.state === 'unpacking';
const progressText = (v) => (v.state === 'unpacking' ? 'Распаковываю и проверяю, это меньше минуты…' : `Скачиваю: ${mb(v.got)} из ${mb(v.total)} МБ`);

export const voiceStatus = () => api(URL);

let box = null;
let watching = false;

/** Следить за загрузкой, пока она не кончится: обновляет карточку, если она на экране, и сообщает итог */
async function watch() {
  if (watching) return;
  watching = true;
  try {
    for (;;) {
      const v = await voiceStatus();
      draw(v);
      if (v.state === 'ready') return toast('Голосовой ввод готов: нажмите на микрофон и говорите');
      if (!busy(v)) return v.error && toast(v.error, 'err');
      await new Promise((r) => setTimeout(r, 1000));
    }
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    watching = false;
  }
}

async function install() {
  draw(await api(URL + '/install', { method: 'POST' }));
  watch();
}

/** Можно ли сейчас диктовать. Если нет, предлагает скачать распознавание или говорит, сколько осталось. */
export async function voiceAllowed() {
  const v = await voiceStatus();
  if (v.voice) return true;
  if (busy(v)) toast(progressText(v));
  else if (!v.supported) toast('На этой системе для голосового ввода нужен ключ ChatGPT или Gemini', 'err');
  else if (
    await confirmModal({
      title: 'Скачать распознавание речи?',
      text: `Один раз скачается ${mb(v.size)} МБ. После этого голосовой ввод работает прямо на компьютере: бесплатно, без ключей и без интернета, запись никуда не уходит.`,
      ok: 'Скачать',
      danger: false,
    })
  ) {
    await install();
    toast('Скачиваю распознавание речи, скажу, когда будет готово');
  }
  return false;
}

export const voiceCardHtml = () => '<section class="set-card" id="voice-card"></section>';

export async function mountVoiceCard(el) {
  box = $('#voice-card', el);
  box.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-v]')?.dataset.v;
    try {
      if (act === 'install') await install();
      if (act === 'remove') draw(await api(URL + '/remove', { method: 'POST' }));
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  const v = await voiceStatus();
  draw(v);
  if (busy(v)) watch();
}

function draw(v) {
  if (!box?.isConnected) return;
  const body = !v.supported
    ? '<p class="hint">Для этой системы распознавания на компьютере нет. Голосовой ввод работает через ChatGPT или Gemini, если их ключ вставлен выше.</p>'
    : v.state === 'ready'
      ? `<p class="res ok">Готово, работает без интернета</p><div class="row"><button class="btn ghost danger" data-v="remove">${icon('trash', 16)}Удалить с компьютера</button></div>`
      : busy(v)
        ? `<div class="voice-bar" role="progressbar" aria-label="Загрузка" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((v.got / v.total) * 100)}"><i style="width:${(v.got / v.total) * 100}%"></i></div><p class="hint" role="status">${progressText(v)}</p>`
        : `${v.state === 'error' ? '<p class="res err"></p>' : ''}<div class="row"><button class="btn pri" data-v="install">${v.state === 'error' ? 'Скачать ещё раз' : `Скачать, ${mb(v.size)} МБ`}</button></div>`;
  box.innerHTML = `<h2>Голосовой ввод</h2>
<p class="hint">Распознаёт русскую речь прямо на компьютере, с запятыми и точками. Нейросеть и ключ не нужны, запись никуда не уходит. Микрофон есть в помощнике и в больших полях: заметки, сообщение, тексты сайта.</p>${body}`;
  if (v.state === 'error') $('.res.err', box).textContent = v.error;
}
