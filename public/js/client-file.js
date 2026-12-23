// Что можно отправить клиенту из карточки одной кнопкой и куда. Общее для окна программы, сервера и бота.
export const FILES = {
  promo: { name: 'Личное видео', tail: 'видео', at: (l) => l.demo?.promoAt, info: (l) => l.demo?.promoInfo, text: (l) => l.demo?.promoInfo?.message || '' },
  phone: { name: 'Видео с телефона', tail: 'сайт на телефоне', at: (l) => l.demo?.videoAt, info: (l) => l.demo?.videoInfo, text: () => 'Так ваш сайт может выглядеть на телефоне' },
  desktop: { name: 'Видео с компьютера', tail: 'сайт на компьютере', at: (l) => l.demo?.videoDeskAt, info: (l) => l.demo?.videoDeskInfo, text: () => 'Так ваш сайт может выглядеть на компьютере' },
  audit: { name: 'PDF-аудит', tail: 'аудит', ext: 'pdf', at: (l) => l.auditAt, info: (l) => l.auditInfo, text: (l) => l.auditInfo?.message || '' },
};
export const fileTitle = (l, kind) => `${(l.name || 'Сайт').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 80)} - ${FILES[kind].tail}.${FILES[kind].ext || 'mp4'}`;

const tgName = (t) => String(t || '').trim().replace(/^(https?:\/\/)?(t|telegram)\.me\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').toLowerCase();
/** Telegram в контактах оказался каналом (lead.tgChannel), а не личным аккаунтом. Контакт поменяли — отметка не действует */
export const tgIsChannel = (l) => !!l?.tgChannel && tgName(l.contacts?.telegram) === tgName(l.tgChannel);
/** Кому писать в Telegram: личный аккаунт из контактов, а если там канал — найденный по номеру телефона. '' — некому */
export function tgPerson(l) {
  if (!tgIsChannel(l)) return l?.contacts?.telegram || '';
  const r = l.msgr?.res?.tg;
  return r?.status !== 'yes' ? '' : r.username && tgName(r.username) !== tgName(l.tgChannel) ? r.username : r.phone ? '+' + String(r.phone).replace(/\D/g, '') : '';
}

/** Мессенджер, где с заведением уже переписываются: откуда ответили, иначе куда ушло последнее сообщение. '' — не писали */
export function chatPlace(l) {
  const ok = (x) => ['wa', 'tg', 'max', 'vk'].includes(x);
  if (ok(l?.reply?.ch)) return l.reply.ch;
  for (const t of [...(l?.touches || [])].reverse()) {
    const ch = String(t.ch || '').split('+').find((x) => ok(x) && x !== l.lost?.ch);
    if (ch) return ch;
  }
  return '';
}
/** Все мессенджеры, где есть переписка с заведением: первым тот, где разговор идёт сейчас */
export function chatPlaces(l) {
  const used = (l?.touches || []).flatMap((t) => String(t.ch || '').split('+')).filter((x) => ['wa', 'tg', 'max', 'vk'].includes(x) && x !== l.lost?.ch);
  return [...new Set([chatPlace(l), ...used.reverse()])].filter(Boolean);
}
/** Когда и куда файл уже отправляли. Перезаписанное видео считается новым */
export const fileSentAt = (l, kind) => { const s = l.sentFiles?.[kind]; return s && s.file === FILES[kind].at(l) ? s : null; };
