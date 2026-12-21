// Повторные касания: короткие напоминания тем, кто не ответил на первое сообщение.
// Второе касание с новым наблюдением, третье последнее и закрывающее. Без нажима и без эмодзи.

import { followupText } from './pitch.js';
const DAY = 864e5;

/** Когда пора написать ещё раз. null: напоминать не нужно (ответили, сделка, лимит касаний). */
export function followupDue(lead, s = {}) {
  const touches = lead.touches || [];
  if (!touches.length || lead.status !== 'sent' || lead.blocked) return null;
  const max = Number(s.followupMax ?? 2);
  if (touches.length > max) return null;
  const days = Number(s.followupDays) || 3;
  // третье касание реже второго: через удвоенный срок
  const gap = touches.length === 1 ? days : days * 2;
  const last = touches[touches.length - 1].at;
  // напоминание отложили вручную (из бота): раньше этого срока не пишем
  const later = (lead.remind?.set || 0) > last ? lead.remind.at || 0 : 0;
  return Math.max(last + gap * DAY, later);
}

// Текст по образцу «Сделай Follow-Up»: писал на прошлой неделе, заметил ещё одну вещь, могу рассказать (lib/pitch.js)
export function followupMessage(lead, s = {}, link = '', n = (lead.touches || []).length + 1) {
  return followupText(lead, s, link, n);
}
