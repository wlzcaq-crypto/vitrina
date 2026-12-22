// Прикрепить файл (видео, PDF) к открытому чату и отправить. Чат к этому моменту уже открыт и проверен
// (lib/messengers.js, sendFile). Вёрстка у мессенджеров разная и меняется, поэтому файл пробуем вложить
// тремя путями: через окно выбора файла, которое открывает сама скрепка (браузер отдаёт его нам, на экране
// оно не появляется), через готовое поле файла на странице и вставкой, как из буфера обмена.
// До нажатия «Отправить» обязательно видим, что файл на месте. Не видим — ничего не отправляем.
import path from 'node:path';

const VIS = `const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };`;

const CLIP = {
  wa: ['#main footer [data-icon="plus-rounded"]', '#main footer [data-icon="plus"]', '#main footer [data-icon="clip"]', '#main footer [data-icon="attach-menu-plus"]', '#main footer button[aria-label^="Прикрепить"]', '#main footer button[aria-label^="Attach"]', '#main footer [title^="Прикрепить"]', '#main footer [title^="Attach"]'],
  tg: ['.chat-input .attach-file', '.attach-file', '#attach-menu-button', '.AttachMenu--button', 'button[aria-label="Add an attachment"]'],
  max: ['main button[aria-label="Загрузить файл"]', 'main button[aria-label*="рикреп" i]', 'main button[aria-label*="влож" i]', 'main button[aria-label*="файл" i]', 'main button[aria-label*="attach" i]'],
  vk: ['[data-testid="vkme_composer_attach_button"]', '[class*="ConvoComposer"] button[aria-label*="рикреп" i]', '[class*="ConvoComposer"] [data-testid*="attach" i]', '[class*="ConvoComposer"] button[aria-label*="влож" i]', 'button[aria-label*="рикрепить" i]', '[class*="ConvoComposer"] [class*="attach" i]'],
};
// пункты меню скрепки
const ITEM = {
  media: /^(фото (и|или) видео|фото,? видео|видео|photos? (&|and|or) videos?|photo or video)$/i,
  doc: /^(документ|файл|document|file)$/i,
};
const SEND = {
  wa: ['[data-icon="wds-ic-send-filled"]', '[data-icon="send"]'],
  tg: ['.popup-new-media .popup-header .btn-primary', '.popup-new-media .btn-send', '.popup-new-media .btn-primary', '.AttachmentModal .Button.primary'],
  max: ['button[aria-label="Отправить сообщение"]', 'button[aria-label^="Отправить"]'],
  // пока поле пустое, на месте «Отправить» микрофон
  vk: ['[data-testid="vkme_composer_send"]:not([class*="mic" i])', '[class*="ConvoComposer"] button[aria-label^="Отправить"]'],
};
// MAX и VK держат поле файла в странице сразу, вида файла оно не ограничивает (снято 22.12.2026)
const INPUT = { max: 'main input[type="file"], input[type="file"][multiple]', vk: 'input[data-testid="vkme_composer_attach_input"]' };
const POPUP = '.popup-new-media, .AttachmentModal, dialog[open], [role="dialog"], [class*="media-editor" i], [class*="modal" i][class*="open" i]';

const jsRect = (sels) => `(() => { ${VIS}
  for (const s of ${JSON.stringify(sels)}) for (const e of document.querySelectorAll(s)) { const b = e.closest('button, [role="button"]') || e; if (vis(b) && !b.disabled) { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } }
  return false; })()`;
const jsItem = (re) => `(() => { ${VIS}
  const e = [...document.querySelectorAll('[role="menuitem"], .btn-menu-item, .MenuItem, li, button, [role="button"], label')].filter((x) => vis(x) && ${re}.test((x.innerText || x.getAttribute('aria-label') || '').trim())).pop();
  if (!e) return false; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`;
// что было до вложения: по разнице узнаём, что файл появился
const jsMark = (name) => `(() => { ${VIS} const n = ${JSON.stringify(name)};
  return { blobs: document.querySelectorAll('[src^="blob:"]').length, names: (document.body.innerText || '').split(n).length - 1,
    popup: [...document.querySelectorAll(${JSON.stringify(POPUP)})].filter(vis).length,
    caption: [...document.querySelectorAll('[contenteditable], textarea, input[type="text"]')].filter((e) => vis(e) && /подпис|caption/i.test([e.getAttribute('aria-label'), e.getAttribute('aria-placeholder'), e.getAttribute('data-placeholder'), e.getAttribute('placeholder'), e.closest('[class*="caption" i]') && 'caption'].join(' '))).length }; })()`;
// поле подписи: сначала в окне предпросмотра, потом с надписью «подпись», иначе само поле сообщения
const jsCaption = `(() => { ${VIS}
  const ok = (e) => vis(e) && e.getBoundingClientRect().width > 80 && !/input-field-input-fake/.test(e.className);
  const all = [...document.querySelectorAll('[contenteditable=""], [contenteditable="true"], textarea')].filter(ok);
  const inPop = all.filter((e) => e.closest(${JSON.stringify(POPUP)}));
  const named = all.filter((e) => /подпис|caption/i.test([e.getAttribute('aria-label'), e.getAttribute('aria-placeholder'), e.getAttribute('data-placeholder'), e.getAttribute('placeholder')].join(' ')));
  const best = inPop.pop() || named.pop() || all.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom).pop();
  document.querySelectorAll('[data-vitrina-caption]').forEach((e) => e !== best && e.removeAttribute('data-vitrina-caption'));
  if (!best) return false; best.setAttribute('data-vitrina-caption', '1'); best.focus(); return true; })()`;
const jsSendInPopup = `(() => { ${VIS}
  for (const p of [...document.querySelectorAll(${JSON.stringify(POPUP)})].filter(vis).reverse())
    for (const b of p.querySelectorAll('button, [role="button"]')) if (vis(b) && !b.disabled && /^(отправить|send)( |$)/i.test((b.innerText || b.getAttribute('aria-label') || '').trim())) { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  return false; })()`;
// файл ещё грузится: полоски и крутилки рядом с полем ввода, в окне предпросмотра или в последнем своём сообщении
const jsLoading = `(() => { ${VIS}
  const own = [...document.querySelectorAll('.bubble.is-out, .Message.own, .message-out, [data-bubbles-variant="outgoing"], .ConvoStack--out .ConvoHistory__messageBlock')].pop();
  const zones = [own, ...document.querySelectorAll(${JSON.stringify(POPUP)} + ', [class*="ConvoComposer"], main [class*="composer" i], main [class*="attach" i]')].filter(Boolean);
  return zones.some((z) => [...z.querySelectorAll('[role="progressbar"], progress, [class*="preloader" i], [class*="spinner" i], [class*="uploading" i], [class*="progress" i]')].some((e) => vis(e) && !e.closest('video, [class*="player" i]'))); })()`;

const click = async (page, p) => {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
};
const flat = (t) => String(t || '').replace(/\s+/g, '');

/**
 * T: { sleep, typeText, pressEnter, pressKey, fail(text, label) ошибка со снимком страницы }
 * Возвращает, когда «Отправить» нажато. Дошёл ли файл, проверяет вызывающий.
 */
export async function attachAndSend(page, key, file, caption, T) {
  const name = path.basename(file), kind = /\.(mp4|mov|webm|jpe?g|png)$/i.test(file) ? 'media' : 'doc';
  const before = await page.evaluate(jsMark(name));
  const attached = async (ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await T.sleep(300)) {
      const a = await page.evaluate(jsMark(name)).catch(() => null);
      if (a && (a.blobs > before.blobs || a.names > before.names || a.caption > before.caption)) return true;
    }
    return false;
  };
  const ways = [() => viaChooser(page, key, file, kind, T, attached), () => viaInput(page, key, file, kind, attached), () => viaPaste(page, file, attached)];
  if (INPUT[key]) ways.unshift(ways.splice(1, 1)[0]);
  let on = false;
  for (const way of ways) if ((on = await way())) break;
  if (!on) throw await T.fail('не получилось прикрепить файл', 'attach');
  await T.sleep(1200); // окно предпросмотра выезжает

  if (caption) {
    if (!(await page.waitFor(jsCaption, { timeout: 8000, interval: 300 }))) throw await T.fail('не нашлось поле подписи к файлу', 'caption');
    const read = `(() => { const e = document.querySelector('[data-vitrina-caption]'); return e ? e.innerText || e.value || '' : ''; })()`;
    if (flat(await page.evaluate(read))) {
      await T.pressKey(page, 'a', 'KeyA', 65, { modifiers: 2, commands: ['selectAll'] });
      await T.pressKey(page, 'Backspace', 'Backspace', 8);
      await T.sleep(300);
    }
    await T.typeText(page, caption);
    await T.sleep(900);
    if (flat(await page.evaluate(read)) !== flat(caption)) throw await T.fail('подпись к файлу не вставилась', 'caption');
  }
  // MAX и VK загружают файл до отправки: пока грузится, «Отправить» не работает
  for (const end = Date.now() + 5 * 60e3; Date.now() < end && (await page.evaluate(jsLoading).catch(() => false)); ) await T.sleep(700);
  const btn = (await page.waitFor(jsSendInPopup, { timeout: 1500, interval: 300 })) || (await page.waitFor(jsRect(SEND[key]), { timeout: 15000, interval: 400 }));
  // файл мог отвалиться (слишком большой, не тот вид): тогда ушла бы одна подпись
  if (!(await attached(1500))) throw await T.fail('мессенджер не принял файл', 'attach');
  page.commit?.();
  if (btn) await click(page, btn);
  else {
    await page.evaluate(`document.querySelector('[data-vitrina-caption]')?.focus()`);
    await T.pressEnter(page);
  }
}

/** Файл ещё загружается на сервер мессенджера: уходить со страницы нельзя */
export const uploading = (page) => page.evaluate(jsLoading, { timeout: 8000 }).catch(() => false);

async function viaChooser(page, key, file, kind, T, attached) {
  let node = 0;
  const off = page.on('Page.fileChooserOpened', (p) => { node = p.backendNodeId || 0; });
  const opened = async (ms) => { for (const end = Date.now() + ms; Date.now() < end && !node; ) await T.sleep(100); return node; };
  try {
    await page.send('Page.setInterceptFileChooserDialog', { enabled: true });
    const clip = await page.waitFor(jsRect(CLIP[key]), { timeout: 6000, interval: 300 });
    if (!clip) return false;
    await click(page, clip);
    if (!(await opened(900))) {
      let item = await page.waitFor(jsItem(ITEM[kind]), { timeout: 3000, interval: 200 });
      if (item) {
        await T.sleep(350); // меню выезжает: берём место, когда встало
        item = (await page.evaluate(jsItem(ITEM[kind]))) || item;
        await click(page, item);
        await opened(4000);
      }
    }
    if (!node) return false;
    await page.send('DOM.setFileInputFiles', { files: [file], backendNodeId: node });
    return await attached(20000);
  } finally {
    off();
    await page.send('Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
  }
}

async function setFile(page, expression, file) {
  const r = await page.send('Runtime.evaluate', { expression, userGesture: true });
  const id = r.result?.objectId;
  if (!id) return false;
  await page.send('DOM.setFileInputFiles', { files: [file], objectId: id });
  return true;
}

async function viaInput(page, key, file, kind, attached) {
  // поле только для картинок (наклейки, аватар) не берём
  const fits = kind === 'media' ? `/video|\\*\\/\\*|^\\*$/i.test(a)` : `/pdf|application|\\*\\/\\*|^\\*$/i.test(a)`;
  const find = INPUT[key] ? `document.querySelector(${JSON.stringify(INPUT[key])})` : `[...document.querySelectorAll('input[type="file"]')].find((e) => { const a = e.accept || '*'; return ${fits}; })`;
  const ok = await setFile(page, find, file).catch(() => false);
  return ok && attached(12000);
}

async function viaPaste(page, file, attached) {
  const ok = await setFile(page, `(() => { document.querySelector('[data-vitrina-file]')?.remove(); const i = document.createElement('input'); i.type = 'file'; i.hidden = true; i.dataset.vitrinaFile = '1'; document.body.append(i); return i; })()`, file).catch(() => false);
  if (!ok) return false;
  await page.evaluate(jsCaption);
  await page.evaluate(`(() => { const i = document.querySelector('[data-vitrina-file]'), f = i.files[0]; i.remove(); if (!f) return false;
    const d = new DataTransfer(); d.items.add(f); const t = document.querySelector('[data-vitrina-caption]') || document.body;
    t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); return true; })()`);
  return attached(12000);
}
