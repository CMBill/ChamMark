# Markdown 预览

只做预览的浏览器应用（Chromium）：Vite 7 + React 19 + TypeScript，用
[Streamdown](https://streamdown.ai/) 渲染 Markdown，按顶层块窗口化，支持文首属性、
GitHub 提示框、KaTeX 数学公式、相对图片、相对链接与页内锚点、页内查找、大纲和亮暗主题。

## 运行

```bash
pnpm install
pnpm dev          # http://localhost:5173/
pnpm test         # vitest 单测
pnpm build        # 类型检查 + 生产构建
pnpm fixtures     # 重新生成 fixtures/long.md 与 fixtures/large.md
```

### 浏览器与文件夹选择

- **Google Chrome**：使用原生 `showDirectoryPicker({ mode: 'read' })`。选完文件夹后
  Chrome 会再弹一次「Allow this site to view and copy files?」目录授权确认，点
  **Allow** 即可读取（浏览器安全机制，无法跳过）；点拒绝或取消视为无操作。
- **Firefox、Edge 以及其他 Chromium 内核的内置浏览器**（例如 OpenChamber 的内置浏览器）：
  自动改用 `<input type="file" webkitdirectory>` 选择文件夹，并把选中的文件包装成只读的
  内存目录句柄。OpenChamber 内置的 Electron 浏览器会拒绝页面的目录权限请求（选完文件夹后
  `showDirectoryPicker` 返回 `AbortError`），走这个回退后可以正常列出文件、读取正文和加载图片。
- 页内查找高亮使用 CSS Custom Highlight API（现代 Chromium 与 Firefox 支持；不支持时
  查找仍可计数和滚动，只是不显示高亮）。

### 夹具模式

开发服务器地址带 `?fixture` 时（`http://localhost:5173/?fixture`），点「打开文件夹」会得到
基于 `fixtures/` 的内存目录句柄，不弹系统选择器：

- `short/article.md`：公式、提示框、任务列表、表格、代码围栏、`<details>`、相对链接、
  页内锚点，以及列表末尾需要滚动到附近才加载的图片。
- `short/other.md`：相对链接跳转目标，包含一张缺失图片用于验证失败回退。
- `frontmatter.md`：YAML 映射文首属性表。
- `unsafe.md`：脚本、iframe、video、事件属性、`javascript:` 链接等不安全输入。
- `long.md`：1000 个顶层块，末尾段落含标记词 `QUARTZ-END-42`，末尾标题为 `末尾标题`。
- `large.md`：超过 512000 字符，用于验证大文件提示。

生产构建不走夹具：Chrome 调用 `window.showDirectoryPicker({ mode: 'read' })`，其他环境
使用 `webkitdirectory` 目录选择回退。用真实选择器打开 `fixtures/` 目录后，文件列表、读取和
图片加载应与夹具模式一致。

## 目录

```
src/
  main.tsx                 入口，引入 KaTeX 样式与全局 CSS
  App.tsx                  侧栏、工具栏、文件/主题/查找/大纲状态
  files/directory.ts       打开目录、递归列 .md、按段读文件
  files/inputDirectory.ts  webkitdirectory 回退：把 FileList 包装成只读目录句柄
  files/paths.ts           相对 URL 与路径归一化，拒绝逃出根与协议
  dev/fixtureDirectory.ts  dev-only 夹具目录句柄
  preview/Preview.tsx      滚动容器、大文件提示、错误边界、清理
  preview/MarkdownView.tsx 文首属性 + Streamdown 配置
  preview/frontmatter.ts   文首解析
  preview/plugins.ts       remarkAlerts、GFM/CJK 单波浪线包装、数学插件
  preview/policy.ts        URL / input / 宽高策略（raw 之后、sanitize 之前）
  preview/schema.ts        rehype-sanitize schema
  preview/components.tsx   a、img、code、pre、table、blockquote
  preview/assets.ts        AssetStore：IntersectionObserver、blob URL 生命周期
  preview/window.ts        MarkdownWindow、blockKey、estimateHeight
  preview/WindowedBlock.tsx
  preview/headings.ts      标题文字、slug、重名后缀、锚点滚动
  preview/findRanges.ts    大小写折叠匹配
  preview/find.tsx         查找栏与 CSS Custom Highlight
  preview/outline.tsx      大纲面板
  preview/markdown.css     主题变量、应用布局与 .markdown-content 样式
fixtures/                  夹具
scripts/make-fixtures.mjs  生成 long.md、large.md
```

## 说明

- 第一版不做 Mermaid、代码高亮、`$x$` 行内公式（只认 `$$…$$`）、音视频、`srcset`、
  脚注等；围栏显示为带语言名的等宽文本。
- 从 OpenChamber 改编的代码保留了 MIT 版权声明，见 `THIRD_PARTY_NOTICES.md`。
