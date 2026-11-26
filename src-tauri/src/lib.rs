mod database;
mod desktop;
mod timer;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(desktop::DesktopState::default())
        .manage(timer::TimerStore::default())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .setup(|app| {
            desktop::setup_tray(app)?;
            timer::spawn_ticker(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            database::get_database_url,
            database::execute_transaction,
            desktop::get_close_to_tray,
            desktop::set_close_to_tray,
            desktop::show_main_window_cmd,
            desktop::hide_popover_cmd,
            desktop::open_data_directory,
            desktop::open_local_path_cmd,
            desktop::set_tray_labels,
            timer::timer_get,
            timer::timer_start,
            timer::timer_toggle,
            timer::timer_configure,
            timer::timer_finish,
            timer::timer_reset,
            timer::timer_log_distraction,
            timer::timer_take_completion,
            timer::set_tray_context
        ])
        .on_window_event(desktop::handle_window_event)
        .build(tauri::generate_context!())
        .expect("failed to build Sandglass");

    app.run(desktop::handle_run_event);
}
