# 流沙 · Sandglass 设计规范

更新：2026-11-27

## 方向
面向 macOS 的本地优先个人长期多项目推进、实时遥测与每日复盘工作台。保留「点阵 / 像素」基因，但从 26×30 的小像素格升级为**高分辨率细点阵粒子**：主视觉是大画幅、可承载真实数据的点阵场景，而不是角落里的小徽章。首页分为「意境态」（高留白、主视觉居中、单一入口）与「推进态」（详细数据），两者之间用共享元素形变连贯过渡。红色仅用于逾期与危险操作。

## 品牌资产（不动）
- 主品牌：流沙 · Sandglass，配套 Apple HIG 陶瓷玻璃沙漏图标（`src-tauri/icons/icon.icns`）与像素格沙漏徽章（`src/components/AmbientEmblem.tsx`）（用户确认）
- 三套主题是完整的「主题包」：流沙（Sandglass）、潮汐（Tide）、星轨（Meridian）各自拥有色板与材质、圆角与阴影、动效曲线、主视觉场景、完成反馈、主题图标、文案语汇、默认白噪音、导出卡片样式与托盘文案；三者共用同一套布局与信息架构（用户确认，2026-11-27）
- 色彩不再限定白 / 黑 / 钴蓝：三套均支持浅色 / 深色 / 跟随系统（用户确认，2026-11-27）。各主题具体色板的方向草案——流沙暖砂纸感（米白、赭石、墨）、潮汐海玻璃青与雾白（深色为深海蓝）、星轨深色优先的夜空靛与银（浅色为天文图纸感）——以视觉对比原型的结论为准（Agent 推断，待确认）
- 图标规范：全站统一使用 `lucide-react` 线性图标与微像素 SVG 标志，不使用 emoji（用户确认）

## 语义角色
全部设计变量定义在 `src/styles/tokens.css`，页面组件一律引用变量，不写死孤立色值。
- `--bg-window`、`--bg-sidebar`、`--bg-surface`、`--dot-color`：三层表面层级与 16px 点阵网格底纹（用户确认）
- `--bg-chamber`：深色高对比控制台表面，用于全屏专注层与 Toast；由各主题自行定义，不再写死深蓝（Agent 推断）
- 表面层级（Phase 1 落地）：L0 画布（不做卡片）/ L1 每页唯一主操作区 / L2 次级信息（无边框、细线分组）/ L3 低频辅助（折叠或检查面板）；禁止整页同权卡片平铺（Agent 推断）
- `--accent`、`--accent-soft`、`--accent-ink`：用于主按钮、导航激活态、专注计时冒号与核心数据系列（用户确认）
- `--danger`、`--warning`、`--success`：分别用于逾期/紧急截止、高频顺延与停滞预警、完成态与临时补记（Agent 推断）
- 字体与数字：`--font-sans`（系统中文无衬线）保证正文与笔记清晰易读；`--font-mono` 配合 `.num` 与 `src/components/PixelClock.tsx` 点阵数字用于计时器、统计指标与时间轴（用户确认）
- 形状与动效：收紧圆角至 `--radius-sm`（4px）至 `--radius-xl`（10px），搭配 `--shadow-card` / `--shadow-btn` 实体微偏移阴影与短促按压下沉感（用户确认）

## 可用组件
- 样式与动效基础：Tailwind CSS v4（`src/index.css`）+ `framer-motion` + `lucide-react`（用户确认）
- `src/components/AmbientEmblem.tsx`：点阵主视觉引擎（流沙、潮汐、星轨）与 `MotifIcon`；渲染循环只依赖主题与尺寸，进度与运行态经 ref 读取，不得因每秒数据变化重建循环（Agent 推断）
- `src/components/ConfirmDialog.tsx`：全局二次确认，由 `requestConfirm()` 驱动；所有删除与覆盖数据的操作必须经过它（Agent 推断）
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

## 工程约束
- 计时器唯一事实源在 Rust（`src-tauri/src/timer.rs`），按墙钟推算；前端只发命令、订阅 `sandglass:timer`，不得在 WebView 内累加秒数。状态栏计时文字由 Rust 每秒拼接，暂停显示 `⏸`（用户确认，2026-11-27）
- 一轮专注结束只能通过「取走」语义交给一个窗口记录；开始新一轮会先结算上一轮，绝不静默丢弃；不足 1 分钟不计入（Agent 推断）
- 持久化为防抖整快照写入，窗口隐藏前强制落盘；同步事件带来源窗口并忽略自身；读取或解析失败只备份并报错，绝不用演示数据覆盖（Agent 推断）
- 白噪音只由主窗口播放，跟随「计时进行中 + 未静音」（Agent 推断）

## 用户取舍
- 2026-11-26：锁定 Tauri 2 + SQLite + React 19 + Tailwind 技术栈，不迁 SwiftUI 或 GPUI（用户确认）
- 2026-11-26：主品牌定为流沙（Sandglass），保留潮汐与星轨作为设置页可切换副皮肤，并支持浅色/深色/跟随系统（用户确认）
- 2026-11-27：用居中 Dialog 取代右侧抽屉，去掉 AI 造词与顶栏深蓝大横幅，整体视觉收束为克制的微像素点阵精工风，中文正文保持系统无衬线字体（用户确认）
- 2026-11-27（改版）：打破白 / 黑 / 钴蓝色彩约束，三主题各自立住风格；保留点阵基因但提高分辨率、改用细点阵粒子；计时器迁入 Rust；删除习惯（Habit）模块与「冲刺」计时模式；首页拆分意境态 / 推进态（用户确认）

## 不要做
- 不得使用锯齿像素中文字体或 4px 厚黑复古描边，确保长时间读写舒适（用户确认）
- 不得在卡片内部再嵌套带边框的小卡片或重新引入右侧企业后台抽屉（用户确认）
- 不得在界面中出现低于 4.5:1 对比度的小字号文本（<14px）或使用 emoji 替代图标（Agent 推断）
