// Обновление не обрывает рассылку, кто бы его ни начал: кнопка в программе или бот.
// Перед установкой рассылка встаёт на паузу и дописывает начатое сообщение, очередь лежит на диске,
// а после перезапуска продолжается сама. Паузу, которую поставил человек, не снимаем.
//
// D: local(путь, {method, body}), get()/set(x) запись settings.updating, version.
const RESUME_FOR = 3600e3; // программа вернулась позже: рассылку без человека не продолжаем

export function updateHold(D, { every = 1000, letterWait = 6 * 60e3 } = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (act, body = {}) => D.local('/api/outreach/send/' + act, { method: 'POST', body });
  const send = async () => (await D.local('/api/outreach')).send;
  let holding = false;

  /** Установка: hold → install(); не вышло — рассылка идёт дальше. bot: бот потом расскажет, чем кончилось. */
  async function around(install, { to = '', bot = false } = {}) {
    if (holding) throw new Error('Обновление уже ставится');
    holding = true;
    let paused = false;
    try {
      let s = await send();
      if (s.running && !s.manuallyPaused) { await post('pause'); paused = true; }
      // начатое сообщение дописываем: иначе непонятно, ушло оно или нет
      for (const until = Date.now() + letterWait; (s = await send()).inFlight; await sleep(every)) {
        if (Date.now() > until) throw new Error('Рассылка не дописала начатое сообщение. Попробуйте чуть позже');
      }
      const resume = paused && !!s.manuallyPaused;
      D.set(resume || bot ? { from: D.version, to, at: Date.now(), resume, bot } : null);
      return await install();
    } catch (e) {
      D.set(null);
      if (paused) await post('resume', { confirm: true }).catch(() => {});
      throw e;
    } finally {
      holding = false;
    }
  }

  /** При запуске программы: продолжить рассылку, которую остановило обновление. */
  async function after() {
    const j = D.get();
    if (!j) return;
    if (j.resume) {
      const went = Date.now() - j.at < RESUME_FOR && (await post('resume', { confirm: true }).then(() => true, () => false));
      D.set(j.bot ? { ...j, resume: false, outreach: went ? 'on' : 'paused' } : null);
    } else if (!j.bot) D.set(null);
  }
  return { around, after };
}
