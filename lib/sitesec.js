// Уязвимости и ошибки сайта, которые мешают ему работать. Только то, что видно обычному посетителю:
// главная страница, заголовки ответа и сертификат. Никаких скрытых адресов, подбора паролей и атак,
// ничего, кроме того, что браузер и так получает при открытии сайта.
// k: 'sec' — безопасность, 'err' — ошибка, которая ломает работу сайта.
import tls from 'node:tls';
import { vulnInfo } from '../public/js/vulns.js';

// Срок сертификата: читаем при обычном TLS-соединении, как это делает браузер
export function certDaysLeft(host, timeout = 6000) {
  return new Promise((resolve) => {
    let done = false;
    const end = (v) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve(v);
    };
    const sock = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout }, () => {
      const c = sock.getPeerCertificate();
      if (!c || !c.valid_to) return end(null);
      end(Math.floor((new Date(c.valid_to).getTime() - Date.now()) / 864e5));
    });
    sock.on('error', () => end(null));
    sock.on('timeout', () => end(null));
    setTimeout(() => end(null), timeout + 500);
  });
}

const ver = (s) => String(s || '').split('.').map((n) => parseInt(n, 10) || 0);
const lt = (a, b) => {
  const x = ver(a), y = ver(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};

const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

/**
 * Находки по странице. html — код главной, headers — заголовки ответа (Headers или null, если смотрели браузером),
 * finalUrl — адрес после переадресаций.
 * Возвращает [{ w, t, why, k }]
 */
export function siteSecurity({ html = '', headers = null, finalUrl = '', certDays = null } = {}) {
  const out = [];
  const add = (w, k, t, why) => out.push({ w, k, t, why });
  const https = /^https:/i.test(finalUrl);
  const text = textOf(html.slice(0, 400000));
  const head = (n) => (headers && typeof headers.get === 'function' ? headers.get(n) || '' : '');

  // ── ошибки, которые ломают работу ──
  // заглушка хостинга или регистратора вместо сайта: хостинг не оплачен, домен истёк
  if (text.length < 2500 && /(account (has been )?suspended|this (domain|site) (is|has been) (suspended|parked|for sale)|домен .{0,40}(продаётся|продается|истёк|истек|не оплачен|припаркован)|срок (действия|регистрации) домена (истёк|истек|закончился)|хостинг .{0,30}(заблокирован|приостановлен|не оплачен|закончился)|сайт (заблокирован|отключ[её]н|приостановлен) (за неуплату|хостинг)|услуга хостинга приостановлена|сайт находится в разработке|сайт успешно создан|default web site page|apache2 (ubuntu|debian) default page|welcome to nginx!)/i.test(text.slice(0, 5000)))
    add(60, 'err', 'Вместо сайта открывается заглушка хостинга или регистратора', 'Хостинг или домен не оплачен либо сайт так и не доделали: клиент видит техническую страницу вместо заведения.');
  if (/<title>\s*Index of \//i.test(html))
    add(30, 'err', 'Вместо сайта открывается список файлов на сервере', 'Посетитель видит папку с файлами, а не сайт, и может скачать то, что не должен.');
  // ошибки PHP и базы данных прямо на странице
  const phpErr = text.match(/\b(Fatal error|Parse error|Warning|Notice|Deprecated|Strict Standards)\s*:\s.{5,160}? on line \d+/i);
  const dbErr = /(Error establishing a database connection|SQLSTATE\[|mysql_connect\(|mysqli?_[a-z_]+\(\)|You have an error in your SQL syntax|Ошибка подключения к базе|Unknown column '|Table '.{1,60}' doesn't exist|DB query error|MySQL Query Error)/i.test(text);
  if (phpErr || dbErr)
    add(22, 'err', dbErr ? 'На сайте видна ошибка базы данных' : 'На странице видны ошибки кода сервера (PHP)', 'Клиент видит технический текст вместо содержимого, а злоумышленник узнаёт пути и устройство сервера.');

  // ── безопасность ──
  if (certDays != null && https) {
    if (certDays < 0) add(40, 'sec', 'Сертификат безопасности просрочен', 'Браузер показывает «Подключение не защищено» вместо сайта, почти все закрывают вкладку.');
    else if (certDays <= 14) add(18, 'sec', `Сертификат безопасности истекает через ${certDays} ${certDays % 10 === 1 && certDays % 100 !== 11 ? 'день' : [2, 3, 4].includes(certDays % 10) && ![12, 13, 14].includes(certDays % 100) ? 'дня' : 'дней'}`, 'Если его не продлить, браузер начнёт показывать «опасный сайт» вместо страницы.');
  }

  // устаревший движок: для старых версий не выходят обновления безопасности, такие сайты взламывают ботами
  const gen = (html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']generator["']/i) || [])[1] || '';
  const wp = gen.match(/WordPress\s+([\d.]+)/i)?.[1];
  const joomla = gen.match(/Joomla!?\s*([\d.]+)?/i);
  const drupal = gen.match(/Drupal\s+([\d.]+)/i)?.[1];
  let cms = '';
  if (wp && lt(wp, '6.0')) cms = `WordPress ${wp}`;
  else if (joomla && (joomla[1] ? lt(joomla[1], '4.0') : /1\.5|2\.5|Joomla! - Open Source/i.test(gen))) cms = `Joomla${joomla[1] ? ' ' + joomla[1] : ''}`;
  else if (drupal && lt(drupal, '9')) cms = `Drupal ${drupal}`;
  // PHP и сервер из заголовков ответа
  const powered = `${head('x-powered-by')} ${head('server')}`;
  const php = powered.match(/PHP\/([\d.]+)/i)?.[1];
  const oldPhp = php && lt(php, '8.0') ? `PHP ${php.split('.').slice(0, 2).join('.')}` : '';
  if (cms || oldPhp)
    add(14, 'sec', `Сайт работает на устаревшем ${[cms, oldPhp].filter(Boolean).join(' и ')}`, 'Для этой версии больше не выходят обновления безопасности. Такие сайты взламывают автоматически: подменяют страницу, вставляют рекламу или рассылают спам от имени заведения.');
  else if (php || /Apache\/\d|nginx\/\d|Microsoft-IIS\/\d/i.test(powered))
    add(3, 'sec', 'Сервер показывает всем свою версию программ', 'Мелочь, но по ней боты подбирают известные дыры.');

  // вход в админ-панель по стандартному адресу: видно по коду главной, лишних запросов не делаем
  const admin = /\/wp-(?:content|includes)\//i.test(html) ? '/wp-admin' : /\/bitrix\/(?:templates|js|cache)\//i.test(html) ? '/bitrix/admin' : (joomla || /\/media\/(?:jui|system)\/js\//i.test(html)) ? '/administrator' : /\/sites\/(?:default|all)\/files\//i.test(html) || drupal ? '/user/login' : '';
  if (admin) add(cms ? 6 : 3, 'sec', `Вход в админ-панель по стандартному адресу ${admin}`, 'Боты постоянно подбирают пароли к таким страницам.');

  // старая библиотека jQuery с известными уязвимостями (XSS, исправлены в 3.5)
  const jq = html.match(/jquery[.-]?(\d\.\d{1,2}(?:\.\d{1,2})?)(?:\.min)?\.js/i)?.[1] || html.match(/jquery(?:\.min)?\.js\?ver=(\d\.\d{1,2}(?:\.\d{1,2})?)/i)?.[1];
  if (jq && lt(jq, '3.5')) add(5, 'sec', `Устаревшая библиотека jQuery ${jq} с известными уязвимостями`, 'Через неё можно встроить на страницу чужой код.');

  // формы и данные клиентов
  const forms = [...html.matchAll(/<form\b[^>]*>/gi)].map((m) => m[0]);
  const insecureAction = forms.some((f) => /action=["']http:\/\//i.test(f));
  const asksPersonal = /<input[^>]+(type=["']?(tel|password|email)|name=["']?[^"'>]*(phone|tel|name|email|pass))/i.test(html);
  if (asksPersonal && (!https || insecureAction))
    add(12, 'sec', 'Телефоны и имена из формы заявки передаются без шифрования', 'Данные клиентов можно перехватить в общем Wi-Fi, а браузер предупреждает «не защищено», когда человек начинает вводить номер.');

  // смешанное содержимое: на https-странице файлы по http, браузер их блокирует
  if (https) {
    const mixed = (html.match(/<(?:script|link|iframe|img)\b[^>]+(?:src|href)=["']http:\/\/(?!localhost)[^"']+/gi) || []).length;
    if (mixed >= 1) add(mixed >= 3 ? 8 : 5, 'err', 'Часть файлов подгружается по незащищённому http', 'Браузер блокирует такие файлы: может пропасть оформление, картинки или кнопки, а рядом с адресом исчезает замок.');
  }

  // заголовки защиты (только если ответ получили сами, а не через браузер)
  if (headers && https) {
    const miss = [];
    if (!head('strict-transport-security')) miss.push('HSTS');
    if (!head('x-frame-options') && !/frame-ancestors/i.test(head('content-security-policy'))) miss.push('защиты от встраивания');
    if (!head('x-content-type-options')) miss.push('nosniff');
    if (miss.length >= 2) add(3, 'sec', 'Не настроены базовые заголовки защиты сайта', 'Сайт можно незаметно встроить в чужую страницу и выманить у клиента данные.');
  }

  // внешние скрипты, подключённые по http или с давно мёртвых сервисов
  if (/<script[^>]+src=["'][^"']*(?:openstat\.net|hotlog\.ru)[^"']*["']/i.test(html))
    add(3, 'err', 'На сайте стоят счётчики давно закрытых сервисов', 'Признак заброшенного сайта; такие скрипты тормозят загрузку или не грузятся вовсе.');

  for (const x of out) x.vid = vulnInfo(x)?.id;
  return out;
}
