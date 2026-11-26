import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from '../data/repository';

export type WindowLabel = 'main' | 'popover';

export function currentWindowLabel(): WindowLabel {
  if (typeof window === 'undefined') return 'main';
  return new URLSearchParams(window.location.search).get('window') === 'popover' ? 'popover' : 'main';
}

export const desktopBridge = {
  isDesktop: () => isTauriRuntime(),

  async showMainWindow(route?: string): Promise<void> {
    if (!isTauriRuntime()) return;
    await invoke('show_main_window_cmd', { route: route ?? null });
  },

  async hidePopover(): Promise<void> {
    if (!isTauriRuntime()) return;
    await invoke('hide_popover_cmd');
  },

  async setBadgeCount(count: number): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().setBadgeCount(count > 0 ? count : undefined);
    } catch {
      // ignore
    }
  },

  async setCloseToTray(enabled: boolean): Promise<boolean> {
    if (!isTauriRuntime()) return enabled;
    return invoke<boolean>('set_close_to_tray', { enabled });
  },

  /** 托盘菜单与提示文字随主题语汇切换（仅主窗口调用） */
  async setTrayLabels(labels: { show: string; hyperfocus: string; review: string; quit: string; tooltip: string }): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await invoke('set_tray_labels', { labels });
    } catch {
      // 托盘不可用时忽略
    }
  },

  async setAutoLaunch(enabled: boolean): Promise<boolean> {
    if (!isTauriRuntime()) return enabled;
    const { enable, disable, isEnabled } = await import('@tauri-apps/plugin-autostart');
    if (enabled) await enable();
    else await disable();
    return isEnabled();
  },

  async openDataDirectory(): Promise<void> {
    if (!isTauriRuntime()) return;
    await invoke('open_data_directory');
  },

  async openLocalPath(path: string): Promise<{ ok: boolean; message: string }> {
    const trimmed = path.trim();
    if (!trimmed) return { ok: false, message: '路径为空' };
    if (isTauriRuntime()) {
      try {
        await invoke('open_local_path_cmd', { path: trimmed });
        return { ok: true, message: `已打开 ${trimmed}` };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : String(err) };
      }
    }
    try {
      await navigator.clipboard.writeText(trimmed);
      return { ok: true, message: `浏览器预览模式已复制路径：${trimmed}` };
    } catch {
      return { ok: true, message: `本地路径：${trimmed}` };
    }
  },

  async pickLocalPath(directory = true): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({ directory, multiple: false });
      return typeof selected === 'string' ? selected : null;
    } catch {
      return null;
    }
  },

  async openExternal(url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) return;
    if (isTauriRuntime()) {
      const { open } = await import('@tauri-apps/plugin-shell');
      await open(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  async sendNotification(title: string, body: string): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      const { isPermissionGranted, requestPermission, sendNotification } = await import(
        '@tauri-apps/plugin-notification'
      );
      let granted = await isPermissionGranted();
      if (!granted) {
        const perm = await requestPermission();
        granted = perm === 'granted';
      }
      if (granted) {
        sendNotification({ title, body, autoCancel: true });
      }
    } catch {
      // ignore
    }
  },

  async saveTextFile(suggestedName: string, contents: string): Promise<string | null> {
    if (isTauriRuntime()) {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeTextFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({ defaultPath: suggestedName });
      if (!path) return null;
      await writeTextFile(path, contents);
      return path.split(/[\\/]/).pop() ?? suggestedName;
    }
    const blob = new Blob([contents], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = suggestedName;
    a.click();
    URL.revokeObjectURL(url);
    return suggestedName;
  },

  async savePngDataUrl(suggestedName: string, dataUrl: string): Promise<string | null> {
    if (isTauriRuntime()) {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({ defaultPath: suggestedName });
      if (!path) return null;
      const base64 = dataUrl.split(',')[1] ?? '';
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      await writeFile(path, bytes);
      return path.split(/[\\/]/).pop() ?? suggestedName;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = suggestedName;
    a.click();
    return suggestedName;
  },

  async listenNavigate(cb: (route: string) => void): Promise<() => void> {
    if (!isTauriRuntime()) return () => {};
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen<string>('sandglass:navigate', (event) => {
      if (typeof event.payload === 'string') cb(event.payload);
    });
    return () => unlisten();
  },

  /** 广播「数据已落盘」，带上来源窗口，接收方据此忽略自己发出的事件 */
  async emitStateSync(source: WindowLabel): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      const { emit } = await import('@tauri-apps/api/event');
      await emit('sandglass:sync', { source, at: Date.now() });
    } catch {
      // ignore
    }
  },
  async listenStateSync(cb: (source: WindowLabel | null) => void): Promise<() => void> {
    if (!isTauriRuntime()) return () => {};
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen<{ source?: WindowLabel } | number>('sandglass:sync', (event) => {
      const payload = event.payload;
      cb(typeof payload === 'object' && payload?.source ? payload.source : null);
    });
    return () => unlisten();
  },
};
