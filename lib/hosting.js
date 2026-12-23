// «Сайт для хостинга»: страница из конструктора и приём заявок (zayavka.php) одним архивом.
// Его загружают на обычный хостинг заведения. Заявки получает только владелец, в сборщик автора ничего не уходит.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { renderSite } from './sitegen/render.js';
import { normalizeConfig } from './sitegen/defaults.js';
import { hasBusy } from './sitegen/booking.js';
import { esc } from './sitegen/html.js';
import { zip } from './xlsx.js';
import { loadPhoto } from './leadpack.js';
import { APP_DIR, readEmbedded } from './paths.js';
import { offsetOf } from '../public/js/best-time.js';

export const hostName = 'Сайт для хостинга';
const php = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n\0]+/g, ' ')}'`;
const zone = (h) => (h === 3 ? 'Europe/Moscow' : `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(Math.round(h))}`);

/** Настройки для zayavka.php. code: код первого входа владельца. */
export function hostConfig(lead, c, code) {
  const staff = c.staff.map((m) => m.name);
  return `<?php
// Настройки приёма заявок. Мессенджеры и почта подключаются на странице zayavka.php, здесь их нет.
return [
  'name' => ${php(c.name)},
  'tz' => ${php(zone(offsetOf(lead)))}, // часовой пояс заведения
  'code' => ${php(code)}, // код для первого входа
  'staff' => [${staff.map(php).join(', ')}],
  'cap' => ${Math.max(1, staff.length)}, // сколько человек принимаете на одно время
  'busy' => ${hasBusy(c) ? 'true' : 'false'}, // закрывать занятое время
];
`;
}

export function hostGuide(c, code) {
  return `КАК ПОСТАВИТЬ САЙТ «${c.name}»

Код для первого входа: ${code}
Этот файл на хостинг не загружайте.

1. Возьмите хостинг с PHP 7.4 или новее и адресом https. База данных не нужна.
2. Загрузите в папку сайта всё, что лежит в папке «сайт».
3. Откройте адрес-сайта/zayavka.php, введите код и придумайте пароль. Сделайте это сразу после загрузки.
4. Там же подключите, куда присылать заявки:
   MAX: надёжно работает с российского хостинга. Бота заводит ИП, самозанятый или компания, проверка до двух рабочих дней.
   ВКонтакте: нужно сообщество и ключ с доступом к сообщениям.
   Telegram: бот создаётся за минуту, но российские хостинги часто не могут до него достучаться. Если проверка не прошла, берите MAX или ВКонтакте.
   Почта: работает сразу, первое письмо поищите в «Спаме».
   WhatsApp не подключается: для таких сообщений нужен платный доступ.
   Не хотите отправлять имена и телефоны через мессенджер: нажмите там «Не писать имя и телефон», придёт только время и ссылка.
   Лучше включить два способа. Все заявки в любом случае остаются на странице zayavka.php.
5. Впишите на той же странице, кто отвечает за персональные данные (ИП или компания, ИНН). Текст согласия дан как образец: владельцу стоит показать его юристу и подать уведомление в Роскомнадзор.
6. Оставьте на сайте пробную заявку и проверьте, что она пришла.

Как этим пользоваться
Пришла заявка: в сообщении есть ссылка, по ней «Принять» или «Отклонить». Занятое время на сайте закрывается само, отклонённое открывается снова.
Записали человека по телефону: закройте это время на странице zayavka.php.
Сколько человек принимаете на одно время, меняется в zayavka-config.php, строка cap.
После визита гостю можно отправить ссылку для оценки мастера: она на странице принятой заявки. Оценка появится на сайте, когда их наберётся три.

Сайт обновили: загрузите новые файлы поверх, папку zayavka-data не трогайте, в ней заявки и настройки.

Если сайт делали отдельно
Подойдёт и к нему: положите рядом zayavka.php и zayavka-config.php и отправляйте форму запросом POST на zayavka.php с типом application/json.
Поля: name, phone, svc, master, date (2026-12-31), time (14:00), text (что увидит владелец), agree (1, когда человек отметил согласие).
Ответ: {"ok":true}, {"ok":false,"error":"busy"} (время заняли) или {"ok":false,"message":"..."}.
Занятое время: GET zayavka.php?busy=1.
`;
}

/** Собирает папку и архив. code передают прежний, чтобы повторная сборка не сменила код. */
export async function buildHosting({ lead, config, dir, code = '', fetchFn = fetch }) {
  code = code || crypto.randomBytes(5).toString('hex').toUpperCase();
  const c = normalizeConfig({ ...config, live: 'zayavka.php' });
  c.meta = { ...c.meta, ribbon: false, styles: false };
  let html = renderSite(c);
  // фото с карт кладём рядом: по чужим ссылкам они могут однажды пропасть
  const urls = [...new Set([c.theme.heroImage, ...c.photos, ...c.services.map((x) => x.photo), ...c.staff.map((x) => x.photo)].filter((u) => /^https?:/.test(u || '') && html.includes(esc(u))))].slice(0, 80);
  const photos = [];
  let lost = 0;
  const queue = urls.map((u, i) => [u, i]);
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let j; (j = queue.shift()); ) {
      const p = await loadPhoto(j[0], fetchFn, false);
      if (p) photos.push([j[0], `photos/${String(j[1] + 1).padStart(3, '0')}.${p.ext}`, p.buf]); else lost++;
    }
  }));
  // длинные адреса раньше: короткий может быть началом длинного
  for (const [u, name] of photos.slice().sort((a, b) => b[0].length - a[0].length)) html = html.split(esc(u)).join(name);
  const handler = readEmbedded('lib/hosting/zayavka.php') || fs.readFileSync(path.join(APP_DIR, 'lib', 'hosting', 'zayavka.php'));
  const files = [
    ['Как поставить.txt', '\ufeff' + hostGuide(c, code).replace(/\n/g, '\r\n')],
    ['сайт/index.html', html],
    ['сайт/zayavka.php', handler],
    ['сайт/zayavka-config.php', hostConfig(lead, c, code)],
    ...photos.sort((a, b) => a[1].localeCompare(b[1])).map((p) => ['сайт/' + p[1], p[2]]),
  ];
  const out = path.join(dir, hostName), tmp = out + '.new';
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const [name, data] of files) { const f = path.join(tmp, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); }
  fs.rmSync(out, { recursive: true, force: true });
  fs.renameSync(tmp, out);
  fs.writeFileSync(path.join(dir, `${hostName}.zip`), zip(files.map(([n, d]) => [n, Buffer.from(d)])));
  return { code, photos: photos.length, lost };
}
