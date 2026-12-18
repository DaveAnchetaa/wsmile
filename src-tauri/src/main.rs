#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    collections::HashMap,
    fs::{self, OpenOptions},
    net::{SocketAddr, TcpStream},
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use tauri::{Manager, RunEvent};

const SERVER_ADDR: &str = "127.0.0.1:3123";
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn show_startup_error(message: &str) {
    #[cfg(windows)]
    {
        use std::{ffi::OsStr, os::windows::ffi::OsStrExt, ptr};
        let message: Vec<u16> = OsStr::new(message).encode_wide().chain(Some(0)).collect();
        let title: Vec<u16> = OsStr::new("WhiteSmile Desktop").encode_wide().chain(Some(0)).collect();
        unsafe {
            MessageBoxW(ptr::null_mut(), message.as_ptr(), title.as_ptr(), 0x10);
        }
    }
    #[cfg(not(windows))]
    eprintln!("{message}");
}

#[cfg(windows)]
#[link(name = "user32")]
unsafe extern "system" {
    fn MessageBoxW(hwnd: *mut std::ffi::c_void, text: *const u16, caption: *const u16, flags: u32) -> i32;
}

fn read_desktop_env(path: &std::path::Path) -> Result<HashMap<String, String>, String> {
    let contents = fs::read_to_string(path)
        .map_err(|error| format!("Unable to read desktop configuration {}: {error}", path.display()))?;
    let mut values = HashMap::new();
    for line in contents.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((key, raw_value)) = line.split_once('=') else { continue };
        let key = key.trim();
        if key.is_empty() {
            continue;
        }
        let value = raw_value.trim();
        let value = if value.len() >= 2
            && ((value.starts_with('"') && value.ends_with('"'))
                || (value.starts_with('\'') && value.ends_with('\'')))
        {
            &value[1..value.len() - 1]
        } else {
            value
        };
        values.insert(key.to_string(), value.to_string());
    }
    Ok(values)
}

fn start_server(app: &tauri::App) -> Result<Child, String> {
    let runtime = app
        .path()
        .resource_dir()
        .map_err(|error| error.to_string())?
        .join("runtime");
    let config_dir = app.path().app_config_dir().map_err(|error| error.to_string())?;
    fs::create_dir_all(&config_dir).map_err(|error| error.to_string())?;
    let env_path = config_dir.join(".env");
    if !env_path.exists() {
        let example = runtime.join(".env.example");
        if example.exists() {
            let _ = fs::copy(example, config_dir.join(".env.example"));
        }
        return Err(format!(
            "Desktop server configuration is missing. Copy .env.example to {} and fill in the server settings, then reopen WhiteSmile.",
            env_path.display()
        ));
    }
    let mut env = read_desktop_env(&env_path)?;
    env.insert("BETTER_AUTH_URL".into(), "http://localhost:3123".into());
    let node_name = if cfg!(windows) { "node.exe" } else { "node" };
    let node = runtime.join(node_name);
    let server = runtime.join("server.js");

    if !node.exists() || !server.exists() {
        return Err("Desktop server files are missing. Build with `npm run desktop:build`.".into());
    }

    let log = OpenOptions::new()
        .create(true)
        .append(true)
        .open(config_dir.join("desktop-server.log"))
        .map_err(|error| error.to_string())?;
    let mut child = Command::new(node)
        .arg(server)
        .current_dir(&runtime)
        .env("HOSTNAME", "127.0.0.1")
        .env("PORT", "3123")
        .envs(env)
        .creation_flags(CREATE_NO_WINDOW)
        .stdin(Stdio::null())
        .stdout(Stdio::from(log.try_clone().map_err(|error| error.to_string())?))
        .stderr(Stdio::from(log))
        .spawn()
        .map_err(|error| format!("Unable to start the desktop server: {error}"))?;

    let address: SocketAddr = SERVER_ADDR.parse().expect("valid server address");
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        if TcpStream::connect_timeout(&address, Duration::from_millis(250)).is_ok() {
            return Ok(child);
        }
        if let Some(status) = child.try_wait().map_err(|error| error.to_string())? {
            return Err(format!("Desktop server exited during startup: {status}"));
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            return Err("Timed out while starting the desktop server.".into());
        }
        thread::sleep(Duration::from_millis(200));
    }
}

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            if !cfg!(debug_assertions) {
                let child = start_server(app).map_err(|message| {
                    show_startup_error(&message);
                    std::io::Error::other(message)
                })?;
                app.manage(DesktopServer(Mutex::new(child)));

                if let Some(window) = app.get_webview_window("main") {
                    window.navigate("http://localhost:3123".parse().expect("valid desktop server URL"))?;
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building WhiteSmile desktop app");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(server) = handle.try_state::<DesktopServer>() {
                if let Ok(mut child) = server.0.lock() {
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        }
    });
}

struct DesktopServer(Mutex<Child>);
