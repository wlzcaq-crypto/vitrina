// Тело запроса к имитации Telegram: JSON или форма с файлом. Подпись под картинкой видна и как text,
// чтобы проверки не зависели от того, с картинкой пришёл экран или без.
export async function tgBody(raw, type = '') {
  let v;
  if (type.startsWith('multipart')) {
    v = Object.fromEntries(await new Response(raw, { headers: { 'content-type': type } }).formData());
    if (v.reply_markup) v.reply_markup = JSON.parse(v.reply_markup);
    if (v.media && v.pic) v.media = JSON.parse(v.media);
  } else v = JSON.parse(String(raw) || '{}');
  if (v && !Array.isArray(v)) v.text ??= v.caption ?? (v.media?.caption);
  if (v && v.text === undefined) delete v.text;
  return v;
}
/** Экран бота: новый или на месте прежнего, с картинкой или без. */
export const SCREEN = ['sendMessage', 'editMessageText', 'sendPhoto', 'editMessageMedia', 'editMessageCaption'];
/** Ответ Telegram на отправку: у картинок есть file_id. */
export const tgResult = (m, id) => ({ message_id: id, ...(/^(sendPhoto|editMessageMedia)$/.test(m) ? { photo: [{ file_id: 'PIC' + id }] } : {}) });
