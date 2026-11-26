use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Emitter, Manager, PhysicalPosition, Rect, RunEvent, State, WindowEvent, Wry,
};
use tauri_plugin_shell::ShellExt;

pub struct DesktopState {
    close_to_tray: AtomicBool,
    is_quitting: AtomicBool,
}

impl Default for DesktopState {
    fn default() -> Self {
        Self {
            close_to_tray: AtomicBool::new(true),
            is_quitting: AtomicBool::new(false),
        }
    }
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(popover) = app.get_webview_window("popover") {
        let _ = popover.hide();
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn toggle_popover(app: &AppHandle, rect: Rect) {
    let Some(popover) = app.get_webview_window("popover") else {
        show_main_window(app);
        return;
    };

    if popover.is_visible().unwrap_or(false) {
        let _ = popover.hide();
        return;
    }

    let scale = popover.scale_factor().unwrap_or(2.0);
    let tray_pos = rect.position.to_physical::<f64>(scale);
    let tray_size = rect.size.to_physical::<f64>(scale);
    let pop_size = popover
        .outer_size()
        .map(|s| (s.width as f64, s.height as f64))
        .unwrap_or((384.0 * scale, 520.0 * scale));

    let mut x = tray_pos.x + (tray_size.width / 2.0) - (pop_size.0 / 2.0);
    let y = tray_pos.y + tray_size.height + (6.0 * scale);

    if let Ok(Some(monitor)) = popover.current_monitor() {
        let m_pos = monitor.position();
        let m_size = monitor.size();
        let min_x = m_pos.x as f64 + (10.0 * scale);
        let max_x = (m_pos.x as f64 + m_size.width as f64) - pop_size.0 - (10.0 * scale);
        if max_x >= min_x {
            x = x.clamp(min_x, max_x);
        }
    }

    let _ = popover.set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32));
    let _ = popover.show();
    let _ = popover.set_focus();
    let _ = app.emit("sandglass:popover-opened", ());
}

const fn should_restore_on_reopen(has_visible_windows: bool) -> bool {
    !has_visible_windows
}

pub fn handle_run_event(app: &AppHandle, event: RunEvent) {
    #[cfg(target_os = "macos")]
    if let RunEvent::Reopen {
        has_visible_windows,
        ..
    } = event
    {
        if should_restore_on_reopen(has_visible_windows) {
            show_main_window(app);
        }
    }
}

/// 托盘菜单项句柄：切换主题时按主题语汇改写文字
pub struct TrayMenuItems {
    show: MenuItem<Wry>,
    hyperfocus: MenuItem<Wry>,
    review: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

#[derive(serde::Deserialize)]
pub struct TrayLabels {
    show: String,
    hyperfocus: String,
    review: String,
    quit: String,
    tooltip: String,
}

#[tauri::command]
pub fn set_tray_labels(app: AppHandle, labels: TrayLabels) -> Result<(), String> {
    if let Some(items) = app.try_state::<TrayMenuItems>() {
        items.show.set_text(&labels.show).map_err(|e| e.to_string())?;
        items.hyperfocus.set_text(&labels.hyperfocus).map_err(|e| e.to_string())?;
        items.review.set_text(&labels.review).map_err(|e| e.to_string())?;
        items.quit.set_text(&labels.quit).map_err(|e| e.to_string())?;
    }
    if let Some(tray) = app.tray_by_id("main-tray") {
        tray.set_tooltip(Some(&labels.tooltip)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn setup_tray(app: &mut App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "打开流沙工作台", true, None::<&str>)?;
    let hyperfocus = MenuItem::with_id(app, "hyperfocus", "进入深潜专注", true, None::<&str>)?;
    let review = MenuItem::with_id(app, "review", "查看今日沉淀卡", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 Sandglass", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &hyperfocus, &review, &quit])?;
    app.manage(TrayMenuItems {
        show: show.clone(),
        hyperfocus: hyperfocus.clone(),
        review: review.clone(),
        quit: quit.clone(),
    });

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .title(" 流沙")
        .tooltip("流沙 · Sandglass")
        .icon_as_template(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main_window(app),
            "hyperfocus" => {
                show_main_window(app);
                let _ = app.emit("sandglass:navigate", "hyperfocus");
            }
            "review" => {
                show_main_window(app);
                let _ = app.emit("sandglass:navigate", "telemetry");
            }
            "quit" => {
                app.state::<DesktopState>()
                    .is_quitting
                    .store(true, Ordering::Relaxed);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                toggle_popover(tray.app_handle(), rect);
            }
        });

    if let Ok(tray_icon) = tauri::image::Image::from_bytes(include_bytes!("../icons/tray-icon.png")) {
        builder = builder.icon(tray_icon);
    } else if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}

#[tauri::command]
pub fn show_main_window_cmd(app: AppHandle, route: Option<String>) {
    show_main_window(&app);
    if let Some(r) = route {
        let _ = app.emit("sandglass:navigate", r);
    }
}

#[tauri::command]
pub fn hide_popover_cmd(app: AppHandle) {
    if let Some(popover) = app.get_webview_window("popover") {
        let _ = popover.hide();
    }
}

#[tauri::command]
pub fn get_close_to_tray(state: State<'_, DesktopState>) -> bool {
    state.close_to_tray.load(Ordering::Relaxed)
}

#[tauri::command]
pub fn set_close_to_tray(state: State<'_, DesktopState>, enabled: bool) -> bool {
    state.close_to_tray.store(enabled, Ordering::Relaxed);
    enabled
}

#[tauri::command]
pub fn open_data_directory(app: AppHandle) -> Result<(), String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?;
    std::fs::create_dir_all(&directory)
        .map_err(|error| format!("无法创建应用数据目录：{error}"))?;
    #[allow(deprecated)]
    app.shell()
        .open(directory.to_string_lossy(), None)
        .map_err(|error| format!("无法打开应用数据目录：{error}"))
}

#[tauri::command]
pub fn open_local_path_cmd(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("路径为空".to_string());
    }

    let expanded = if let Some(rest) = trimmed.strip_prefix("~/") {
        let home = std::env::var("HOME").map_err(|_| "无法解析当前用户主目录".to_string())?;
        std::path::PathBuf::from(home).join(rest)
    } else if trimmed == "~" {
        let home = std::env::var("HOME").map_err(|_| "无法解析当前用户主目录".to_string())?;
        std::path::PathBuf::from(home)
    } else {
        std::path::PathBuf::from(trimmed)
    };

    if !expanded.exists() {
        return Err(format!("本机未找到该路径：{}", expanded.display()));
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&expanded)
            .spawn()
            .map_err(|error| format!("打开路径失败：{error}"))?;
        Ok(())
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = expanded;
        Err("当前平台暂未配置本地路径打开器".to_string())
    }
}

pub fn handle_window_event(window: &tauri::Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
            if window
                .state::<DesktopState>()
                .close_to_tray
                .load(Ordering::Relaxed)
                && !window
                    .state::<DesktopState>()
                    .is_quitting
                    .load(Ordering::Relaxed)
            {
                api.prevent_close();
                let _ = window.hide();
            }
        }
        WindowEvent::Focused(false) if window.label() == "popover" => {
            let _ = window.hide();
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_state_defaults_to_close_to_tray_without_quitting() {
        let state = DesktopState::default();
        assert!(state.close_to_tray.load(Ordering::Relaxed));
        assert!(!state.is_quitting.load(Ordering::Relaxed));
    }

    #[test]
    fn dock_reopen_restores_only_when_every_window_is_hidden() {
        assert!(should_restore_on_reopen(false));
        assert!(!should_restore_on_reopen(true));
    }
}
