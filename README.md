<div align="center">

# Витрина

**Находит заведения без сайта, заранее делает им демо-сайт и помогает написать владельцу.**

Поиск по Яндекс Картам и 2ГИС · CRM-воронка · проверка сайтов · генератор демо-сайтов · готовые сообщения · расширение для браузера

[![Скачать для Windows](https://img.shields.io/badge/Скачать_для_Windows-Vitrina--Setup.exe-e8a33d?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-Setup.exe)
[![Mac на M1–M4](https://img.shields.io/badge/Mac_на_M1–M4-.dmg-e8a33d?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-mac-arm64.dmg)
[![Mac на Intel](https://img.shields.io/badge/Mac_на_Intel-.dmg-e8a33d?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-mac-x64.dmg)
[![Linux](https://img.shields.io/badge/Linux-.AppImage-e8a33d?style=for-the-badge&logo=linux&logoColor=white)](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-linux-x86_64.AppImage)

[![Последняя версия](https://img.shields.io/github/v/release/wlzcaq-crypto/vitrina?label=версия&color=1d1d1f)](https://github.com/wlzcaq-crypto/vitrina/releases/latest)
[![Сборка](https://img.shields.io/github/actions/workflow/status/wlzcaq-crypto/vitrina/release.yml?label=сборка)](https://github.com/wlzcaq-crypto/vitrina/actions/workflows/release.yml)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-1d1d1f)
![macOS 11+](https://img.shields.io/badge/macOS-11%2B-1d1d1f)
![Linux](https://img.shields.io/badge/Linux-x86__64-1d1d1f)

<img src="docs/screens/board.png" alt="Воронка: карточки заведений по статусам" width="900">

Скачивая и устанавливая Витрину, вы принимаете [условия пользования](public/terms.md).

</div>

---

## Зачем это

У тысяч барбершопов, кофеен, салонов и автосервисов есть отличный рейтинг на картах, но нет сайта, или он не открывается на телефоне. Витрина находит такие места, оценивает, насколько они «горячие», собирает по ним готовый демо-сайт и подсказывает, что написать владельцу. Остаётся отправить сообщение и показать результат.

## Что умеет

### 🔎 Поиск заведений
- Яндекс Карты и 2ГИС через обычный браузер, как человек: без платных API. Можно искать сразу по двум картам, дубли склеиваются.
- Контакты, мессенджеры, рейтинг, часы работы, фото, товары и цены, онлайн-запись.
- Фильтры: «нет сайта», «только соцсети», «плохой сайт», «без записи», рейтинг, отзывы. Сети пропускаются автоматически (по одинаковому названию в городе, общему сайту и выдаче карт).
- Чёрный список и подсказка города.

### 📋 CRM-воронка
- Карточки, таблица и доска с перетаскиванием: Новые → В работе → Демо готово → Отправлено → Ответили → Сделка.
- Оценка потенциала 0–100 у каждого заведения, карта лидов, напоминания «пора написать ещё раз».
- Экспорт в Excel, автоматические резервные копии базы.

### 🩺 Проверка сайтов
- Скоринг сайта 0–100: открывается ли, есть ли HTTPS, адаптивность, свежесть, кнопки записи.
- Проверка на телефоне в 4 размерах экрана с протыкиванием кнопок.
- Аудит сайта в PDF, чтобы показать владельцу проблемы.

### 🎨 Демо-сайты
- 9 шаблонов под ниши: барбершоп, маникюр, салон красоты, кафе, пекарня, фитнес, йога, автосервис, универсальный.
- 61 сочетание палитр и шрифтов, стиль подбирается под характер заведения.
- Нарисованный предмет ниши, блоки разного размера, анимации и свечение.
- Форма записи в WhatsApp или Telegram (раздел → услуга → мастер), корзина для кафе и пекарен.
- Тексты от лица владельца с конкретными цифрами (через нейросеть: DeepSeek, ChatGPT, Claude, Gemini или любой свой сервис по адресу и ключу; без ключа работают шаблоны).
- Публикация в один клик на бесплатный Vercel, видео-превью сайта 60 fps.

<div align="center"><img src="docs/screens/sites.jpg" alt="Варианты оформления демо-сайтов под разные ниши" width="900"></div>

### 💬 Сообщения
- Подходы «Покажу готовое», «Проблема», «Автоматизация», «Опыт», «Готовое + проблема», кнопка «Коротко».
- В текст попадают слабые места из отзывов и конкуренты рядом.
- Готовые ответы на 10 частых возражений.
- Кнопка мессенджера открывает чат с уже вставленным текстом. Авторассылку включаете вы сами, за согласие получателей и правила мессенджеров отвечаете тоже вы.

### 🤝 Сделка и деньги
- Цена, предоплата, срок, абонплата за поддержку; счёт на предоплату и остаток, шаблон договора.
- Статистика: сколько отправлено, ответили, сделок и денег, какие ниши и тексты работают лучше.
- Сборщик заявок и открытий демо в Vercel с уведомлениями в Telegram.

<div align="center">
<img src="docs/screens/deal.png" alt="Карточка сделки: условия, счета, договор" width="440">
<img src="docs/screens/stats.png" alt="Статистика по воронке и нишам" width="440">
</div>

### 🧩 И ещё
- **Расширение для браузера** (Opera GX, Chrome, Edge): оценка любой точки прямо на Яндекс Картах, свои точки метками, помощник в WhatsApp Web и Telegram Web.
- **Статус в Discord** «Играет в Storefront Tycoon» со счётчиком воронки.

---

## Установка

### Windows
1. Скачайте **[Vitrina-Setup.exe](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-Setup.exe)**.
2. Запустите. Если Windows покажет синее окно «Система Windows защитила ваш компьютер», нажмите **Подробнее → Выполнить в любом случае** (у программы нет платной цифровой подписи).
3. Установщик поставит Витрину без прав администратора в `%LOCALAPPDATA%\Vitrina` и сделает ярлык на рабочем столе и в «Пуске».

Нужен Windows 10 или 11. WebView2 установщик докачает сам, если его нет.

**Данные** (база, ключи, демо-сайты) хранятся в `%LOCALAPPDATA%\Vitrina\data` и при обновлениях не трогаются. Если раньше Витрина запускалась из папки `vitrina` на рабочем столе, при первом запуске её `data\` скопируется сама, оригинал останется на месте.

### macOS
1. Скачайте файл под свой Mac: **[Vitrina-mac-arm64.dmg](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-mac-arm64.dmg)** для M1, M2, M3, M4 или **[Vitrina-mac-x64.dmg](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-mac-x64.dmg)** для Mac на Intel (какой у вас, видно в  → «Об этом Mac»: «Чип Apple» или «Процессор Intel»).
2. Откройте `.dmg` и перетащите **Vitrina** в папку **Программы**.
3. Первый запуск. У программы нет платной подписи Apple, поэтому macOS её сначала не пустит:
   - откройте Vitrina двойным кликом, появится окно «Не удалось проверить…» или «Apple не может проверить…», нажмите **Готово** (или **Отмена**);
   - откройте ** → Системные настройки → Конфиденциальность и безопасность**, прокрутите вниз до строки про Vitrina и нажмите **Всё равно открыть**, затем подтвердите паролем;
   - дальше программа открывается как обычно.

   Если macOS пишет «Программа повреждена и не может быть открыта», выполните один раз в Терминале и откройте снова:
   ```
   xattr -cr /Applications/Vitrina.app
   ```
4. Для поиска по картам нужен Google Chrome (или Microsoft Edge, Chromium, Яндекс Браузер) в папке «Программы».

Данные: `~/Library/Application Support/Vitrina`. Обновления ставятся кнопкой в программе, повторно разрешать запуск не нужно.

### Linux
- **[Vitrina-linux-x86_64.AppImage](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-linux-x86_64.AppImage)** — работает в любом дистрибутиве: сделайте файл исполняемым (`chmod +x Vitrina-linux-x86_64.AppImage` или «Свойства → Разрешить запуск») и запустите. На Ubuntu 22.04+ может понадобиться `sudo apt install libfuse2`.
- **[Vitrina-linux-amd64.deb](https://github.com/wlzcaq-crypto/vitrina/releases/latest/download/Vitrina-linux-amd64.deb)** — для Ubuntu, Debian, Mint: `sudo apt install ./Vitrina-linux-amd64.deb`.

Для поиска по картам нужен Google Chrome, Chromium или Microsoft Edge. Данные: `~/.local/share/Vitrina`. Версия AppImage обновляется кнопкой в программе сама, .deb открывает системный установщик.

### Первые настройки
Всё в разделе **Настройки** программы, все ключи необязательны:

| Что | Зачем | Где взять |
|---|---|---|
| Нейросеть: DeepSeek, ChatGPT, Claude, Gemini или свой провайдер (адрес OpenAI- или Anthropic-формата, ключ, любая модель) | ИИ пишет сообщения и тексты сайта под заведение | [platform.deepseek.com](https://platform.deepseek.com/), [platform.openai.com](https://platform.openai.com/api-keys), [platform.claude.com](https://platform.claude.com/), [aistudio.google.com](https://aistudio.google.com/apikey) |
| Vercel | публикация демо-сайтов по ссылке | [vercel.com/account/tokens](https://vercel.com/account/tokens), бесплатный план Hobby |
| 2ГИС API | поиск через официальный API 2ГИС | [platform.2gis.ru](https://platform.2gis.ru/) |
| Telegram-бот | уведомления о заявках с демо-сайтов | [@BotFather](https://t.me/BotFather) |

Ключи хранятся только на вашем компьютере.

## Обновления

Витрина сама проверяет новые версии раз в 6 часов. Когда выходит обновление, внизу боковой панели появляется плашка **«Вышла версия X»**:

**Скачать обновление** → **Установить и перезапустить**. Программа закроется, тихо обновится и откроется снова (Windows, macOS, Linux AppImage; для .deb откроется системный установщик). Проверить вручную: нажмите на строку «Версия …» под плашкой.

Все версии и что в них нового: [Releases](https://github.com/wlzcaq-crypto/vitrina/releases).

---

## Для разработчика

### Из чего сделано
- **Сервер и логика:** Node.js без фреймворков (`server.js`, `app.js`, `lib/`).
- **Интерфейс:** чистые HTML/CSS/JS-модули (`public/`), тёмный графит, IBM Plex, янтарный акцент.
- **Окно программы:** [Tauri 2](https://tauri.app) + WebView2 (`desktop/`), сервер встроен как sidecar (Node SEA).
- **Демо-сайты:** генератор в `lib/sitegen/`, тексты сообщений в `lib/pitch.js`.
- **Расширение:** Manifest V3 в `extension/`.

### Запуск из исходников
```bash
npm install
npm start          # сервер и интерфейс в браузере: http://localhost:4173
```

### Сборка программы
Нужны Node.js 25+ и Rust 1.92+ ([rustup.rs](https://rustup.rs), вариант msvc).
```bash
npm run desktop             # Vitrina.exe + vitrina-server.exe в корень проекта
npm run desktop:installer   # плюс установщик: .exe на Windows, .dmg на Mac, .AppImage и .deb на Linux
```

### Выпуск новой версии
1. Изменения в `main`, описание версии в `RELEASE_NOTES.md`.
2. **Actions → «Сборка» → Run workflow**, указать версию, например `0.4.0`.
3. GitHub соберёт установщики для Windows, Mac (M и Intel) и Linux, создаст релиз `v0.4.0` и приложит их. Установленные программы сами предложат обновиться.

Номер версии один на всё: `node build/version.mjs 0.4.0` переписывает его в `package.json`, `tauri.conf.json` и `Cargo.toml`.

### Структура
```
server.js, app.js      сервер и запуск программы
lib/                   поиск, анализ сайтов, сообщения, документы, обновления
lib/sitegen/           генератор демо-сайтов (шаблоны, темы, предметы ниш)
lib/providers/         Яндекс Карты, 2ГИС, демо-данные
public/                интерфейс программы
desktop/               оболочка Tauri
extension/             расширение для браузера
build/                 сборка exe и установщика
.github/workflows/     сборка Windows, macOS, Linux и выпуск релизов
```

## Условия пользования

Витрина бесплатная и даётся «как есть». Всё, что вы делаете с её помощью (рассылка, работа с контактами, публикация сайтов, договоры), вы делаете от своего имени и на свой риск. Автор не отвечает за работу программы и последствия её использования, насколько это разрешает закон.

Полный текст: **[Условия пользования](public/terms.md)**. Что программа сообщает автору: [согласие на передачу сведений об установке](public/privacy.md). Программа показывает условия при первом запуске и после каждого обновления и просит подтвердить согласие.

---

<div align="center">
<sub><a href="public/terms.md">Условия пользования</a></sub>
</div>
