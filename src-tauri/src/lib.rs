mod agents;
mod pty;
mod remote;
mod screenshots;
mod workspace;

use pty::{PtyManager, SessionSpec};
use serde_json::Value;
use std::path::{Path, PathBuf};
use tauri::ipc::Channel;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};

struct LaunchDir(Option<String>);

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn dir_from_args(args: &[String], cwd: &str) -> Option<String> {
    let raw = args.iter().skip(1).find(|arg| !arg.starts_with('-'))?;
    let candidate = PathBuf::from(raw);
    let absolute = if candidate.is_absolute() {
        candidate
    } else {
        Path::new(cwd).join(candidate)
    };
    let resolved = std::fs::canonicalize(absolute).ok()?;
    resolved
        .is_dir()
        .then(|| resolved.to_string_lossy().to_string())
}

#[tauri::command]
fn detect_agents() -> Vec<agents::Agent> {
    agents::detect()
}

#[tauri::command]
fn create_terminal(
    app: AppHandle,
    manager: State<'_, PtyManager>,
    id: String,
    spec: SessionSpec,
    cols: u16,
    rows: u16,
    on_output: Channel<String>,
) -> Result<(), String> {
    manager.create(&app, id, spec, cols, rows, on_output)
}

#[tauri::command]
fn attach_terminal(
    manager: State<'_, PtyManager>,
    id: String,
    on_output: Channel<String>,
) -> Result<pty::AttachResult, String> {
    manager.attach(&id, on_output)
}

#[tauri::command]
fn detach_terminal(manager: State<'_, PtyManager>, id: String) {
    manager.detach(&id);
}

#[tauri::command]
fn write_terminal(manager: State<'_, PtyManager>, id: String, data: String) -> Result<(), String> {
    manager.write(&id, &data)
}

#[tauri::command]
fn resize_terminal(
    manager: State<'_, PtyManager>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    manager.resize(&id, cols, rows)
}

#[tauri::command]
fn close_terminal(manager: State<'_, PtyManager>, id: String) {
    manager.close(&id);
}

#[tauri::command]
fn terminal_activity(manager: State<'_, PtyManager>) -> Vec<pty::Activity> {
    manager.activity()
}

#[tauri::command]
fn save_workspace(app: AppHandle, snapshot: Value) -> Result<(), String> {
    workspace::save(&app, &snapshot)
}

#[tauri::command]
fn load_workspace(app: AppHandle) -> Option<Value> {
    workspace::load(&app)
}

#[tauri::command]
fn home_dir(app: AppHandle) -> String {
    app.path()
        .home_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| "/".into())
}

#[tauri::command]
fn launch_dir(state: State<'_, LaunchDir>) -> Option<String> {
    state.0.clone()
}

#[tauri::command]
fn list_screenshots(app: AppHandle, limit: Option<usize>) -> Vec<screenshots::Screenshot> {
    screenshots::list(&app, limit.unwrap_or(3).clamp(1, 60))
}

#[tauri::command]
fn delete_screenshot(app: AppHandle, path: String) -> Result<(), String> {
    screenshots::delete(&app, &path)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    let cwd = std::env::current_dir()
        .map(|path| path.to_string_lossy().to_string())
        .unwrap_or_else(|_| ".".into());
    let launch = dir_from_args(&args, &cwd);

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            if let Some(dir) = dir_from_args(&argv, &cwd) {
                let _ = app.emit("open-directory", dir);
            }
            show_main(app);
        }))
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show Echo X Workspace", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Echo X Workspace", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("Echo X Workspace")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Ctrl+Tab must be caught before WebKitGTK sees it, otherwise the
            // webview swallows it and the page never receives a key event.
            #[cfg(target_os = "linux")]
            {
                use gtk::gdk;
                use gtk::prelude::*;

                let handle = app.handle().clone();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.with_webview(move |webview| {
                        let widget = webview.inner();
                        widget.connect_key_press_event(move |_, event| {
                            let state = event.state();
                            let ctrl = state.contains(gdk::ModifierType::CONTROL_MASK);
                            let tab = event.keyval() == gdk::keys::constants::Tab;
                            let page_next = event.keyval() == gdk::keys::constants::Page_Down;
                            let page_prev = event.keyval() == gdk::keys::constants::Page_Up;
                            if ctrl && (tab || page_next || page_prev) {
                                let back = state.contains(gdk::ModifierType::SHIFT_MASK) || page_prev;
                                let _ = handle.emit("ecox-cycle-workspace", if back { -1 } else { 1 });
                                return gtk::glib::Propagation::Stop;
                            }
                            gtk::glib::Propagation::Proceed
                        });
                    });
                }
            }

            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(PtyManager::default())
        .manage(LaunchDir(launch))
        .invoke_handler(tauri::generate_handler![
            detect_agents,
            create_terminal,
            attach_terminal,
            detach_terminal,
            write_terminal,
            resize_terminal,
            close_terminal,
            terminal_activity,
            save_workspace,
            load_workspace,
            home_dir,
            launch_dir,
            list_screenshots,
            delete_screenshot,
            remote::remote_upload_file,
            remote::remote_upload_base64,
            remote::remote_delete_file,
            remote::remote_delete_all
        ])
        .build(tauri::generate_context!())
        .expect("error while building Eco X Workspace");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            handle.state::<PtyManager>().close_all();
        }
    });
}
