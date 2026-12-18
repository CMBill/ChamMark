# ChamMark

只做预览的 Markdown 应用：Vite 7 + React 19 + TypeScript，用
[Streamdown](https://streamdown.ai/) 渲染 Markdown，按顶层块窗口化，支持文首属性、
GitHub 提示框、代码高亮、KaTeX 数学公式（`$x$` 与 `$$…$$`）、相对图片、相对链接与页内锚点、
页内查找、大纲、源码/预览切换和亮暗主题。

既可以直接作为浏览器应用运行，也可以用 **Tauri 2** 打包为 Windows / Linux x64 桌面软件。

## 桌面版（Tauri 2）

```bash
pnpm install
pnpm desktop:dev      # 启动 Tauri 开发窗口（Vite 开发服务器 5173）
pnpm desktop:build    # 构建当前平台的安装包
```

- **Windows x64**：`src-tauri/target/release/bundle/nsis/ChamMark_<version>_x64-setup.exe`
- **Linux x64**：`src-tauri/target/release/bundle/deb/*.deb` 与
  `src-tauri/target/release/bundle/appimage/*.AppImage`

Linux 构建需要在 Linux 机器（或 WSL2 / CI）上进行，并安装依赖：

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev \
  libayatana-appindicator3-dev libxdo-dev libssl-dev patchelf file build-essential
```

`.github/workflows/build.yml` 会在 `windows-latest` 与 `ubuntu-22.04` 上分别构建并上传
NSIS 安装包与 deb / AppImage。自动构建的版本号为 `<tauri.conf.json 中的版本>-<7 位提交>`（例如
`0.1.0-37d6d4e`），由 `scripts/ci-version.mjs` 生成并通过 `tauri build --config` 注入，上传的
artifact 名称和安装包文件名都会带上该版本；本地执行 `pnpm desktop:build` 或 `pnpm tauri build` 仍使用
`0.1.0` 正式版本。

### 桌面版特性

- **原生目录选择**：工具栏「打开文件夹」通过 Rust 端 `dialog` 选择目录，再经 IPC 按根目录令牌
  读取，渲染层使用与 `FileSystemDirectoryHandle` 同形的代理句柄，越界路径和符号链接逃逸会被
  后端拒绝。
- **文件关联**：安装后在 Windows / Linux（deb）上双击 `.md`、`.markdown` 文件会用 ChamMark
  打开。以关联方式打开时，内部以该文件所在目录为读取根（用于解析相对图片和相对链接），
  但侧栏只显示「当前文件」，不会列出父目录内容；点击「打开文件夹」后恢复完整目录列表。
- **单实例**：程序已运行时再次双击 `.md`，新启动的实例会把文件转交给已有窗口并聚焦，不会开
  第二个窗口。
- **拖放打开**：把 `.md` / `.markdown` 文件拖进窗口即可打开（同样为单文件侧栏模式）。
- **外部链接**：`http(s)://` 与 `mailto:` 链接通过系统默认浏览器 / 邮件客户端打开，其他协议
  被拒绝。
- AppImage 不会自动向系统注册 MIME 关联；需要文件关联时请安装 deb，或使用 AppImageLauncher
  等工具做桌面集成。暂不内置中文字体，使用系统字体（字体栈已包含 Noto Sans CJK、文泉驿等）。

## 浏览器版

```bash
pnpm dev          # http://localhost:5173/
pnpm test         # vitest 单测（含 Tauri 桥接的 mock 测试）
pnpm build        # 类型检查 + 前端构建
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

- `short/article.md`：行内与块级公式、提示框、任务列表、表格、带语法高亮的代码围栏与未知语言围栏、
  `<details>`、相对链接、页内锚点，以及列表末尾需要滚动到附近才加载的图片。
- `short/other.md`：相对链接跳转目标，包含一张缺失图片用于验证失败回退。
- `frontmatter.md`：YAML 映射文首属性表。
- `unsafe.md`：脚本、iframe、video、事件属性、`javascript:` 链接等不安全输入。
- `long.md`：1000 个顶层块，末尾段落含标记词 `QUARTZ-END-42`，末尾标题为 `末尾标题`。
- `large.md`：超过 512000 字符，用于验证大文件提示。

## 目录

```
src/
  main.tsx                 入口，引入 KaTeX 样式与全局 CSS
  App.tsx                  侧栏、工具栏、文件/主题/视图/查找/大纲状态、Tauri 启动文件与拖放
  desktop/tauri.ts         Tauri 桥接：目录代理句柄、IPC 命令、事件监听
  files/directory.ts       打开目录、递归列 .md、按段读文件
  files/inputDirectory.ts  webkitdirectory 回退：把 FileList 包装成只读目录句柄
  files/paths.ts           相对 URL 与路径归一化，拒绝逃出根与协议
  dev/fixtureDirectory.ts  dev-only 夹具目录句柄
  preview/Preview.tsx      滚动容器、大文件提示、错误边界、清理
  preview/SourceView.tsx   只读原文视图、源码高亮与源码内查找
  preview/MarkdownView.tsx 文首属性 + Streamdown 配置
  preview/frontmatter.ts   文首解析
  preview/plugins.ts       remarkAlerts、GFM/CJK 单波浪线包装、数学插件
  preview/codeText.ts      围栏语言与代码原文提取
  preview/codeHighlight.ts Shiki 高亮实例（按需加载）
  preview/highlightClient.ts  共享的按需高亮器加载入口
  preview/useCodeHighlight.ts  代码块异步高亮 hook
  preview/codeTokens.tsx   高亮 token 行渲染与主题变量
  preview/sourceFences.ts  源码围栏扫描与逐行高亮覆盖
  preview/useSourceHighlight.ts  源码 Markdown 与围栏异步高亮 hook
  preview/policy.ts        URL / input / 宽高策略（raw 之后、sanitize 之前）
  preview/schema.ts        rehype-sanitize schema
  preview/components.tsx   a、img、code、高亮 pre、table、blockquote
  preview/assets.ts        AssetStore：IntersectionObserver、blob URL 生命周期
  preview/window.ts        MarkdownWindow、blockKey、estimateHeight
  preview/WindowedBlock.tsx
  preview/headings.ts      标题文字、slug、重名后缀、锚点滚动
  preview/findRanges.ts    大小写折叠匹配
  preview/find.tsx         查找栏与 CSS Custom Highlight
  preview/outline.tsx      大纲面板
  preview/markdown.css     主题变量、应用布局与 .markdown-content 样式
src-tauri/
  Cargo.toml                Rust 依赖与包信息
  tauri.conf.json           窗口、CSP、打包与文件关联配置
  tauri.windows.conf.json   Windows 目标：nsis
  tauri.linux.conf.json     Linux 目标：deb + appimage
  capabilities/default.json 仅授予 core:default
  src/lib.rs                目录/文件读取命令、路径校验、单实例、启动参数
fixtures/                   夹具
scripts/make-fixtures.mjs   生成 long.md、large.md
scripts/ci-version.mjs      为 GitHub Actions 生成带提交号的构建版本号
```

## 说明

- GitHub 提示框按 GitHub 主题样式渲染：彩色左边框、Octicon 图标和 `Note` / `Tip` / `Important` / `Warning` / `Caution` 标题，
  支持嵌套提示框并跟随亮暗主题。
- 代码围栏用 `@streamdown/code` 的 Shiki 高亮器按需高亮，随主题在 GitHub Light / GitHub Dark 间切换；
  语言名别名可用，没有语法定义的语言和未加载完成时显示为带语言名的等宽文本。不显示行号和下载按钮；
  顶部栏右侧提供复制按钮，复制原始代码（保留缩进和空白）；左侧的换行按钮可切换长行自动折行（默认横向滚动）。
- 表格右上角上方提供复制按钮，将表格复制为 Markdown 管道表格：保留表头对齐标记，公式还原为 `$...$`，
  图片取替代文本，复选框记为 `[x]` / `[ ]`；左侧的换行按钮可切换单元格内容自动折行（默认不换行、横向滚动）。
- 公式按定界符区分：单美元符号 `$x$`、`$a^2+b^2=c^2$` 渲染为行内公式，双美元符号 `$$…$$` 始终渲染为块级公式；
  段落中的 `$$…$$` 会拆成前后文字段落和独立的块公式。块级公式内部右上角提供复制按钮，复制原始 TeX 公式。
  行内代码和围栏代码不解析公式。价格等文本里的美元符号用 `\$` 转义（`$5 和 $10` 会被当成一个公式）。
- 工具栏的「源码」/「预览」按钮在只读原文和渲染预览之间切换。源码视图显示包括文首属性、公式定界符和围栏标记在内的完整原文，
  使用等宽字体并自动换行，支持现有查找但不提供大纲；切回预览时保留之前的滚动位置和 `<details>` 展开状态。
- 源码模式用同一 Shiki 高亮器着色 Markdown 语法，并把顶层围栏内的代码按声明的语言着色（未知语言、外围栏和超过 512000 字符的大文件保持纯文本）；
  引用或列表项里的嵌套围栏只应用 Markdown 基础着色，文首 YAML 不单独按 YAML 高亮。
- 暂不包含 Mermaid、音视频、`srcset`、脚注等。
- 从 OpenChamber 改编的代码保留了 MIT 版权声明，见 `THIRD_PARTY_NOTICES.md`。
