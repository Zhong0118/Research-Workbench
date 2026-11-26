# macOS 安装、状态栏与本地数据说明

**流沙 · Sandglass** 面向 Apple Silicon Mac，基于 Tauri 2 与本地 SQLite 构建，无需联网与账号。

## 本地开发与打包

```bash
npm install
npm run dev:desktop   # 启动 macOS 桌面与状态栏实时联调
npm run check         # ESLint + Vitest + TypeScript + Vite 构建
npm run dist:mac      # 构建 arm64 .app 与 .dmg
```

构建产物位于：
- `src-tauri/target/release/bundle/macos/Sandglass.app`
- `src-tauri/target/release/bundle/dmg/Sandglass_2.0.0_aarch64.dmg`

## 弹性状态栏与 Popover

- 应用启动后常驻 macOS 顶部状态栏，右侧文字根据「状态栏与主题」页勾选的积木实时刷新。
- **左键点击**状态栏图标/文字：在图标正下方弹出毛玻璃快捷面板（专注控制、今日焦点勾选、1 秒速记/补记刚做完的事），点击外部自动收起。
- **右键点击**状态栏图标：打开原生菜单（打开主窗口 / 进入深潜专注 / 查看今日沉淀卡 / 退出）。

## 本地数据位置与备份

SQLite 数据库位于：
```text
~/Library/Application Support/com.sandglass.workbench/sandglass.db
```

可通过「状态栏与主题 → 导出 JSON 备份」随时做完整迁移备份，也可导出 `.ics` 日历文件与高清 PNG 今日沉淀卡。
