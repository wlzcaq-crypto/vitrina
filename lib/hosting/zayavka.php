<?php
// Заявки и запись с сайта: принимает заявку, хранит её на этом же хостинге и сообщает владельцу
// в MAX, Telegram, ВКонтакте и на почту. Нужен обычный хостинг с PHP 7.4 или новее, база данных не нужна.
// Страница администратора: откройте этот файл в браузере, zayavka.php
declare(strict_types=1);
ini_set('display_errors', '0');
mb_internal_encoding('UTF-8');

$C = is_file(__DIR__ . '/zayavka-config.php') ? (array) require __DIR__ . '/zayavka-config.php' : [];
$C += ['name' => 'Сайт', 'tz' => 'Europe/Moscow', 'code' => '', 'staff' => [], 'cap' => 1, 'busy' => true, 'phone' => '', 'addr' => '', 'map' => false, 'gfonts' => false];
@date_default_timezone_set((string) $C['tz']);
const DATA = __DIR__ . '/zayavka-data';
const KEEP_DAYS = 365; // заявки старше года удаляются сами

function h($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function cut($s, int $n): string { return mb_substr(trim((string) preg_replace('/[\x00-\x09\x0b-\x1f\x7f]+/u', ' ', is_scalar($s) ? (string) $s : '')), 0, $n); }
function line($s, int $n): string { return cut(str_replace("\n", ' ', is_scalar($s) ? (string) $s : ''), $n); }
function pick(array $a, string $k, $d = '') { return $a[$k] ?? $d; }

// ───── хранилище: один файл, который нельзя открыть из браузера ─────
function db(?callable $change = null) {
    if (!is_dir(DATA) && !@mkdir(DATA, 0700, true) && !is_dir(DATA)) throw new RuntimeException('Нет прав на запись в папку сайта');
    if (!is_file(DATA . '/.htaccess')) @file_put_contents(DATA . '/.htaccess', "Require all denied\nDeny from all\n");
    $lock = fopen(DATA . '/lock.php', 'c');
    if (!$lock || !flock($lock, LOCK_EX)) throw new RuntimeException('Хранилище занято');
    try {
        $f = DATA . '/baza.php';
        $raw = is_file($f) ? (string) file_get_contents($f) : '';
        $d = $raw === '' ? [] : json_decode(substr($raw, (int) strpos($raw, "\n") + 1), true);
        // повреждённый файл не затираем: в нём могут быть заявки
        if (!is_array($d)) throw new RuntimeException('Файл с заявками повреждён');
        $d += ['leads' => [], 'off' => [], 'to' => [], 'ip' => [], 'rate' => [], 'fails' => [], 'pass' => '', 'url' => '', 'org' => ''];
        if (!$change) return $d;
        $out = $change($d);
        $new = "<?php exit; ?>\n" . json_encode($d, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
        $tmp = DATA . '/baza-new.php';
        if (file_put_contents($tmp, $new) !== strlen($new) || !rename($tmp, $f)) throw new RuntimeException('Не удалось сохранить: проверьте место на хостинге');
        return $out;
    } finally { flock($lock, LOCK_UN); fclose($lock); }
}

// ───── занятость ─────
function busyMap(array $d): array {
    global $C;
    $out = []; $cnt = [];
    if (!$C['busy']) return $out;
    $put = function (string $day, string $t, string $who) use (&$out) { if (!in_array($t, $out[$day][$who] ?? [], true)) $out[$day][$who][] = $t; };
    $today = date('Y-m-d');
    foreach ($d['leads'] as $l) {
        if ($l['st'] === 'no' || $l['date'] < $today || $l['time'] === '') continue;
        for ($i = 0; $i < max(1, (int) $l['h']); $i++) {
            $hh = (int) substr($l['time'], 0, 2) + $i;
            if ($hh > 23) break;
            $t = sprintf('%02d:00', $hh);
            $cnt[$l['date']][$t] = ($cnt[$l['date']][$t] ?? 0) + 1;
            if ($l['master'] !== '') $put($l['date'], $t, $l['master']);
        }
    }
    foreach ($cnt as $day => $ts) foreach ($ts as $t => $n) if ($n >= max(1, (int) $C['cap'])) $put($day, $t, '*');
    foreach ($d['off'] as $o) {
        if ($o['date'] < $today) continue;
        $ts = $o['time'] !== '' ? [$o['time']] : array_map(fn($x) => sprintf('%02d:00', $x), range(0, 23));
        foreach ($ts as $t) $put($o['date'], $t, $o['master'] !== '' ? $o['master'] : '*');
    }
    // закрыты все мастера: значит, это время закрыто и для «Любой»
    if ($C['staff']) foreach ($out as $day => $by) foreach (range(0, 23) as $x) {
        $t = sprintf('%02d:00', $x);
        $all = true;
        foreach ($C['staff'] as $m) if (!in_array($t, $by[$m] ?? [], true)) { $all = false; break; }
        if ($all) $put($day, $t, '*');
    }
    return $out;
}
function isBusy(array $d, string $day, string $t, string $who): bool {
    $b = busyMap($d)[$day] ?? [];
    return in_array($t, $b['*'] ?? [], true) || ($who !== '' && in_array($t, $b[$who] ?? [], true));
}

// ───── доставка ─────
function http(string $url, $body = null, array $head = [], bool $json = false): array {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS]);
    // сертификат Минцифры, если хостинг его не знает (бывает нужен для MAX)
    if (is_file(DATA . '/ca.pem')) curl_setopt($c, CURLOPT_CAINFO, DATA . '/ca.pem');
    if ($body !== null) { curl_setopt($c, CURLOPT_POST, true); curl_setopt($c, CURLOPT_POSTFIELDS, $json ? json_encode($body, JSON_UNESCAPED_UNICODE) : http_build_query($body)); }
    if ($json) $head[] = 'Content-Type: application/json';
    curl_setopt($c, CURLOPT_HTTPHEADER, $head);
    $r = curl_exec($c); $err = curl_errno($c); $code = (int) curl_getinfo($c, CURLINFO_HTTP_CODE);
    curl_close($c);
    $j = is_string($r) ? json_decode($r, true) : null;
    return ['err' => $err, 'code' => $code, 'j' => is_array($j) ? $j : []];
}
const NAMES = ['max' => 'MAX', 'tg' => 'Telegram', 'vk' => 'ВКонтакте', 'mail' => 'Почта'];
function api(string $ch, array $to, string $do, array $p = []): array {
    if ($ch === 'tg') { $base = rtrim((string) pick($to, 'base', '') ?: 'https://api.telegram.org', '/'); return http($base . '/bot' . $to['token'] . '/' . $do, $p); }
    if ($ch === 'vk') return http('https://api.vk.com/method/' . $do, $p + ['access_token' => $to['token'], 'v' => '5.199']);
    $auth = ['Authorization: ' . $to['token']];
    return $do === 'send' ? http('https://platform-api2.max.ru/messages?user_id=' . rawurlencode((string) $p['id']), ['text' => $p['text']], $auth, true) : http('https://platform-api2.max.ru/' . $do, null, $auth);
}
/** Понятная причина, почему не вышло. Пустая строка: всё хорошо. */
function why(string $ch, array $r): string {
    if ($r['err']) return in_array($r['err'], [35, 51, 58, 60, 77], true) && $ch === 'max' ? 'Хостинг не доверяет сертификату MAX. Попросите поддержку хостинга установить сертификаты Минцифры' : 'Хостинг не достучался до ' . NAMES[$ch] . ($ch === 'tg' ? '. На российских хостингах такое бывает часто: выберите MAX или ВКонтакте' : '');
    if ($ch === 'tg') return !empty($r['j']['ok']) ? '' : 'Telegram ответил: ' . cut($r['j']['description'] ?? ('код ' . $r['code']), 150);
    if ($ch === 'vk') return isset($r['j']['response']) ? '' : 'ВКонтакте ответил: ' . cut($r['j']['error']['error_msg'] ?? ('код ' . $r['code']), 150);
    return $r['code'] === 200 ? '' : 'MAX ответил: ' . cut($r['j']['message'] ?? ('код ' . $r['code']), 150);
}
function deliver(string $ch, array $to, string $id, string $text): string {
    if ($ch === 'mail') {
        $host = preg_replace('/[^a-z0-9.-]/i', '', (string) parse_url((string) $to['url'], PHP_URL_HOST)) ?: 'localhost';
        $ok = @mail($id, '=?UTF-8?B?' . base64_encode('Новая заявка с сайта') . '?=', chunk_split(base64_encode($text)), "From: zayavka@$host\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64");
        return $ok ? '' : 'Почта на хостинге не отправляет письма';
    }
    if ($ch === 'tg') return why('tg', api('tg', $to, 'sendMessage', ['chat_id' => $id, 'text' => $text, 'disable_web_page_preview' => 'true']));
    if ($ch === 'vk') return why('vk', api('vk', $to, 'messages.send', ['user_id' => $id, 'random_id' => random_int(1, 2147483647), 'message' => $text, 'dont_parse_links' => 1]));
    return why('max', api('max', $to, 'send', ['id' => $id, 'text' => $text]));
}
function targets(array $d): array {
    $out = [];
    foreach ($d['to'] as $ch => $to) foreach ($to['ids'] ?? [] as $id => $n) $out[$ch . ':' . $id] = [$ch, $to + ['url' => $d['url']], (string) $id];
    return $out;
}
function leadUrl(array $d, array $l, string $q = 'z'): string { return $d['url'] . '?' . $q . '=' . $l['id'] . '&k=' . $l['key']; }
function leadText(array $d, array $l, bool $short): string {
    global $C;
    $t = 'Заявка с сайта «' . $C['name'] . "»\n";
    $t .= $short ? trim(($l['when'] ? 'Когда: ' . $l['when'] : '') . "\nИмя и телефон по ссылке ниже") : $l['text'];
    return $t . ($d['url'] ? "\n\nПринять или отклонить: " . leadUrl($d, $l) : '');
}
function isDue(array $l, int $now): bool { return $l['at'] >= $now - 86400 && $l['try'] < 6 && $l['last'] <= $now - 60 * (2 ** $l['try'] - 1); }
/** Отправляет то, что ещё не дошло. Не вышло: повторит при следующих заходах на сайт, до 6 раз за сутки. */
function flushQueue(): void {
    $now = time(); $work = [];
    // обычный заход на сайт: отправлять нечего, файл не трогаем
    $d = db(); $all = array_keys(targets($d));
    if (!array_filter($d['leads'], fn($l) => isDue($l, $now) && array_diff($all, $l['done']))) return;
    $snap = db(function (array &$d) use ($now, &$work) {
        $all = array_keys(targets($d));
        foreach ($d['leads'] as &$l) {
            if (!isDue($l, $now)) continue;
            $left = array_values(array_diff($all, $l['done']));
            if (!$left) continue;
            $l['try']++; $l['last'] = $now;
            $work[] = [$l, $left];
            if (count($work) >= 3) break;
        }
        return $d;
    });
    $to = targets($snap);
    foreach ($work as [$l, $left]) {
        $good = []; $bad = '';
        foreach ($left as $k) {
            [$ch, $cfg, $id] = $to[$k];
            $e = deliver($ch, $cfg, $id, leadText($snap, $l, !empty($cfg['short'])));
            if ($e === '') $good[] = $k; else $bad = $e;
        }
        db(function (array &$d) use ($l, $good, $bad) {
            foreach ($d['leads'] as &$x) if ($x['id'] === $l['id']) { $x['done'] = array_values(array_unique(array_merge($x['done'], $good))); $x['bad'] = $bad; }
        });
    }
}
// ответ посетителю уходит сразу, сообщения отправляем уже после него
function answer(array $j, int $code = 200): void {
    $s = (string) json_encode($j, JSON_UNESCAPED_UNICODE);
    ignore_user_abort(true);
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    if (function_exists('fastcgi_finish_request')) { echo $s; fastcgi_finish_request(); return; }
    header('Content-Length: ' . strlen($s)); header('Connection: close');
    echo $s;
    if (function_exists('litespeed_finish_request')) { litespeed_finish_request(); return; }
    while (ob_get_level()) ob_end_flush();
    flush();
}

// ───── заявка с сайта ─────
function takeLead(): void {
    global $C;
    $b = json_decode((string) file_get_contents('php://input', false, null, 0, 20000), true);
    if (!is_array($b)) { answer(['ok' => false, 'message' => 'Заявка не дошла целиком. Попробуйте ещё раз.'], 400); return; }
    if (line(pick($b, 'site'), 10) !== '') { answer(['ok' => true]); return; } // поле видят только роботы
    $phone = line(pick($b, 'phone'), 30);
    if (strlen((string) preg_replace('/\D/', '', $phone)) < 10) { answer(['ok' => false, 'message' => 'Проверьте номер телефона.'], 400); return; }
    if (empty($b['agree'])) { answer(['ok' => false, 'message' => 'Нужно согласие на обработку данных.'], 400); return; }
    $day = line(pick($b, 'date'), 10); $t = line(pick($b, 'time'), 5); $who = line(pick($b, 'master'), 40);
    if ($day !== '' && (!preg_match('/^\d{4}-\d\d-\d\d$/', $day) || $day < date('Y-m-d') || $day > date('Y-m-d', time() + 60 * 86400))) { answer(['ok' => false, 'message' => 'Выберите другой день.'], 400); return; }
    if ($t !== '' && !preg_match('/^([01]\d|2[0-3]):00$/', $t)) { answer(['ok' => false, 'message' => 'Выберите другое время.'], 400); return; }
    if ($day !== '' && $t !== '' && strtotime("$day $t") < time()) { answer(['ok' => false, 'message' => 'Это время уже прошло, выберите другое.'], 400); return; }
    if ($C['staff'] && $who !== '' && !in_array($who, $C['staff'], true)) $who = '';
    $l = ['id' => bin2hex(random_bytes(5)), 'key' => bin2hex(random_bytes(12)), 'at' => time(), 'st' => 'new', 'name' => line(pick($b, 'name'), 60), 'phone' => $phone,
        'svc' => line(pick($b, 'svc'), 120), 'master' => $who, 'date' => $day, 'time' => $t, 'h' => 1, 'when' => line(pick($b, 'when'), 60), 'text' => cut(pick($b, 'text'), 1500), 'done' => [], 'try' => 0, 'last' => 0, 'bad' => ''];
    if ($l['text'] === '') $l['text'] = implode("\n", array_filter([$l['svc'], $l['when'], $l['name'], $phone]));
    $r = db(function (array &$d) use ($l, $C) {
        $hour = (int) (time() / 3600);
        $ip = substr(hash('sha256', pick($_SERVER, 'REMOTE_ADDR') . __DIR__), 0, 12);
        $d['ip'] = array_filter($d['ip'], fn($x) => $x[0] === $hour);
        $n = ($d['ip'][$ip][1] ?? 0) + 1;
        $d['ip'][$ip] = [$hour, $n];
        if ($n > 10 || array_sum(array_column($d['ip'], 1)) > 120) return 'slow';
        if ($C['busy'] && $l['date'] !== '' && $l['time'] !== '' && isBusy($d, $l['date'], $l['time'], $l['master'])) return 'busy';
        $d['leads'] = array_values(array_filter($d['leads'], fn($x) => $x['at'] > time() - KEEP_DAYS * 86400));
        $d['leads'][] = $l;
        return 'ok';
    });
    if ($r === 'slow') { answer(['ok' => false, 'message' => 'Слишком много заявок подряд. Позвоните нам, пожалуйста.'], 429); return; }
    if ($r === 'busy') { answer(['ok' => false, 'error' => 'busy'], 409); return; }
    answer(['ok' => true]);
    flushQueue();
}

// ───── страницы ─────
function page(string $title, string $html): void {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    echo '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . h($title) . '</title><style>
*{box-sizing:border-box;margin:0}body{font:17px/1.5 system-ui,sans-serif;color:#1b1c1e;background:#f3f4f5;padding:24px 16px 60px}main{max-width:720px;margin:0 auto;display:grid;gap:20px}
h1{font-size:26px;line-height:1.2}h2{font-size:20px}section{background:#fff;border:1px solid #d9dbde;border-radius:10px;padding:20px;display:grid;gap:14px}
.l{border-top:1px solid #e3e5e7;padding-top:14px;display:grid;gap:8px}.t{white-space:pre-line;overflow-wrap:anywhere}small,.m{color:#5b6067;font-size:15px}a{color:#1a4fa0}
form{display:flex;flex-wrap:wrap;gap:8px;align-items:end}label{display:grid;gap:4px;font-size:15px;flex:1 1 150px}label.c{display:flex;gap:8px;align-items:center;flex:1 1 100%}
input,select,button,textarea{font:inherit;min-height:44px;padding:8px 12px;border:1px solid #aeb3b9;border-radius:8px;background:#fff;color:inherit;width:100%}input[type=checkbox]{width:20px;min-height:20px}
button{width:auto;cursor:pointer;background:#1b1c1e;color:#fff;border-color:#1b1c1e}button.g{background:#fff;color:#1b1c1e}.n{padding:12px 14px;border-radius:8px;background:#fff4d6}.b{font-weight:600}</style><main>' . $html . '</main></html>';
}
function csrf(): string { return '<input type="hidden" name="csrf" value="' . h($_SESSION['csrf'] ?? '') . '">'; }
function stName(string $s): string { return ['new' => 'Новая', 'ok' => 'Принята', 'no' => 'Отклонена'][$s] ?? $s; }
function findLead(array $d, $id, $key): ?array {
    foreach ($d['leads'] as $l) if (is_string($id) && is_string($key) && $l['id'] === $id && hash_equals($l['key'], $key)) return $l;
    return null;
}
function leadButtons(array $l, string $extra): string {
    $o = ''; for ($i = 1; $i <= 8; $i++) $o .= '<option value="' . $i . '"' . ((int) $l['h'] === $i ? ' selected' : '') . '>' . $i . ' ч</option>';
    return '<form method="post">' . $extra . ($l['time'] !== '' ? '<label>Сколько времени занять<select name="h">' . $o . '</select></label>' : '') . '<button name="st" value="ok">' . ($l['st'] === 'ok' ? 'Сохранить' : 'Принять') . '</button>' . ($l['st'] !== 'no' ? '<button class="g" name="st" value="no">Отклонить и освободить время</button>' : '') . '</form>';
}
function setLead(string $id, string $st, int $hours): void {
    db(function (array &$d) use ($id, $st, $hours) { foreach ($d['leads'] as &$l) if ($l['id'] === $id) { if (in_array($st, ['ok', 'no'], true)) $l['st'] = $st; if ($hours) $l['h'] = max(1, min(8, $hours)); } });
}
function tel(string $p): string { return '<a href="tel:' . h(preg_replace('/[^\d+]/', '', $p)) . '">' . h($p) . '</a>'; }

// ссылка из сообщения: заявка одному человеку, без пароля, но с длинным ключом. Меняет что-то только нажатие кнопки
function leadPage(): void {
    $l = findLead(db(), $_GET['z'] ?? '', $_GET['k'] ?? '');
    if (!$l) { http_response_code(404); page('Заявка', '<h1>Заявка не найдена</h1><p>Возможно, она старше года и уже удалена.</p>'); return; }
    if ($_SERVER['REQUEST_METHOD'] === 'POST') { setLead($l['id'], (string) ($_POST['st'] ?? ''), (int) ($_POST['h'] ?? 0)); header('Location: ?z=' . $l['id'] . '&k=' . $l['key'], true, 303); return; }
    $d = db();
    $rate = $l['st'] === 'ok' && $l['master'] !== '' ? '<section><h2>После визита</h2><p>Отправьте гостю эту ссылку. Он поставит оценку мастеру, и она появится на сайте, когда их наберётся три.</p><p class="t">' . h(leadUrl($d, $l, 'o')) . '</p></section>' : '';
    page('Заявка', '<h1>' . stName($l['st']) . ' заявка</h1><section><p class="t">' . h($l['text']) . '</p><p>Перезвонить: ' . tel($l['phone']) . '</p>' . leadButtons($l, '') . '</section>' . $rate);
}
// оценка мастера: одна на заявку, только по ссылке после визита
function ratePage(): void {
    $l = findLead(db(), $_GET['o'] ?? '', $_GET['k'] ?? '');
    if (!$l || $l['master'] === '' || $l['st'] !== 'ok') { http_response_code(404); page('Оценка', '<h1>Ссылка не работает</h1>'); return; }
    if ($l['date'] !== '' && strtotime($l['date'] . ' ' . ($l['time'] ?: '00:00')) > time()) { page('Оценка', '<h1>Оценку можно поставить после визита</h1>'); return; }
    $n = (int) ($_POST['n'] ?? 0);
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && $n >= 1 && $n <= 5) {
        db(function (array &$d) use ($l, $n) { $d['rate'][$l['id']] = ['m' => $l['master'], 'n' => $n, 't' => cut($_POST['t'] ?? '', 600), 'at' => time()]; });
        page('Спасибо', '<h1>Спасибо, оценка сохранена</h1>'); return;
    }
    $o = ''; foreach ([5 => 'Отлично', 4 => 'Хорошо', 3 => 'Нормально', 2 => 'Плохо', 1 => 'Очень плохо'] as $v => $t) $o .= "<option value=\"$v\">$v, $t</option>";
    page('Оценка', '<h1>Как прошёл визит?</h1><section><p>Мастер: ' . h($l['master']) . '</p><form method="post"><label>Оценка<select name="n">' . $o . '</select></label><label style="flex-basis:100%">Что понравилось или нет. Увидит только администратор<textarea name="t" rows="4" maxlength="600"></textarea></label><button>Отправить</button></form></section>');
}
function agreePage(): void {
    global $C;
    $org = db()['org'] ?: $C['name'];
    page('Согласие на обработку персональных данных', '<h1>Согласие на обработку персональных данных</h1><section><p>Отправляя заявку и ставя отметку о согласии, я даю согласие оператору: ' . h($org) . '.</p>
<p><span class="b">Какие данные:</span> имя, номер телефона и то, что я написал в заявке.</p><p><span class="b">Зачем:</span> связаться со мной, подтвердить и провести запись или заказ.</p>
<p><span class="b">Что с ними делают:</span> собирают, записывают, хранят, используют и удаляют, в том числе автоматически. Уведомление о заявке оператор получает через почту или мессенджер, который выбрал сам.</p>
<p><span class="b">Сколько хранят:</span> до ' . KEEP_DAYS . ' дней с даты заявки, потом она удаляется.</p><p>Согласие можно отозвать в любой момент: позвоните или напишите оператору по контактам на сайте, и данные удалят.</p><p><a href="?politika">Политика обработки персональных данных</a></p></section>');
}
// политика: по закону её публикует каждый, кто собирает данные через сайт. Согласие от неё отдельно
function policyPage(): void {
    global $C;
    $org = db()['org'] ?: $C['name'];
    $to = implode(', ', array_filter([$C['phone'], $C['addr']]));
    $out = ($C['map'] ? ' Картинки карты браузер загружает с серверов OpenStreetMap или 2ГИС, при этом они видят IP-адрес.' : '') . ($C['gfonts'] ? ' Шрифты браузер загружает с серверов Google, при этом они видят IP-адрес.' : '');
    page('Политика обработки персональных данных', '<h1>Политика обработки персональных данных</h1><section><p><span class="b">Кто отвечает за данные:</span> ' . h($org) . ($to !== '' ? '. Контакты: ' . h($to) : '') . '.</p>
<p><span class="b">Чьи данные и какие:</span> посетителей сайта, которые оставили заявку: имя, номер телефона и то, что человек написал сам. Данные о здоровье и другие особые сведения писать в заявке не нужно.</p>
<p><span class="b">Зачем:</span> перезвонить, подтвердить и провести запись или заказ. Для рекламы и рассылок данные не используются.</p>
<p><span class="b">На каком основании:</span> согласие, которое человек даёт отдельной отметкой в форме. <a href="?soglasie">Текст согласия</a>.</p>
<p><span class="b">Что с ними делают:</span> собирают, записывают, хранят, используют и удаляют, в том числе автоматически. Заявки хранятся на хостинге сайта. Уведомление о заявке приходит оператору через почту или мессенджер, который он выбрал.</p>
<p><span class="b">Сколько хранят:</span> до ' . KEEP_DAYS . ' дней с даты заявки или до отзыва согласия.</p>
<p><span class="b">Как защищают:</span> список заявок закрыт паролем, файл с ними не открывается из браузера.</p>
<p><span class="b">Технические данные:</span> чтобы остановить спам, сайт на час запоминает зашифрованный отпечаток IP-адреса.' . $out . '</p>
<p><span class="b">Ваши права:</span> можно узнать, какие данные хранятся, исправить их, отозвать согласие и потребовать удаления. Для этого позвоните или напишите по контактам выше.</p></section>');
}

function connectForm(string $ch, array $to): string {
    $how = ['max' => 'Нужен бот в MAX. Его заводит ИП, самозанятый или компания на business.max.ru, проверка до двух рабочих дней. Токен бота вставьте сюда.',
        'tg' => 'Создайте бота в @BotFather и вставьте его токен. Российские хостинги часто не могут достучаться до Telegram, поэтому подключите ещё один способ.',
        'vk' => 'В сообществе: Управление, «Работа с API», создайте ключ с доступом к сообщениям. Там же включите сообщения сообщества.'][$ch];
    $s = '<div class="l"><h2>' . NAMES[$ch] . '</h2>';
    if (empty($to['token'])) return $s . '<p class="m">' . $how . '</p><form method="post">' . csrf() . '<input type="hidden" name="do" value="token"><input type="hidden" name="ch" value="' . $ch . '"><label>Токен<input name="token" autocomplete="off" required></label>' . ($ch === 'tg' ? '<label>Адрес пересылки, если есть<input name="base" placeholder="https://…"></label>' : '') . '<button>Подключить</button></form></div>';
    foreach ($to['ids'] ?? [] as $id => $n) $s .= '<form method="post">' . csrf() . '<input type="hidden" name="do" value="drop"><input type="hidden" name="ch" value="' . $ch . '"><input type="hidden" name="id" value="' . h($id) . '"><span style="flex:1">Получает: ' . h($n) . '</span><button class="g">Убрать</button></form>';
    $s .= '<p class="m">Чтобы добавить получателя, пусть он напишет ' . ($ch === 'vk' ? 'сообществу' : 'боту' . (empty($to['bot']) ? '' : ' ' . h($to['bot']))) . ' код <b>' . h($to['code']) . '</b>, потом нажмите «Найти».</p><form method="post">' . csrf() . '<input type="hidden" name="ch" value="' . $ch . '"><button name="do" value="find">Найти</button><button class="g" name="do" value="short">' . (empty($to['short']) ? 'Не писать имя и телефон в сообщении' : 'Писать имя и телефон в сообщении') . '</button><button class="g" name="do" value="off">Отключить ' . NAMES[$ch] . '</button></form>';
    return $s . '</div>';
}
/** Кто написал боту код: [id => имя] */
function whoWrote(string $ch, array $to, string &$err): array {
    $r = $ch === 'tg' ? api('tg', $to, 'getUpdates', ['limit' => 100]) : ($ch === 'vk' ? api('vk', $to, 'messages.getConversations', ['count' => 50, 'extended' => 1]) : api('max', $to, 'updates?timeout=1&limit=100'));
    if ($err = why($ch, $r)) return [];
    $out = []; $j = $r['j'];
    $hit = fn($t) => strpos((string) $t, (string) $to['code']) !== false;
    if ($ch === 'tg') foreach ($j['result'] ?? [] as $u) { $m = $u['message'] ?? []; if ($hit($m['text'] ?? '')) $out[(string) $m['chat']['id']] = line($m['chat']['title'] ?? trim(($m['from']['first_name'] ?? '') . ' ' . ($m['from']['last_name'] ?? '')), 60); }
    if ($ch === 'max') foreach ($j['updates'] ?? [] as $u) { $m = $u['message'] ?? []; if ($hit($m['body']['text'] ?? '') && isset($m['sender']['user_id'])) $out[(string) $m['sender']['user_id']] = line($m['sender']['name'] ?? $m['sender']['first_name'] ?? 'получатель', 60); }
    if ($ch === 'vk') {
        $names = []; foreach ($j['response']['profiles'] ?? [] as $p) $names[$p['id']] = $p['first_name'] . ' ' . $p['last_name'];
        foreach ($j['response']['items'] ?? [] as $i) { $m = $i['last_message'] ?? []; if ($hit($m['text'] ?? '') && ($m['from_id'] ?? 0) > 0) $out[(string) $m['from_id']] = line($names[$m['from_id']] ?? 'получатель', 60); }
    }
    return $out;
}

function admin(): void {
    global $C;
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' || pick($_SERVER, 'HTTP_X_FORWARDED_PROTO') === 'https';
    session_name('zayavka');
    session_set_cookie_params(['lifetime' => 0, 'path' => strtok((string) $_SERVER['REQUEST_URI'], '?'), 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
    ini_set('session.use_strict_mode', '1');
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    $post = $_SERVER['REQUEST_METHOD'] === 'POST';
    if ($post && !hash_equals($_SESSION['csrf'], (string) ($_POST['csrf'] ?? ''))) { http_response_code(403); page('Вход', '<h1>Страница устарела</h1><p><a href="?">Открыть заново</a></p>'); return; }
    $d = db(); $first = $d['pass'] === ''; $say = '';
    // сменили пароль: все прежние входы закрываются
    $mark = substr(hash('sha256', $d['pass']), 0, 16);
    $in = !$first && hash_equals($mark, (string) ($_SESSION['in'] ?? ''));

    if (!$in) {
        if ($post) {
            $now = time(); $p = (string) ($_POST['pass'] ?? '');
            // попытку записываем до проверки: параллельные запросы не обойдут предел
            $many = db(function (array &$x) use ($now) { $x['fails'] = array_values(array_filter($x['fails'], fn($t) => $t > $now - 900)); if (count($x['fails']) >= 10) return true; $x['fails'][] = $now; return false; });
            if ($many) $say = 'Слишком много попыток. Подождите 15 минут.';
            elseif ($first && ($C['code'] === '' || !hash_equals((string) $C['code'], trim((string) ($_POST['code'] ?? ''))))) $say = 'Код не подошёл. Он в файле «Как поставить».';
            elseif ($first && mb_strlen($p) < 8) $say = 'Пароль слишком короткий: нужно от 8 знаков.';
            elseif (!$first && !password_verify($p, $d['pass'])) $say = 'Пароль не подошёл.';
            else {
                $hash = $first ? password_hash($p, PASSWORD_DEFAULT) : $d['pass'];
                $host = (string) preg_replace('/[^a-z0-9.:-]/i', '', (string) $_SERVER['HTTP_HOST']);
                $url = ($https ? 'https://' : 'http://') . $host . strtok((string) $_SERVER['REQUEST_URI'], '?');
                db(function (array &$x) use ($hash, $url) { $x['pass'] = $hash; $x['url'] = $url; $x['fails'] = []; });
                session_regenerate_id(true);
                $_SESSION['in'] = substr(hash('sha256', $hash), 0, 16);
                header('Location: ?', true, 303); return;
            }
        }
        page('Вход', '<h1>Заявки «' . h($C['name']) . '»</h1><section>' . ($say ? '<p class="n">' . h($say) . '</p>' : '') . '<form method="post">' . csrf() . ($first ? '<label>Код из файла «Как поставить»<input name="code" autocomplete="off" required></label><label>Придумайте пароль<input type="password" name="pass" autocomplete="new-password" minlength="8" required></label>' : '<label>Пароль<input type="password" name="pass" autocomplete="current-password" required></label>') . '<button>Войти</button></form></section>');
        return;
    }

    if ($post) {
        $do = (string) ($_POST['do'] ?? ''); $ch = (string) ($_POST['ch'] ?? ''); $to = $d['to'][$ch] ?? [];
        $save = function (callable $f) use ($ch) { db(function (array &$x) use ($f, $ch) { $t = $x['to'][$ch] ?? []; $t = $f($t); if ($t === null) unset($x['to'][$ch]); else $x['to'][$ch] = $t; }); };
        if ($do === 'lead') setLead((string) ($_POST['id'] ?? ''), (string) ($_POST['st'] ?? ''), (int) ($_POST['h'] ?? 0));
        elseif ($do === 'close') {
            $day = (string) ($_POST['date'] ?? ''); $t = (string) ($_POST['time'] ?? ''); $m = line($_POST['master'] ?? '', 40);
            if (preg_match('/^\d{4}-\d\d-\d\d$/', $day)) db(function (array &$x) use ($day, $t, $m) { $x['off'] = array_values(array_filter($x['off'], fn($o) => $o['date'] >= date('Y-m-d'))); $x['off'][] = ['date' => $day, 'time' => preg_match('/^\d\d:00$/', $t) ? $t : '', 'master' => $m]; });
        } elseif ($do === 'open') db(function (array &$x) { $s = (string) ($_POST['o'] ?? ''); $x['off'] = array_values(array_filter($x['off'], fn($o) => implode('|', $o) !== $s)); });
        elseif ($do === 'org') db(function (array &$x) { $x['org'] = line($_POST['org'] ?? '', 300); });
        elseif ($do === 'out') { $_SESSION = []; session_destroy(); header('Location: ?', true, 303); return; }
        elseif ($do === 'mail') {
            $m = filter_var(trim((string) ($_POST['mail'] ?? '')), FILTER_VALIDATE_EMAIL);
            if (!$m) $say = 'Проверьте адрес почты.'; else db(function (array &$x) use ($m) { $x['to']['mail']['ids'][$m] = $m; });
        } elseif ($do === 'drop' && isset(NAMES[$ch])) $save(function ($t) { unset($t['ids'][(string) ($_POST['id'] ?? '')]); return $t; });
        elseif ($do === 'token' && in_array($ch, ['max', 'tg', 'vk'], true)) {
            $n = ['token' => (string) preg_replace('/\s+/', '', (string) ($_POST['token'] ?? '')), 'code' => (string) random_int(100000, 999999), 'ids' => []];
            $base = trim((string) ($_POST['base'] ?? '')); if ($ch === 'tg' && preg_match('~^https://[^\s/]+~', $base)) $n['base'] = $base;
            $r = $ch === 'tg' ? api('tg', $n, 'getMe') : ($ch === 'vk' ? api('vk', $n, 'groups.getById') : api('max', $n, 'me'));
            if ($say = why($ch, $r)); else { $n['bot'] = $ch === 'tg' ? '@' . line($r['j']['result']['username'] ?? '', 60) : ($ch === 'max' ? line($r['j']['name'] ?? $r['j']['first_name'] ?? '', 60) : ''); $save(fn($t) => $n); }
        } elseif ($do === 'find' && !empty($to['token'])) {
            $err = ''; $new = whoWrote($ch, $to, $err);
            if ($err) $say = $err; elseif (!$new) $say = 'Сообщения с кодом пока нет. Напишите код и нажмите «Найти» ещё раз.';
            else {
                $save(function ($t) use ($new) { $t['ids'] = $new + ($t['ids'] ?? []); $t['code'] = (string) random_int(100000, 999999); return $t; });
                foreach ($new as $id => $n) if ($e = deliver($ch, $to, (string) $id, 'Готово: сюда будут приходить заявки с сайта «' . $C['name'] . '».')) $say = $e;
                if (!$say) $say = 'Подключено: ' . implode(', ', $new) . '. Проверочное сообщение отправлено.';
            }
        } elseif ($do === 'short' && $to) $save(function ($t) { $t['short'] = empty($t['short']); return $t; });
        elseif ($do === 'off') $save(fn($t) => null);
        if ($say === '') { header('Location: ?', true, 303); return; }
        $d = db();
    }

    $leads = array_reverse($d['leads']); $out = '';
    foreach (array_slice($leads, 0, 60) as $l) {
        $miss = targets($d) && array_diff(array_keys(targets($d)), $l['done']) && $l['bad'] ? '<p class="n">Не всем дошло. ' . h($l['bad']) . '</p>' : '';
        $out .= '<div class="l"><p><span class="b">' . stName($l['st']) . '</span> <small>' . date('d.m.Y H:i', $l['at']) . '</small></p><p class="t">' . h($l['text']) . '</p><p>' . tel($l['phone']) . '</p>' . $miss . leadButtons($l, csrf() . '<input type="hidden" name="do" value="lead"><input type="hidden" name="id" value="' . h($l['id']) . '">') . ($l['st'] === 'ok' && $l['master'] !== '' ? '<p><a href="' . h(leadUrl($d, $l)) . '">Ссылка для оценки мастера</a></p>' : '') . '</div>';
    }
    $times = '<option value="">Весь день</option>'; for ($i = 7; $i < 24; $i++) $times .= '<option>' . sprintf('%02d:00', $i) . '</option>';
    $ms = ''; foreach ($C['staff'] as $m) $ms .= '<option>' . h($m) . '</option>';
    $off = '';
    foreach ($d['off'] as $o) if ($o['date'] >= date('Y-m-d')) $off .= '<form method="post">' . csrf() . '<input type="hidden" name="o" value="' . h(implode('|', $o)) . '"><span style="flex:1">' . h(date('d.m', (int) strtotime($o['date'])) . ', ' . ($o['time'] ?: 'весь день') . ($o['master'] ? ', ' . $o['master'] : '')) . '</span><button class="g" name="do" value="open">Открыть снова</button></form>';
    $rates = ''; foreach (array_reverse($d['rate']) as $r) if ($r['t'] !== '') $rates .= '<div class="l"><p>' . h($r['m']) . ': ' . (int) $r['n'] . ' из 5</p><p class="t">' . h($r['t']) . '</p></div>';
    $mail = ''; foreach ($d['to']['mail']['ids'] ?? [] as $id => $n) $mail .= '<form method="post">' . csrf() . '<input type="hidden" name="do" value="drop"><input type="hidden" name="ch" value="mail"><input type="hidden" name="id" value="' . h($id) . '"><span style="flex:1">Получает: ' . h($n) . '</span><button class="g">Убрать</button></form>';
    page('Заявки', '<h1>Заявки «' . h($C['name']) . '»</h1>' . ($say ? '<p class="n">' . h($say) . '</p>' : '') . (targets($d) ? '' : '<p class="n">Заявки пока никуда не приходят, только копятся здесь. Подключите мессенджер или почту ниже.</p>') . ($d['org'] !== '' ? '' : '<p class="n">В согласии и политике пока только название. Впишите внизу страницы ИП или компанию и ИНН.</p>')
        . '<section><h2>Заявки</h2>' . ($out ?: '<p class="m">Пока ни одной.</p>') . '</section>'
        . ($C['busy'] ? '<section><h2>Закрыть время</h2><p class="m">Записали кого-то по телефону или выходной: закройте время, и на сайте его не выберут.</p><form method="post">' . csrf() . '<label>День<input type="date" name="date" required min="' . date('Y-m-d') . '"></label><label>Время<select name="time">' . $times . '</select></label>' . ($ms ? '<label>Кто<select name="master"><option value="">Все</option>' . $ms . '</select></label>' : '') . '<button name="do" value="close">Закрыть</button></form>' . $off . '</section>' : '')
        . '<section><h2>Куда присылать заявки</h2><p class="m">Лучше подключить два способа: если один не сработает, заявка придёт вторым. Здесь она останется в любом случае.</p>' . connectForm('max', $d['to']['max'] ?? []) . connectForm('tg', $d['to']['tg'] ?? []) . connectForm('vk', $d['to']['vk'] ?? [])
        . '<div class="l"><h2>Почта</h2>' . $mail . '<form method="post">' . csrf() . '<label>Адрес<input type="email" name="mail" required></label><button name="do" value="mail">Добавить</button></form><p class="m">Первое письмо может попасть в «Спам».</p></div></section>'
        . ($rates ? '<section><h2>Что пишут о мастерах</h2>' . $rates . '</section>' : '')
        . '<section><h2>Согласие на обработку данных</h2><p class="m">Впишите, кто отвечает за данные: ИП или компания, ИНН, адрес. Это появится в <a href="?soglasie">тексте согласия</a> и в <a href="?politika">политике</a>.</p><form method="post">' . csrf() . '<label>Оператор<input name="org" maxlength="300" value="' . h($d['org']) . '"></label><button name="do" value="org">Сохранить</button></form></section>'
        . '<form method="post">' . csrf() . '<button class="g" name="do" value="out">Выйти</button></form>');
}

try {
    if (isset($_GET['busy'])) {
        $d = db(); $r = [];
        foreach ($d['rate'] as $x) { $r[$x['m']]['s'] = ($r[$x['m']]['s'] ?? 0) + $x['n']; $r[$x['m']]['n'] = ($r[$x['m']]['n'] ?? 0) + 1; }
        answer(['ok' => true, 'busy' => (object) busyMap($d), 'rate' => (object) array_map(fn($x) => ['a' => round($x['s'] / $x['n'], 1), 'n' => $x['n']], $r)]);
        flushQueue();
    } elseif (isset($_GET['z'])) leadPage();
    elseif (isset($_GET['o'])) ratePage();
    elseif (isset($_GET['soglasie'])) agreePage();
    elseif (isset($_GET['politika'])) policyPage();
    elseif ($_SERVER['REQUEST_METHOD'] === 'POST' && stripos((string) pick($_SERVER, 'CONTENT_TYPE'), 'application/json') === 0) takeLead();
    else admin();
} catch (Throwable $e) {
    error_log('zayavka: ' . $e->getMessage());
    if (!headers_sent()) stripos((string) pick($_SERVER, 'CONTENT_TYPE'), 'application/json') === 0 || isset($_GET['busy']) ? answer(['ok' => false, 'message' => 'Заявка не отправилась.'], 500) : page('Ошибка', '<h1>Не получилось</h1><p>' . h($e instanceof RuntimeException ? $e->getMessage() : 'Проверьте права на папку сайта и версию PHP.') . '</p>');
}
