mod pty;

use std::sync::Arc;

use tauri::Manager;

use pty::PtyManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info"))
        .format_timestamp_millis()
        .try_init()
        .ok();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .manage(Arc::new(PtyManager::new()))
        .invoke_handler(tauri::generate_handler![
            pty::terminal_create,
            pty::terminal_write,
            pty::terminal_resize,
            pty::terminal_kill,
            pty::detect_shells,
            pty::read_clipboard_files,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            // Make sure no child terminals are left running when the app exits.
            if let tauri::RunEvent::ExitRequested { .. } = event {
                if let Some(manager) = app_handle.try_state::<Arc<PtyManager>>() {
                    manager.kill_all();
                }
            }
        });
}
