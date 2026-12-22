// Проверка сайтов заведений на телефоне: блок в карточке и страница «Сайты на телефоне» со всеми проблемами.
// Сама проверка на сервере (lib/sitecheck.js): несколько разрешений, нажатия кнопок и меню, ссылки.
import { $, esc, icon, api, toast, copyText, plural, hostOf } from './util.js';
import { state, upsert, on } from './state.js';

const busy = new Set(); // id лидов, которые проверяются из карточки
const SEV = { high: 'Серьёзно', mid: 'Заметно', low: 'Мелочь' };
const STATUS = { ok: 'На телефоне всё нормально', meh: 'Есть недочёты', bad: 'На телефоне сайт работает плохо', dead: 'Сайт не открывается' };
const fmtDate = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const where = (i) => (i.where?.length && i.where.length < 4 ? `на экранах ${i.where.join(', ')} px` : '');

// ───────── блок в карточке ─────────

export function mobileBlock(l) {
  const m = l.mobile;
  const run = busy.has(l.id) || job.current?.id === l.id;
  const step = job.current?.id === l.id && job.step ? job.step : 'Открываю сайт на разных телефонах, нажимаю кнопки и ссылки, до 2 минут';
  const btn = `<button class="btn sm" data-sc="run" data-id="${esc(l.id)}" ${run ? 'disabled' : ''} title="Открыть сайт в 4 размерах телефона, понажимать меню и кнопки, проверить ссылки">${icon(run ? 'refresh' : 'phoneui', 14)}${run ? 'Проверяю…' : m ? 'Проверить заново' : 'Проверить на телефоне'}</button>`;
  const head = `<div class="sect-h"><h3>На телефоне</h3><span class="grow"></span>${m?.issues?.length ? `<button class="btn sm ghost" data-sc="copy" data-id="${esc(l.id)}" title="Список проблем текстом, чтобы вставить в сообщение">${icon('copy', 14)}Скопировать</button>` : ''}${btn}</div>`;
  if (!m) return `<div class="sect sc">${head}<p class="muted small">${run ? esc(step) : 'Программа откроет сайт как на маленьком и большом телефоне, Android и iPhone, понажимает меню и кнопки, пройдёт по ссылкам и запишет сюда всё, что работает плохо. Найденное попадёт и в текст сообщения.'}</p></div>`;
  const shots = (m.viewports || []).filter((v) => v.shot);
  const issues = m.issues || [];
  return `<div class="sect sc">${head}
${run ? `<p class="muted small sc-step">${icon('refresh', 12)} ${esc(step)}</p>` : ''}
<div class="box"><div class="score"><div class="big ${m.status === 'ok' ? 'good' : m.status === 'meh' ? '' : 'bad'}">${m.score}</div><div class="grow"><div>${STATUS[m.status] || ''}</div><div class="muted small">Проверено ${fmtDate(m.checkedAt)} · ${(m.viewports || []).length} ${plural((m.viewports || []).length, 'экран', 'экрана', 'экранов')}${m.clicks?.tested ? ` · нажато кнопок: ${m.clicks.tested}` : ''}${m.pages?.length ? ` · ссылок: ${m.pages.length}` : ''}${m.clicks?.menu ? ` · меню ${m.clicks.menu}` : ''}</div></div></div>
${shots.length ? `<div class="sc-shots">${shots.map((v) => `<a href="${esc(v.shot)}?t=${m.checkedAt}" target="_blank" rel="noopener" title="${esc(v.name)}: ${v.w}×${v.h}"><img src="${esc(v.shot)}?t=${m.checkedAt}" alt="" loading="lazy"><span>${v.w} px${v.overflowPx > 6 ? ` <b>+${v.overflowPx}</b>` : ''}</span></a>`).join('')}</div><p class="muted small">Красной рамкой обведено то, что не помещается в экран.</p>` : ''}
${issues.length ? `<ul class="sc-issues">${issues.map((i) => `<li class="${i.sev}"><i title="${SEV[i.sev]}"></i><div><b>${esc(i.t)}</b>${where(i) ? ` <span class="muted small">${esc(where(i))}</span>` : ''}${i.detail?.length ? `<small class="mono">${i.detail.slice(0, 3).map(esc).join('<br>')}</small>` : ''}<small class="muted">${esc(i.why || '')}</small></div></li>`).join('')}</ul>` : '<p class="muted small">Проблем на телефоне не нашлось.</p>'}</div></div>`;
}

export function problemsText(l) {
  const m = l.mobile;
  if (!m?.issues?.length) return '';
  return `Проверил ваш сайт ${hostOf(m.finalUrl || m.url)} с телефона:\n` + m.issues.filter((i) => i.w >= 6).slice(0, 6).map((i) => `— ${i.t}`).join('\n');
}

async function runOne(id) {
  if (busy.has(id)) return;
  busy.add(id);
  const l = state.leads.get(id);
  if (l) upsert(l); // перерисовать карточку с «Проверяю…»
  try {
    const upd = await api(`/api/leads/${id}/mobile`, { body: {} });
    busy.delete(id);
    upsert(upd);
    const n = upd.mobile?.issues?.length || 0;
    toast(upd.mobile?.status === 'dead' ? 'Сайт не открылся на телефоне' : upd.mobile?.status === 'unknown' ? 'Сайт не открылся с этого компьютера (сеть или VPN), проверьте вручную' : n ? `На телефоне нашлось проблем: ${n}` : 'На телефоне проблем нет');
  } catch (e) {
    busy.delete(id);
    if (state.leads.get(id)) upsert(state.leads.get(id));
    toast(e.message, 'err');
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sc]');
  if (!b) return;
  const id = b.dataset.id;
  const act = b.dataset.sc;
  if (act === 'run') return runOne(id);
  if (act === 'copy') return copyText(problemsText(state.leads.get(id)));
  if (act === 'open') return import('./drawer.js').then((d) => d.openDrawer(id, 'overview'));
  if (act === 'all') return startAll(b.dataset.v === 'all' ? { skipFreshDays: 0 } : {});
  if (act === 'stop') return api('/api/sitecheck/stop', { body: {} }).then(setJob);
  if (act === 'web') return api('/api/sitesearch/run', { body: {} }).then((j) => { if (!j.added && !j.running) toast('Все заведения без сайта уже проверены'); setWeb(j); }).catch((e2) => toast(e2.message, 'err'));
  if (act === 'web-stop') return api('/api/sitesearch/stop', { body: {} }).then(setWeb).catch(() => {});
  if (act === 'filter') {
    filter = filter === b.dataset.v ? '' : b.dataset.v;
    return draw();
  }
});

// ───────── очередь «проверить все» ─────────

let job = { running: false };
let since = 0;
let timer = null;
function setJob(j) {
  const was = job.running;
  job = j;
  for (const l of j.leads || []) upsert(l);
  if (j.now) since = j.now;
  if (j.running && !timer) timer = setInterval(poll, 2000);
  if (!j.running && timer) {
    clearInterval(timer);
    timer = null;
  }
  if (was && !j.running) toast(`Проверка закончена: ${j.done} из ${j.total}${j.errors?.length ? `, не получилось: ${j.errors.length}` : ''}`);
  draw();
  const cur = j.current && state.leads.get(j.current.id);
  if (cur) upsert(cur);
}
async function poll() {
  try {
    setJob(await api(`/api/sitecheck/status?since=${since}`));
  } catch {}
}
async function startAll(opts) {
  try {
    const j = await api('/api/sitecheck/run', { body: { ...opts, since: Date.now() } });
    if (!j.added && !j.running) toast('Все сайты уже проверены за последнюю неделю');
    else if (j.added) toast(`В очереди сайтов: ${j.added}`);
    setJob(j);
  } catch (e) {
    toast(e.message, 'err');
  }
}
// если проверка шла, пока окно было закрыто, подхватываем её
setTimeout(poll, 1500);

// ───────── сайты, которых нет в карточке на картах ─────────

let web = null;
let webSince = 0;
let webTimer = null;
function setWeb(j) {
  const was = web?.running;
  web = j;
  webSince = j.now || webSince;
  for (const l of j.leads || []) if (state.leads.has(l.id)) upsert(l);
  if (was && !j.running && !j.auto) toast(j.error ? `Поиск сайтов остановился: ${j.error}` : `Поиск сайтов закончен, нашлось: ${j.found}`, j.error ? 'err' : undefined);
  clearTimeout(webTimer);
  webTimer = setTimeout(pollWeb, j.running ? 3000 : 60000);
  if (root) draw();
}
async function pollWeb() {
  try {
    setWeb(await api(`/api/sitesearch/status?since=${webSince}`));
  } catch {
    clearTimeout(webTimer);
    webTimer = setTimeout(pollWeb, 60000);
  }
}
setTimeout(pollWeb, 2500);

function webCard() {
  if (!web || (!web.running && !web.waiting)) return '';
  const note = web.blocked ? 'Яндекс попросил подтвердить, что вы не робот. Нажмите кнопку и пройдите проверку в открывшемся окне.' : web.error && !web.running ? web.error : 'Сайт часто есть, но в карточку на картах его не вписали. Программа ищет его в Яндексе и сверяет по телефону и адресу. Проверка идёт и сама, понемногу.';
  return `<div class="st-card sc-prog"><div class="row"><b>Сайты, которых нет на картах</b><span class="muted small">${web.running ? `${web.done} из ${web.total}, нашлось ${web.found}${web.current ? ` · ${esc(web.current.name)}` : ''}` : `не проверено заведений: ${web.waiting}`}</span><span class="grow"></span>${web.running ? `<button class="btn sm" data-sc="web-stop">${icon('stop', 14)}Остановить</button>` : `<button class="btn sm" data-sc="web">${icon('search', 14)}Найти сайты</button>`}</div>${web.running ? `<div class="sc-bar"><i style="width:${Math.round((web.done / Math.max(1, web.total)) * 100)}%"></i></div>` : ''}<p class="muted small">${esc(note)}</p></div>`;
}

// ───────── страница «Сайты на телефоне» ─────────

let root = null;
let filter = '';
on('lead', () => root && draw());
on('leads', () => root && draw());

export function mountProblems(el) {
  root = el;
  el.className = 'main stats-page sc-page';
  draw();
  poll();
}

function draw() {
  if (!root || !root.isConnected) return (root = null);
  const all = [...state.leads.values()];
  const withSite = all.filter((l) => l.contacts?.website);
  const checked = withSite.filter((l) => l.mobile);
  const bad = checked.filter((l) => l.mobile.status === 'bad');
  const dead = checked.filter((l) => l.mobile.status === 'dead');
  const waiting = withSite.length - checked.length;
  const freq = new Map();
  for (const l of checked) for (const i of l.mobile.issues || []) {
    const f = freq.get(i.id) || { id: i.id, t: i.t.replace(/ \(на экранах.*\)$/, ''), n: 0, sev: i.sev };
    f.n++;
    freq.set(i.id, f);
  }
  const top = [...freq.values()].sort((a, b) => b.n - a.n);
  const max = top[0]?.n || 1;
  const rows = checked
    .filter((l) => !filter || (l.mobile.issues || []).some((i) => i.id === filter))
    .sort((a, b) => b.mobile.score - a.mobile.score || (b.potential || 0) - (a.potential || 0));
  const st = state.statuses || [];
  const pr = job.running ? Math.round((job.done / Math.max(1, job.total)) * 100) : 0;
  root.innerHTML = `
<div class="sc-top"><div><h1>Сайты на телефоне</h1><p class="muted small">Программа открывает сайты заведений в 4 размерах телефона, нажимает меню и кнопки, проверяет ссылки и записывает проблемы в карточку. Формы не отправляются, никому ничего не приходит.</p></div><span class="grow"></span>
${job.running ? `<button class="btn" data-sc="stop">${icon('stop', 16)}Остановить</button>` : `${checked.length ? `<button class="btn" data-sc="all" data-v="all" title="Проверить заново все сайты">${icon('refresh', 16)}Заново все</button>` : ''}<button class="btn pri" data-sc="all" ${waiting ? '' : 'disabled'}>${icon('phoneui', 16)}Проверить непроверенные${waiting ? ` (${waiting})` : ''}</button>`}</div>
${job.running ? `<div class="st-card sc-prog"><div class="row"><b>${job.done} из ${job.total}</b><span class="muted small">${esc(job.current?.name || '')}${job.step ? ` · ${esc(job.step)}` : ''}</span></div><div class="sc-bar"><i style="width:${pr}%"></i></div><p class="muted small">Один сайт проверяется 1–2 минуты. Окно программы можно не держать открытым на этой странице.</p></div>` : ''}
${webCard()}
<div class="st-tiles"><div class="st-tile"><span class="muted">Сайтов в базе</span><b>${withSite.length}</b><small class="muted">у заведений с сайтом</small></div><div class="st-tile"><span class="muted">Проверено</span><b>${checked.length}</b><small class="muted">ждут проверки: ${waiting}</small></div><div class="st-tile"><span class="muted">Плохо на телефоне</span><b>${bad.length}</b><small class="muted">повод предложить новый сайт</small></div><div class="st-tile"><span class="muted">Не открываются</span><b>${dead.length}</b><small class="muted">сайт указан, но мёртв</small></div></div>
<div class="st-grid">
<div class="st-card"><h2>Заведения ${filter ? `с проблемой «${esc(freq.get(filter)?.t || '')}» <button class="btn sm ghost" data-sc="filter" data-v="${esc(filter)}">${icon('x', 14)}Все</button>` : ''}</h2>
${rows.length ? `<table class="tbl st-tbl sc-tbl"><thead><tr><th>Заведение</th><th>Балл</th><th>Главные проблемы</th><th>Статус</th></tr></thead><tbody>${rows.map((l) => `<tr data-sc="open" data-id="${esc(l.id)}"><td><b>${esc(l.name)}</b><small class="muted">${esc(hostOf(l.contacts.website))}</small></td><td><span class="sc-score ${l.mobile.status}">${l.mobile.score}</span></td><td><ul class="sc-mini">${(l.mobile.issues || []).slice(0, 3).map((i) => `<li class="${i.sev}">${esc(i.t)}</li>`).join('')}${(l.mobile.issues || []).length > 3 ? `<li class="muted">и ещё ${l.mobile.issues.length - 3}</li>` : ''}${!(l.mobile.issues || []).length ? '<li class="muted">проблем нет</li>' : ''}</ul></td><td class="small">${esc(st.find((s) => s.id === l.status)?.name || '')}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${checked.length ? 'С этой проблемой заведений нет.' : withSite.length ? 'Ещё ничего не проверено. Нажмите «Проверить непроверенные».' : 'В базе нет заведений с сайтом.'}</p>`}</div>
<div class="st-card"><h2>Частые проблемы</h2>${top.length ? `<div class="sc-freq">${top.map((f) => `<button class="sc-f ${filter === f.id ? 'on' : ''}" data-sc="filter" data-v="${esc(f.id)}"><span>${esc(f.t)}</span><span class="st-bar"><i class="${f.sev}" style="--w:${Math.round((f.n / max) * 100)}%"></i><span class="mono">${f.n}</span></span></button>`).join('')}</div><p class="muted small">Нажмите на проблему, чтобы оставить в списке только эти заведения.</p>` : '<p class="muted small">Здесь появится, что чаще всего ломается на сайтах.</p>'}</div>
</div>`;
}
