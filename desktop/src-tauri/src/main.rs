// Витрина на Tauri: окно WebView2 и встроенный сервер на Node (sidecar vitrina-server.exe).
//
// 1. Показываем заставку (../splash/index.html) и ищем свободный порт, начиная с 4173.
// 2. Запускаем vitrina-server.exe --sidecar --port=N. Данные: на Windows папка data рядом с Vitrina.exe
//    (установщик ставит программу в %LOCALAPPDATA%\Vitrina); на macOS ~/Library/Application Support/Vitrina,
//    на Linux ~/.local/share/Vitrina (папка программы там только для чтения: .app, AppImage, /usr).
// 3. Сервер печатает «VITRINA_READY <адрес>»: открываем этот адрес в окне.
// 4. Окно закрыли: закрываем stdin сервера (он сам закрывает браузер для карт и выходит),
//    через 4 секунды добиваем процесс, если он ещё жив. Если Vitrina.exe убили целиком,
//    stdin всё равно обрывается и сервер выключается сам.
// Ссылки наружу (Telegram, WhatsApp, карты, демо-сайт во вкладке) открываются в браузере по умолчанию.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const FIRST_PORT: u16 = 4173;
// порты из списка «опасных» у браузеров: на них WebView2 не откроет страницу
const BAD_PORTS: [u16; 3] = [4190, 4045, 6000];

#[derive(Default)]
struct Server {
    child: Mutex<Option<Child>>,
    stdin: Mutex<Option<ChildStdin>>,
    origin: Mutex<Option<Url>>,
}

fn app_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

// На Windows релиз можно перенести одним файлом. Если рядом лежит сервер
// от этой же сборки, используем его без записи. Чужие файлы не заменяем.
#[cfg(all(windows, not(debug_assertions)))]
fn server_path() -> Option<PathBuf> {
    use std::fs::{File, OpenOptions};
    use std::io::Read;
    use std::hash::{DefaultHasher, Hasher};
    static IMAGE: &[u8] = include_bytes!(concat!("../", env!("VITRINA_SERVER_FILE")));
    fn matches_image(path: &std::path::Path) -> bool {
        let Ok(mut file) = File::open(path) else { return false };
        if file.metadata().map(|m| m.len()).ok() != Some(IMAGE.len() as u64) {
            return false;
        }
        let mut buf = vec![0u8; 256 * 1024];
        for chunk in IMAGE.chunks(buf.len()) {
            if file.read_exact(&mut buf[..chunk.len()]).is_err() || &buf[..chunk.len()] != chunk {
                return false;
            }
        }
        true
    }
    let dir = app_dir();
    let plain = dir.join("vitrina-server.exe");
    if matches_image(&plain) {
        return Some(plain);
    }
    // Идентификатор нужен только для имени каталога. Содержимое сверяем целиком.
    let mut tag = DefaultHasher::new();
    tag.write(IMAGE);
    let runtime = dir.join("runtime").join(format!("{:016x}", tag.finish()));
    let path = runtime.join("vitrina-server.exe");
    if matches_image(&path) {
        return Some(path);
    }
    std::fs::create_dir_all(&runtime).ok()?;
    let tmp = runtime.join(format!("server-{}.tmp", std::process::id()));
    let mut output = OpenOptions::new().write(true).create_new(true).open(&tmp).ok()?;
    output.write_all(IMAGE).ok()?;
    output.sync_all().ok()?;
    drop(output);
    if path.exists() || std::fs::rename(&tmp, &path).is_err() {
        let _ = std::fs::remove_file(tmp);
    }
    matches_image(&path).then_some(path)
}

#[cfg(any(not(windows), debug_assertions))]
fn server_path() -> Option<PathBuf> {
    let dir = app_dir();
    let ext = if cfg!(windows) { ".exe" } else { "" };
    let plain = dir.join(format!("vitrina-server{ext}"));
    if plain.is_file() {
        return Some(plain);
    }
    std::fs::read_dir(&dir).ok()?.flatten().map(|e| e.path()).find(|p| {
        p.file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.starts_with("vitrina-server-") && n.ends_with(ext))
            .unwrap_or(false)
    })
}

/// Где хранить базу, ключи, демо-сайты и профиль браузера.
fn data_dir(app: &AppHandle) -> PathBuf {
    if let Ok(d) = std::env::var("VITRINA_DATA_DIR") {
        if !d.trim().is_empty() {
            return PathBuf::from(d);
        }
    }
    if cfg!(windows) {
        return app_dir().join("data");
    }
    app.path()
        .data_dir()
        .map(|d| d.join("Vitrina"))
        .unwrap_or_else(|_| app_dir().join("data"))
}

fn free_port() -> u16 {
    for port in FIRST_PORT..FIRST_PORT + 40 {
        if BAD_PORTS.contains(&port) {
            continue;
        }
        if TcpListener::bind(("127.0.0.1", port)).is_ok() {
            return port;
        }
    }
    TcpListener::bind(("127.0.0.1", 0))
        .and_then(|l| l.local_addr())
        .map(|a| a.port())
        .unwrap_or(FIRST_PORT)
}

/// Сообщение на заставке (её функция window.vitrinaStatus). Повторяем несколько раз:
/// заставка могла ещё не загрузиться, а повторный вызов ничего не портит.
fn splash(win: &WebviewWindow, kind: &str, text: &str) {
    let js = format!(
        "window.vitrinaStatus && window.vitrinaStatus({}, {})",
        js_str(kind),
        js_str(text)
    );
    let win = win.clone();
    std::thread::spawn(move || {
        for wait in [0u64, 700, 2000] {
            std::thread::sleep(Duration::from_millis(wait));
            let _ = win.eval(&js);
        }
    });
}

fn js_str(s: &str) -> String {
    let mut out = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => {}
            '<' => out.push_str("\\u003c"),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn start_server(app: &AppHandle, win: WebviewWindow) {
    let Some(exe) = server_path() else {
        splash(
            &win,
            "error",
            "Не удалось подготовить сервер Витрины. Проверьте свободное место и доступ к папке программы.",
        );
        return;
    };
    let port = free_port();
    let data = data_dir(app);
    let _ = std::fs::create_dir_all(&data);
    let log = data.join("vitrina.log");
    // Mac на Intel: сервер — обычный node, код и интерфейс лежат в Resources/server (см. build-exe.mjs)
    let plain = app
        .path()
        .resource_dir()
        .ok()
        .map(|d| d.join("server"))
        .filter(|d| d.join("vitrina.cjs").is_file());
    let mut cmd = Command::new(&exe);
    if let Some(dir) = &plain {
        cmd.arg(dir.join("vitrina.cjs")).env("VITRINA_APP_DIR", dir);
    } else {
        cmd.env("VITRINA_APP_DIR", app_dir());
    }
    cmd.arg("--sidecar")
        .arg(format!("--port={port}"))
        .env("VITRINA_DATA_DIR", &data)
        .env("VITRINA_PACKAGED", "1")
        .current_dir(if cfg!(windows) { app_dir() } else { data.clone() })
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            splash(&win, "error", &format!("Сервер не запустился: {e}"));
            return;
        }
    };
    let stdout = child.stdout.take();
    let state = app.state::<Server>();
    *state.stdin.lock().unwrap() = child.stdin.take();
    *state.child.lock().unwrap() = Some(child);

    let app = app.clone();
    std::thread::spawn(move || {
        let Some(out) = stdout else { return };
        let mut ready = false;
        // читаем stdout до конца: иначе сервер упрётся в заполненный канал
        for line in BufReader::new(out).lines().map_while(Result::ok) {
            if !ready {
                if let Some(addr) = line.strip_prefix("VITRINA_READY ") {
                    if let Ok(url) = Url::parse(addr.trim()) {
                        ready = true;
                        *app.state::<Server>().origin.lock().unwrap() = Some(url.clone());
                        let _ = win.navigate(url);
                    }
                } else if let Some(err) = line.strip_prefix("VITRINA_ERROR ") {
                    splash(&win, "error", err.trim());
                }
            }
        }
        if !ready {
            splash(
                &win,
                "error",
                &format!("Сервер Витрины завершился при запуске. Подробности в журнале: {}", log.display()),
            );
        }
    });
}

fn stop_server(app: &AppHandle) {
    let state = app.state::<Server>();
    // закрытый stdin для сервера означает «выключайся»: он закроет браузер для карт и выйдет сам
    if let Some(mut stdin) = state.stdin.lock().unwrap().take() {
        let _ = stdin.write_all(b"quit\n");
        let _ = stdin.flush();
    }
    let Some(mut child) = state.child.lock().unwrap().take() else { return };
    let deadline = Instant::now() + Duration::from_secs(4);
    while Instant::now() < deadline {
        if let Ok(Some(_)) = child.try_wait() {
            return;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
    let _ = child.wait();
}

/// Свои страницы (заставка и встроенный сервер) открываем в окне, остальное отдаём системе.
fn is_own(url: &Url, origin: &Option<Url>) -> bool {
    match url.scheme() {
        "tauri" | "about" | "data" | "blob" => return true,
        _ => {}
    }
    let host = url.host_str().unwrap_or("");
    if host == "tauri.localhost" {
        return true;
    }
    match origin {
        Some(o) => {
            (host == "localhost" || host == "127.0.0.1")
                && url.port_or_known_default() == o.port_or_known_default()
        }
        None => host == "localhost" || host == "127.0.0.1",
    }
}

fn open_outside(url: &Url) {
    let s = url.as_str().to_string();
    std::thread::spawn(move || {
        let _ = open::that_detached(&s);
    });
}

fn main() {
    let mut context = tauri::generate_context!();
    // Отдельный экземпляр для автономной проверки в каталоге vitrina-test.
    // Он никогда не активирует окно пользователя с рабочей базой.
    if std::env::var("VITRINA_OFFLINE").as_deref() == Ok("1")
        && app_dir().ends_with("vitrina-test")
    {
        context.config_mut().identifier.push_str(".fixture");
    }
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // вторая копия не запускается: показываем уже открытое окно
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .manage(Server::default())
        .setup(|app| {
            let handle = app.handle().clone();
            let nav_handle = handle.clone();
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Витрина")
                .inner_size(1400.0, 900.0)
                .min_inner_size(1100.0, 700.0)
                .center()
                .background_color(tauri::window::Color(20, 20, 21, 255))
                .on_navigation(move |url| {
                    let origin = nav_handle.state::<Server>().origin.lock().unwrap().clone();
                    if is_own(url, &origin) {
                        return true;
                    }
                    open_outside(url);
                    false
                })
                .on_new_window(|url, _features| {
                    // target=_blank и window.open: в браузер по умолчанию, в том числе демо-сайт
                    open_outside(&url);
                    NewWindowResponse::Deny
                });
            // Preserve HTML5 drag and drop inside WebView2 for the funnel board.
            #[cfg(windows)]
            let win = win.disable_drag_drop_handler();
            let win = win.build()?;
            // запуск вместе с Windows (lib/autostart.js): не выскакиваем поверх рабочего стола
            if std::env::args().any(|a| a == "--autostart") {
                let _ = win.minimize();
            }
            start_server(&handle, win);
            Ok(())
        })
        .build(context)
        .expect("не удалось запустить окно Витрины");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            stop_server(handle);
        }
    });
}
