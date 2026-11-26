//! 专注计时器的唯一事实源。
//!
//! - 计时按墙钟推算（accumulated_ms + now - resumed_at），不依赖任何 WebView 定时器，
//!   主窗口被隐藏 / 节流时状态栏时间依然准确。
//! - 主窗口与 Popover 只发命令、听 `sandglass:timer` 事件，不再各自维护计时状态。
//! - 一轮结束（手动、到点、被新一轮顶替）产出 `CompletedFocus`，通过“取走”语义只交给一个窗口记录，
//!   避免两个窗口重复写专注记录。

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

pub const TIMER_EVENT: &str = "sandglass:timer";
pub const TIMER_COMPLETE_EVENT: &str = "sandglass:timer-complete";

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FocusMode {
    Pomodoro,
    Stopwatch,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub running: bool,
    pub mode: FocusMode,
    pub task_id: Option<String>,
    pub target_seconds: u64,
    pub accumulated_ms: u64,
    pub resumed_at: Option<u64>,
    pub started_at: Option<u64>,
    pub distractions: u32,
    pub distraction_reasons: Vec<String>,
    pub revision: u64,
}

impl Default for TimerSnapshot {
    fn default() -> Self {
        Self {
            running: false,
            mode: FocusMode::Pomodoro,
            task_id: None,
            target_seconds: 25 * 60,
            accumulated_ms: 0,
            resumed_at: None,
            started_at: None,
            distractions: 0,
            distraction_reasons: Vec::new(),
            revision: 0,
        }
    }
}

impl TimerSnapshot {
    pub fn elapsed_ms(&self, now: u64) -> u64 {
        let live = match (self.running, self.resumed_at) {
            (true, Some(resumed)) => now.saturating_sub(resumed),
            _ => 0,
        };
        self.accumulated_ms + live
    }

    /// 已经开始过（无论运行或暂停）的一轮
    pub fn is_active(&self, now: u64) -> bool {
        self.running || self.elapsed_ms(now) > 0
    }

    fn reset_round(&mut self) {
        self.running = false;
        self.accumulated_ms = 0;
        self.resumed_at = None;
        self.started_at = None;
        self.distractions = 0;
        self.distraction_reasons.clear();
    }

    /// 结束当前一轮并产出记录；未开始过的一轮返回 None。
    fn close_round(&mut self, now: u64, auto: bool) -> Option<CompletedFocus> {
        if !self.is_active(now) {
            return None;
        }
        let mut elapsed_ms = self.elapsed_ms(now);
        if self.mode == FocusMode::Pomodoro {
            elapsed_ms = elapsed_ms.min(self.target_seconds * 1000);
        }
        let completed = CompletedFocus {
            task_id: self.task_id.clone(),
            mode: self.mode,
            started_at: self.started_at.unwrap_or(now.saturating_sub(elapsed_ms)),
            ended_at: now,
            elapsed_seconds: elapsed_ms / 1000,
            distractions: self.distractions,
            distraction_reasons: self.distraction_reasons.clone(),
            auto,
        };
        self.reset_round();
        Some(completed)
    }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CompletedFocus {
    pub task_id: Option<String>,
    pub mode: FocusMode,
    pub started_at: u64,
    pub ended_at: u64,
    pub elapsed_seconds: u64,
    pub distractions: u32,
    pub distraction_reasons: Vec<String>,
    pub auto: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartResult {
    pub state: TimerSnapshot,
    pub previous: Option<CompletedFocus>,
}

/// 前端根据业务数据算好的状态栏上下文；计时部分由 Rust 每秒拼接。
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayContext {
    pub show_timer: bool,
    pub timer_label: String,
    pub rest: String,
    pub fallback: String,
}

#[derive(Default)]
pub struct TimerStore {
    state: Mutex<TimerSnapshot>,
    pending: Mutex<Option<CompletedFocus>>,
    tray: Mutex<TrayContext>,
    last_title: Mutex<Option<String>>,
}

fn format_clock(total_seconds: u64) -> String {
    let h = total_seconds / 3600;
    let m = (total_seconds % 3600) / 60;
    let s = total_seconds % 60;
    if h > 0 {
        format!("{h}:{m:02}:{s:02}")
    } else {
        format!("{m:02}:{s:02}")
    }
}

pub fn compose_tray_title(state: &TimerSnapshot, ctx: &TrayContext, now: u64) -> String {
    let mut parts: Vec<String> = Vec::new();
    if ctx.show_timer && state.is_active(now) {
        let elapsed = state.elapsed_ms(now) / 1000;
        let display = match state.mode {
            FocusMode::Stopwatch => elapsed,
            FocusMode::Pomodoro => state.target_seconds.saturating_sub(elapsed),
        };
        let marker = if state.running { "" } else { "⏸ " };
        let label = ctx.timer_label.trim();
        let clock = format_clock(display);
        parts.push(if label.is_empty() {
            format!("{marker}{clock}")
        } else {
            format!("{marker}{clock} {label}")
        });
    }
    if !ctx.rest.trim().is_empty() {
        parts.push(ctx.rest.trim().to_string());
    }
    if parts.is_empty() {
        ctx.fallback.trim().to_string()
    } else {
        parts.join(" · ")
    }
}

fn snapshot(store: &TimerStore) -> TimerSnapshot {
    store.state.lock().map(|s| s.clone()).unwrap_or_default()
}

fn refresh_tray(app: &AppHandle, store: &TimerStore) {
    let now = now_ms();
    let title = {
        let state = store.state.lock().map(|s| s.clone()).unwrap_or_default();
        let ctx = store.tray.lock().map(|c| c.clone()).unwrap_or_default();
        compose_tray_title(&state, &ctx, now)
    };
    let mut last = match store.last_title.lock() {
        Ok(guard) => guard,
        Err(_) => return,
    };
    if last.as_deref() == Some(title.as_str()) {
        return;
    }
    if let Some(tray) = app.tray_by_id("main-tray") {
        let formatted = if title.is_empty() { None } else { Some(format!(" {title}")) };
        if tray.set_title(formatted.as_deref()).is_ok() {
            *last = Some(title);
        }
    }
}

/// 修改状态并广播；闭包返回值原样透传。
fn mutate<R>(app: &AppHandle, store: &TimerStore, f: impl FnOnce(&mut TimerSnapshot, u64) -> R) -> (TimerSnapshot, R) {
    let now = now_ms();
    let (state, out) = {
        let mut guard = store.state.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let out = f(&mut guard, now);
        guard.revision += 1;
        (guard.clone(), out)
    };
    let _ = app.emit(TIMER_EVENT, &state);
    refresh_tray(app, store);
    (state, out)
}

fn begin_round(state: &mut TimerSnapshot, now: u64, task_id: Option<String>, mode: FocusMode, target_seconds: u64) {
    state.reset_round();
    state.task_id = task_id;
    state.mode = mode;
    state.target_seconds = target_seconds.max(60);
    state.running = true;
    state.resumed_at = Some(now);
    state.started_at = Some(now);
}

#[tauri::command]
pub fn timer_get(store: State<'_, TimerStore>) -> TimerSnapshot {
    snapshot(&store)
}

/// 开始新一轮。若上一轮已开始过，会先把它结束并随结果返回，由调用方负责记录——绝不静默丢弃。
#[tauri::command]
pub fn timer_start(
    app: AppHandle,
    store: State<'_, TimerStore>,
    task_id: Option<String>,
    mode: FocusMode,
    target_seconds: u64,
) -> StartResult {
    let (state, previous) = mutate(&app, &store, |s, now| {
        let previous = s.close_round(now, false);
        begin_round(s, now, task_id, mode, target_seconds);
        previous
    });
    StartResult { state, previous }
}

#[tauri::command]
pub fn timer_toggle(app: AppHandle, store: State<'_, TimerStore>) -> TimerSnapshot {
    mutate(&app, &store, |s, now| {
        if s.running {
            s.accumulated_ms = s.elapsed_ms(now);
            s.resumed_at = None;
            s.running = false;
        } else {
            if s.started_at.is_none() {
                s.started_at = Some(now);
            }
            s.resumed_at = Some(now);
            s.running = true;
        }
    })
    .0
}

/// 仅修改待开始一轮的目标任务 / 模式 / 时长；进行中的一轮不允许改（返回 Err）。
#[tauri::command]
pub fn timer_configure(
    app: AppHandle,
    store: State<'_, TimerStore>,
    task_id: Option<String>,
    mode: FocusMode,
    target_seconds: u64,
) -> Result<TimerSnapshot, String> {
    if snapshot(&store).is_active(now_ms()) {
        return Err("当前一轮专注进行中，请先结束再修改".into());
    }
    Ok(mutate(&app, &store, |s, _| {
        s.task_id = task_id;
        s.mode = mode;
        s.target_seconds = target_seconds.max(60);
    })
    .0)
}

#[tauri::command]
pub fn timer_finish(app: AppHandle, store: State<'_, TimerStore>) -> Option<CompletedFocus> {
    mutate(&app, &store, |s, now| s.close_round(now, false)).1
}

#[tauri::command]
pub fn timer_reset(app: AppHandle, store: State<'_, TimerStore>) -> TimerSnapshot {
    mutate(&app, &store, |s, _| s.reset_round()).0
}

#[tauri::command]
pub fn timer_log_distraction(app: AppHandle, store: State<'_, TimerStore>, reason: String) -> TimerSnapshot {
    mutate(&app, &store, |s, _| {
        s.distractions += 1;
        s.distraction_reasons.push(reason);
    })
    .0
}

/// 取走倒计时到点自动结束的一轮；只有第一个调用者拿到 Some。
#[tauri::command]
pub fn timer_take_completion(store: State<'_, TimerStore>) -> Option<CompletedFocus> {
    store.pending.lock().ok().and_then(|mut p| p.take())
}

#[tauri::command]
pub fn set_tray_context(app: AppHandle, store: State<'_, TimerStore>, context: TrayContext) {
    if let Ok(mut ctx) = store.tray.lock() {
        *ctx = context;
    }
    refresh_tray(&app, &store);
}

/// 后台秒表：检查倒计时到点 + 刷新状态栏文字。
pub fn spawn_ticker(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(500));
        let store = app.state::<TimerStore>();
        let now = now_ms();
        let due = {
            let s = snapshot(&store);
            s.running && s.mode == FocusMode::Pomodoro && s.elapsed_ms(now) >= s.target_seconds * 1000
        };
        if due {
            let (_, completed) = mutate(&app, &store, |s, now| s.close_round(now, true));
            if let Some(completed) = completed {
                if let Ok(mut pending) = store.pending.lock() {
                    *pending = Some(completed.clone());
                }
                let _ = app.emit(TIMER_COMPLETE_EVENT, &completed);
                let _ = app
                    .notification()
                    .builder()
                    .title("流沙 · 本轮专注完成")
                    .body(format!("{} 分钟已记入项目投入。", completed.elapsed_seconds / 60))
                    .show();
            }
        }
        refresh_tray(&app, &store);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn running_at(start: u64, target: u64) -> TimerSnapshot {
        let mut s = TimerSnapshot::default();
        begin_round(&mut s, start, Some("t1".into()), FocusMode::Pomodoro, target);
        s
    }

    #[test]
    fn elapsed_follows_wall_clock_across_pause() {
        let mut s = running_at(1_000, 1500);
        assert_eq!(s.elapsed_ms(61_000), 60_000);
        // pause at 61s
        s.accumulated_ms = s.elapsed_ms(61_000);
        s.running = false;
        s.resumed_at = None;
        assert_eq!(s.elapsed_ms(999_000), 60_000);
        assert!(s.is_active(999_000));
    }

    #[test]
    fn close_round_returns_record_once_and_caps_pomodoro() {
        let mut s = running_at(0, 60);
        let done = s.close_round(500_000, true).expect("record");
        assert_eq!(done.elapsed_seconds, 60);
        assert!(done.auto);
        assert!(!s.is_active(600_000));
        assert!(s.close_round(600_000, false).is_none());
        assert_eq!(s.task_id.as_deref(), Some("t1"));
    }

    #[test]
    fn tray_title_marks_paused_and_falls_back() {
        let ctx = TrayContext {
            show_timer: true,
            timer_label: "写论文".into(),
            rest: "完成 2/5".into(),
            fallback: "流沙".into(),
        };
        let mut s = running_at(0, 1500);
        assert_eq!(compose_tray_title(&s, &ctx, 60_000), "24:00 写论文 · 完成 2/5");
        s.accumulated_ms = 60_000;
        s.running = false;
        s.resumed_at = None;
        assert_eq!(compose_tray_title(&s, &ctx, 90_000), "⏸ 24:00 写论文 · 完成 2/5");
        let idle = TimerSnapshot::default();
        let empty = TrayContext { fallback: "流沙".into(), ..TrayContext::default() };
        assert_eq!(compose_tray_title(&idle, &empty, 0), "流沙");
    }
}
