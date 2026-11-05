mod agents;
mod pty;
mod workspace;

use pty::{PtyManager, SessionSpec};
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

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
) -> Result<String, String> {
    manager.attach(&id, on_output)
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(PtyManager::default())
        .invoke_handler(tauri::generate_handler![
            detect_agents,
            create_terminal,
            attach_terminal,
            write_terminal,
            resize_terminal,
            close_terminal,
            save_workspace,
            load_workspace,
            home_dir
        ])
        .build(tauri::generate_context!())
        .expect("error while building Eco X Workspace");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            handle.state::<PtyManager>().close_all();
        }
    });
}
