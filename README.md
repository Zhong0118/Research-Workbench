# 流沙 · Sandglass

本地优先的 macOS 个人项目推进、实时遥测与每日沉淀工作台。基于 **Tauri 2 + SQLite + React 19 + Tailwind CSS v4 + Framer Motion** 构建。

## 核心能力

- **今日流沙台（Today）**：实时 Canvas 物理粒子沙漏舱（支持番茄 / 正计时 / 冲刺下一日程三种模式）、Web Audio 零依赖环境白噪（流沙 / 轻雨 / 深海）、今日沙层断面、Top 3 核心焦点、微步骤拆解、流沙陷阱拖延识别（顺延 ≥3 次自动标出）与计划外成果补记（Quick Win）。
- **遥测与沉淀大屏（Telemetry）**：24h 心流极坐标时钟、近 14 天专注与产出双轴趋势、近 90 天热力沙盘、专注深度分布、项目健康度与停滞预警、晚间 1 分钟复盘，以及可一键导出高清 PNG 与 Markdown 日报的 **今日流沙沉淀卡**。
- **项目与路线图（Projects）**：状态看板（拖拽切换）、概览卡片与里程碑时间线三视图，附滑出式项目详情抽屉。
- **时间块排期（Calendar）**：待排期任务池一键排入周时间轴 / 月历 + 全局 DDL 脉冲条 + `.ics` 日历导出。
- **笔记资料库（Notes）**：支持随手记 / 会议纪要 / 实验记录 / 文献书签（含作者、DOI、阅读状态与安全外链）的分屏 Markdown 写作。
- **macOS 弹性状态栏与 Popover**：自由勾选组合状态栏积木（专注倒计时 / 今日落沙进度 / 下一日程 / 置顶 DDL / 累计时长），点击状态栏图标弹出毛玻璃快捷面板，失焦自动收起。
- **主题与副皮肤**：主品牌 **流沙（Sandglass）**，内置可选副皮肤 **潮汐（Tide）** 与 **星轨（Meridian）**，完整支持极昼白 / 深海黑 / 跟随系统。

## 开发与打包

```bash
npm install
npm run dev          # 浏览器快速预览 (http://localhost:1430)
npm run dev:desktop  # 启动 Tauri 2 macOS 桌面与状态栏联调
npm run check        # ESLint + Vitest 单测 + TypeScript + Vite 构建
npm run dist:mac     # 构建 Apple Silicon macOS .app 与 .dmg
```

## 独立初始化新 GitHub 仓库

```bash
git init
git add .
git commit -m "feat: initial Sandglass v2 macOS workbench"
git branch -M main
git remote add origin <你的新仓库地址>
git push -u origin main
```
