// Отметки экрана «Сегодня»: ответил, написал, позвонил, отложил, вернуть.
// Чистая функция: по карточке и отметке возвращает правку для store.patchLead. Правила отбора: public/js/today-rules.js.

const DAY = 864e5;
const CALL = ['noanswer', 'think', 'yes', 'no'];

/** Утро через n дней: отложенное дело появляется к началу рабочего дня */
export function morning(now, n) {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  return d.setHours(9, 0, 0, 0);
}

export function dutyPatch(lead, b = {}, now = Date.now()) {
  const { undo, ...cur } = lead.duty || {};
  const touches = lead.touches || [];

  if (b.act === 'undo') {
    if (!undo) return { error: 'Возвращать нечего' };
    const patch = { duty: undo.duty || null };
    // за это время могли прийти новые отметки: трогаем только своё
    if (undo.touchAt) patch.touches = touches.filter((t) => t.at !== undo.touchAt);
    if (undo.touchAt && 'sentVariant' in undo && touches.length === 1) patch.sentVariant = undo.sentVariant;
    if (undo.set && lead.status === undo.set) Object.assign(patch, { status: undo.status, statusAt: undo.statusAt });
    return { patch };
  }

  const duty = { ...cur, plan: null };
  const back = { duty: lead.duty ? cur : null };
  const patch = {};
  const status = (id) => {
    if (lead.status === id) return;
    Object.assign(back, { set: id, status: lead.status, statusAt: lead.statusAt || 0 });
    Object.assign(patch, { status: id, statusAt: now });
  };

  if (b.act === 'later') {
    const n = Math.round(Number(b.days));
    if (!(n >= 1 && n <= 60)) return { error: 'На сколько дней отложить?' };
    const was = cur.plan;
    duty.plan = { at: morning(now, n), kind: String(b.kind || 'write').slice(0, 10), why: ['noanswer', 'think'].includes(was?.why) ? was.why : 'later', setAt: now };
  } else if (b.act === 'answered') {
    duty.answeredAt = now;
    // ответили на заявку: разговор начат, напоминания о первом сообщении больше не нужны
    if (['new', 'work', 'demo', 'sent'].includes(lead.status)) status('replied');
  } else if (b.act === 'written') {
    const variant = String(b.variant || '').slice(0, 20);
    patch.touches = [...touches, { at: now, kind: touches.length ? 'follow' : 'first', variant }];
    back.touchAt = now;
    if (!touches.length) {
      back.sentVariant = lead.sentVariant || '';
      patch.sentVariant = variant === 'followup' ? '' : variant;
    }
    if (['new', 'work', 'demo'].includes(lead.status)) status('sent');
  } else if (b.act === 'called') {
    if (!CALL.includes(b.result)) return { error: 'Чем закончился звонок?' };
    duty.calledAt = now;
    if (b.result === 'noanswer') duty.plan = { at: morning(now, 1), kind: 'call', why: 'noanswer', setAt: now };
    if (b.result === 'think') duty.plan = { at: morning(now, 3), kind: 'call', why: 'think', setAt: now };
    if (b.result === 'yes') status('replied');
    if (b.result === 'no') status('rejected');
  } else return { error: 'Нет такой отметки' };

  duty.log = [...(cur.log || []), { at: now, act: b.act, ...(b.result ? { result: b.result } : {}) }].slice(-20);
  duty.undo = back;
  return { patch: { ...patch, duty } };
}
