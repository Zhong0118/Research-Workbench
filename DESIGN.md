# 流沙 · Sandglass 设计规范

更新：2026-11-27

## 方向
面向 macOS 的本地优先个人推进、统计与每日复盘工作台。采用克制的「微像素 / 点阵精工」视觉语言（白底主画布配低透明度 1px 点阵底纹、墨黑与钴蓝辅色、红仅用于逾期与危险操作），以真实像素格落沙引擎、点阵计时器与居中弹窗交互替代传统圆角 SaaS 模板。

## 品牌资产（不动）
- 主品牌：流沙 · Sandglass，配套 Apple HIG 陶瓷玻璃沙漏图标（`src-tauri/icons/icon.icns`）与像素格沙漏徽章（`src/components/AmbientEmblem.tsx`）（用户确认）
- 副皮肤：潮汐（Tide）与星轨（Meridian），切换像素徽章物理模式与蓝色系微调，不改布局与信息架构（用户确认）
- 主色体系：冷白为主底色，墨黑与钴蓝为辅色，红色仅用于逾期与危险操作；同步支持深色模式与跟随系统（用户确认）
- 图标规范：全站统一使用 `lucide-react` 线性图标与微像素 SVG 标志，不使用 emoji（用户确认）

## 语义角色
全部设计变量定义在 `src/styles/tokens.css`，页面组件一律引用变量，不写死孤立色值。
- `--bg-window`、`--bg-sidebar`、`--bg-surface`、`--dot-color`：三层表面层级与 16px 点阵网格底纹（用户确认）
- `--bg-chamber`：深色高对比控制台表面，仅用于全屏专注层与今日小结卡片（用户确认）
- `--accent`、`--accent-soft`、`--accent-ink`：用于主按钮、导航激活态、专注计时冒号与核心数据系列（用户确认）
- `--danger`、`--warning`、`--success`：分别用于逾期/紧急截止、高频顺延与停滞预警、完成态与临时补记（Agent 推断）
- 字体与数字：`--font-sans`（系统中文无衬线）保证正文与笔记清晰易读；`--font-mono` 配合 `.num` 与 `src/components/PixelClock.tsx` 点阵数字用于计时器、统计指标与时间轴（用户确认）
- 形状与动效：收紧圆角至 `--radius-sm`（4px）至 `--radius-xl`（10px），搭配 `--shadow-card` / `--shadow-btn` 实体微偏移阴影与短促按压下沉感（用户确认）

## 可用组件
- 样式与动效基础：Tailwind CSS v4（`src/index.css`）+ `framer-motion` + `lucide-react`（用户确认）
- `src/components/AmbientEmblem.tsx`：离散像素格细胞自动机物理引擎（流沙、潮汐、星轨）与 `MotifIcon`（用户确认）
- `src/components/PixelClock.tsx`：5×7 点阵 LED 计时器数字组件（用户确认）
- `src/components/PixelMeter.tsx`：离散方块分段进度条组件（用户确认）
- `src/components/Dialog.tsx` 与 `src/components/TaskDialog.tsx`：居中 macOS 弹窗基座与完整任务新建/编辑弹窗（用户确认）
- `src/components/PopoverApp.tsx`：macOS 状态栏下拉快捷面板，复用同一 Zustand store（用户确认）
- `src/components/HyperfocusOverlay.tsx`：全屏专注层与 Web Audio 白噪音控制台（用户确认）
- `src/components/CommandPalette.tsx`：`⌘K` 全局搜索与快捷命令浮层（Agent 推断）
- `src/components/SandBurstEffect.tsx`：任务完成时的方形像素粒消散反馈（用户确认）

## 样板页面
- `src/views/TodayView.tsx`：多项目主控台（微像素专注台 + 横向项目轨道、阶段步进条、14 天真实投入点阵、一键打开本地目录/链接 + 待交付成果验收墙）（用户确认）
- `src/views/ProjectsView.tsx`：项目工作台（项目切换条 + 阶段任务 Trello 拖拽板 + 里程碑/交付物与阶段性总结 + 对象与本地路径/链接绑定）（用户确认）
- `src/views/CalendarView.tsx`：双层多项目甘特时间轴（计划里程碑横条 × 每日真实投入点阵 + 底部阶段检查栏，右上角保留周排期切换）（用户确认）
- `src/views/TelemetryView.tsx`：复盘与档案（专注统计 + 按归属对象筛选的阶段性总结与交付档案 + PNG/Markdown 汇报导出）（用户确认）

## 用户取舍
- 2026-11-26：锁定 Tauri 2 + SQLite + React 19 + Tailwind 技术栈，不迁 SwiftUI 或 GPUI（用户确认）
- 2026-11-26：主品牌定为流沙（Sandglass），保留潮汐与星轨作为设置页可切换副皮肤，并支持浅色/深色/跟随系统（用户确认）
- 2026-11-27：用居中 Dialog 取代右侧抽屉，去掉 AI 造词与顶栏深蓝大横幅，整体视觉收束为克制的微像素点阵精工风，中文正文保持系统无衬线字体（用户确认）

## 不要做
- 不得使用锯齿像素中文字体或 4px 厚黑复古描边，确保长时间读写舒适（用户确认）
- 不得在卡片内部再嵌套带边框的小卡片或重新引入右侧企业后台抽屉（用户确认）
- 不得在界面中出现低于 4.5:1 对比度的小字号文本（<14px）或使用 emoji 替代图标（Agent 推断）
