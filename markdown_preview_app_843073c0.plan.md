---
name: Markdown preview app
overview: 在独立工作区新建一个只做预览的浏览器应用：用 Streamdown 渲染 Markdown，按 OpenChamber 文件预览的规则做窗口化、消毒、文首属性和本地图片，不搬聊天渲染器。
todos:
  - id: scaffold
    content: 新建 Vite 7 + React 19 + TS 仓库，钉死 streamdown 2.7.1、math、cjk、rehype-sanitize 6、katex、yaml，接入 KaTeX 样式与 vitest
    status: pending
  - id: files
    content: 实现目录打开、递归 .md 列表、路径归一化与读取，以及 ?fixture 夹具目录句柄
    status: pending
  - id: render
    content: 实现 frontmatter、remarkAlerts、URL 策略、消毒 schema、Streamdown 插件与自定义组件、错误边界
    status: pending
  - id: window
    content: 实现 MarkdownWindow 与 WindowedBlock：占位高度、外边距、hold、选区、details 保活
    status: pending
  - id: assets
    content: 实现 AssetStore：近视口读相对图片、blob 生命周期、失败回退
    status: pending
  - id: find-outline
    content: 实现标题 slug、锚点滚动、查找高亮与大纲面板
    status: pending
  - id: style
    content: 写 .markdown-content 样式与亮暗变量，统一 24px 行高与块间距
    status: pending
  - id: prove
    content: 纯函数加单测，用 ?fixture 在浏览器走完成标准，再用真实目录选择器人工验证一次
    status: pending
isProject: false
---
# 独立 Markdown 预览应用

在空工作区新建项目，不要改 OpenChamber(https://github.com/openchamber/openchamber/)。行为按下面的约定实现。OpenChamber 只作对照，路径是 [`packages/ui/src/components/views/files/view/renderFileMarkdownPreview.tsx`](packages/ui/src/components/views/files/view/renderFileMarkdownPreview.tsx) 和 [`packages/ui/src/components/chat/markdown/`](packages/ui/src/components/chat/markdown/)。从那里复制成段代码时，在新项目保留 OpenChamber 的 MIT 版权声明。

## 已定的范围

浏览器应用，Vite 7 + React 19 + TypeScript。只支持 Chromium（需要 `showDirectoryPicker` 和 CSS Custom Highlight API）。只预览，没有编辑器。

第一版包含：GFM（关闭单波浪线删除线、不含脚注）、`$$` 数学公式、原始 HTML 消毒、GitHub 提示框、文首属性表、按块窗口化、相对图片、相对链接与页内锚点、页内查找、大纲、亮色和暗色主题。

第一版不做：Mermaid、代码高亮、把 `svg` 围栏画成图、会话链接、扩展链接、仓库引用、评论、文件标签、Streamdown 解析缓存补丁、`\[…\]` 与 `\(…\)` 数学定界符（不搬 `remarkMathCompatibility` 和 `parseMarkdownBlocksWithMath`）、音视频与 `<picture>`/`<source>` 标签、`srcset`。围栏显示成带语言名的等宽文本。

界面文案用中文，代码和注释用英文。

## 依赖与工具

钉死 `streamdown@2.7.1`、`@streamdown/math@1.1.0`、`@streamdown/cjk@1.0.6`、`rehype-sanitize@6.0.0`、`katex@0.19.1`、`yaml@2.8.1`；React 19，Vite 7，TypeScript。`katex` 必须是直接依赖：`@streamdown/math` 只返回样式路径 `katex/dist/katex.min.css`，不注入，pnpm 的严格布局下从传递依赖里 import 不到。入口 `main.tsx` 引入 `katex/dist/katex.min.css`。`rehype-raw` 不单列依赖，用 `defaultRehypePlugins.raw`。

开发依赖加 `vitest` 跑纯函数单测。不引入 Tailwind、OpenChamber、Electron、Tauri。

```
src/
  main.tsx
  App.tsx                     侧栏、工具栏、文件/主题状态
  files/directory.ts          打开目录、递归列 .md、读文本
  files/paths.ts              相对 URL 与路径归一化，拒绝逃出根
  dev/fixtureDirectory.ts     dev-only 目录句柄夹具
  preview/Preview.tsx         滚动容器、大文件提示、错误边界
  preview/MarkdownView.tsx    frontmatter + Streamdown 配置
  preview/frontmatter.ts
  preview/plugins.ts          remarkAlerts、插件列表、单波浪线包装
  preview/policy.ts           rehype policy：URL、data 图片、input、宽高
  preview/schema.ts           rehype-sanitize schema
  preview/components.tsx      a、img、code、pre、table、blockquote
  preview/assets.ts           AssetStore：IntersectionObserver、blob URL
  preview/window.ts           MarkdownWindow、blockKey、estimateHeight
  preview/WindowedBlock.tsx
  preview/headings.ts         标题文字、slug、重名后缀、查找目标
  preview/findRanges.ts       纯函数：大小写折叠匹配
  preview/find.tsx
  preview/outline.tsx
  preview/markdown.css
fixtures/                     夹具（含 short/ 子目录和图片）
scripts/make-fixtures.mjs     生成 long.md、large.md
```

## 打开文件与路径

用户点「打开文件夹」：生产环境调 `showDirectoryPicker({ mode: 'read' })`，拒绝选择（`AbortError`）当作无操作，其他失败在工具栏提示「无法读取该文件夹」。`src/dev/fixtureDirectory.ts` 只在 `import.meta.env.DEV` 且地址带 `?fixture` 时替换这个调用，用 `import.meta.glob('/fixtures/**/*', { query: '?url', import: 'default' })` 构造一个实现 `values()`、`getFileHandle()`、`getDirectoryHandle()`、`queryPermission()`、`requestPermission()` 的内存句柄，`getFile()` 先 `fetch` 再包成 `File`。这样夹具场景在浏览器里可重复、可自动化；真实选择器人工验证一次。

侧栏递归遍历目录，列出 `.md` 和 `.markdown`，跳过 `.excalidraw.md`、以 `.` 开头的目录和文件，按相对路径排序显示。点文件用 `File.text()` 读成字符串，记下相对目录根的路径。

`files/paths.ts` 是链接、图片和图片读取共用的唯一实现：

- 拆掉 `?query` 和 `#fragment`；对路径部分做一次 `decodeURIComponent`（失败即拒绝）；拒绝 NUL、反斜杠、以 `/` 开头、带协议（`^[a-z][a-z\d+.-]*:`）和空路径。
- 以当前文件所在目录为基准按 `/` 归一化，`.` 跳过，`..` 退一级；退到根之外、结果为空或指向目录本身即拒绝。原始 href 里以 `//` 或 `/\` 开头的也拒绝。
- 读文件按段走 `getDirectoryHandle`/`getFileHandle`，某段缺失即为读取失败。`http`、`https`、`mailto`、`data:` 不走目录句柄。

超过 500 KB 时，预览顶部显示「该文件较大（N KB），预览可能受限」，仍然渲染；阈值和 N 都按字符数，`text.length > 512000`，`N = Math.round(text.length / 1024)`，与 OpenChamber 一致。`MarkdownView` 外层放错误边界，渲染抛错时显示「预览不可用」和原文 `<pre>` 纯文本，换文件后重置。

换文件时统一收尾：中止上一份未完成的资源读取并 `revokeObjectURL` 全部地址，关闭查找和大纲，清空高亮，重建 `MarkdownWindow`，滚动回顶部。

## 渲染

`MarkdownView` 先 `splitFrontmatter`，再渲染文首，正文交给 Streamdown。

文首规则照抄 [`frontmatter.ts`](packages/ui/src/components/chat/markdown/frontmatter.ts)：`---` 或 `+++` 加可选 BOM 围住的块。`---` 用 `yaml` 的 `parseDocument`：有错、不是映射时显示原文，空 YAML（`contents === null`）整块移除且不显示属性表；是映射时画键值表，标量为文本，全是标量的列表为标签，其余嵌套值按 `yaml.stringify` 原文放在 `<pre>`。`+++` 一律不解析，按原文显示。这里的「原文」指去掉围栏后的内部文本，和 OpenChamber 的 `FrontmatterProperties` 一样。属性表不进入正文。

Streamdown 配置固定为：

```tsx
<Streamdown
  mode="streaming"
  plugins={{ math, cjk: markdownCjk }}
  remarkPlugins={[...remarkPluginsWithoutSingleTilde, remarkAlerts]}
  rehypePlugins={[defaultRehypePlugins.raw, [rehypeMarkdownPolicy, { filePath }], [rehypeSanitize, schema]]}
  components={markdownComponents}
  BlockComponent={WindowedBlock}
  animated={false} isAnimating={false} parseIncompleteMarkdown={false}
  controls={false} lineNumbers={false} tableMaxHeight={0} codeBlockMaxHeight={0}
  linkSafety={{ enabled: false }} normalizeHtmlIndentation={false}
  data-md-streamdown="" className="md-streamdown"
>
  {body}
</Streamdown>
```

要点：

- `mode="streaming"` 是必须的：`static` 模式整篇一次渲染，忽略 `BlockComponent`，窗口化无从做起。关了 `animated`、`isAnimating`、`parseIncompleteMarkdown` 后不会 remend、不会动画。
- 传入 `remarkPlugins` / `rehypePlugins` 会整体替换默认值。`remarkPluginsWithoutSingleTilde` 从 OpenChamber 的 `streamdownGfm.ts` 抄：GFM 用 `{ singleTilde: false }`，再接 `defaultRemarkPlugins` 其余项（`codeMeta`）。`markdownCjk` 也照 `streamdownPlugins.ts` 包一层：把 `cjk.remarkPluginsAfter` 最后一项再传 `{ singleTilde: false }`。
- 实际顺序由 Streamdown 拼：remark 是 `cjk.remarkPluginsBefore`、我们传的列表、`cjk.remarkPluginsAfter`、`math.remarkPlugin`；rehype 是我们传的列表，然后 `math.rehypePlugin`。不传 `parseMarkdownIntoBlocksFn`，用它默认的分块；带脚注引用/定义或链接引用定义时它自己返回整篇一块，不需要额外代码。
- `math` 是 `createMathPlugin({ singleDollarTextMath: false })`：只认 `$$…$$`（含跨空行的块级 `$$`）。`$x$` 是普通文本。
- 不接 Streamdown 默认的 `harden`。它会给所有链接（包括相对链接和 `#` 锚点）加 `target="_blank"`，把协议相对地址、被删掉 `href` 的 `<a>` 甚至作者写的无 `href` 的 `<a>` 换成英文 `[blocked]` span，和中文文案及点击规则冲突。URL 白名单由 `policy` 和 `sanitize` 两道负责。
- `data-md-streamdown` 落在 Streamdown 根节点上，窗口化靠它的直接子块找 wrapper。

### remarkAlerts

照抄 OpenChamber 的 `remarkAlerts.ts`：只检查 blockquote 第一段的第一个文本节点，匹配 `/^\[!(note|tip|important|warning|caution)\][\t ]*(?:\r?\n|$)/i`，截掉标记；文本空了就移除该节点，紧跟的 `break` 也移除，第一段空了就移除该段；在 `quote.data.hProperties` 写 `dataAlert: kind`（HAST 驼峰属性，DOM 输出 `data-alert`）。五种提示在 CSS 里给不同边色。

### 消毒：policy 与 schema

`policy.ts`（rehype 插件，在 `raw` 之后、`sanitize` 之前）只做 schema 表达不了的事：

- `input`：`type !== 'checkbox'` 的整个删掉（否则 schema 的 `required` 会把它改成禁用复选框）；是复选框的只保留 `type: 'checkbox'`、`checked` 和强制 `disabled: true`。
- `a`：校验 `href`。允许：`http://`/`https://` 绝对地址，`mailto:`，`#fragment`，以及通过 `paths.ts` 语法校验的相对地址；含空白或控制字符、首尾不等、协议相对、逃出根的一律删掉 `href`。组件把无 `href` 的 `a` 渲染成纯文本。
- `img`：校验 `src`。允许：`http://`/`https://` 绝对地址；通过 `paths.ts` 校验的相对地址；`data:image/(png|jpeg|gif|webp);base64,` 后跟严格 base64（`(?:[a-z\d+/]{4})*(?:[a-z\d+/]{2}==|[a-z\d+/]{3}=)?`，不区分大小写）。其余删掉 `src`。`width`/`height` 只留 `/^\d+(?:\.\d+)?%?$/`，否则删掉。
- 其余标签、属性和 class 都交给 schema，不在 policy 里重复。

`schema.ts` 传给 `rehypeSanitize`：

- `tagNames`：`a`、`abbr`、`b`、`blockquote`、`br`、`code`、`dd`、`del`、`details`、`div`、`dl`、`dt`、`em`、`h1`–`h6`、`hr`、`i`、`img`、`input`、`ins`、`kbd`、`li`、`mark`、`ol`、`p`、`pre`、`q`、`s`、`samp`、`section`、`span`、`strike`、`strong`、`sub`、`summary`、`sup`、`table`、`tbody`、`td`、`tfoot`、`th`、`thead`、`tr`、`tt`、`ul`、`var`。
- `strip`（连同子树删除）：`script`、`style`、`iframe`、`frame`、`frameset`、`object`、`embed`、`svg`、`math`、`form`、`template`、`noscript`、`textarea`、`select`、`option`、`button`、`canvas`、`audio`、`video`、`source`、`track`、`picture`、`link`、`meta`、`base`。不在 `tagNames` 也不在 `strip` 的标签只保留子节点。
- `attributes`：
  - `'*'`：`title`、`align`。
  - `a`：`href`。
  - `blockquote`：`[['dataAlert', 'note', 'tip', 'important', 'warning', 'caution']]`。
  - `code`：`[['className', /^language-[\w#+.-]+$/]]`。`language-math` 靠这条保留，KaTeX 由数学插件在消毒之后生成。
  - `img`：`src`、`alt`、`title`、`width`、`height`。
  - `input`：`type`、`checked`、`disabled`；`required: { input: { type: 'checkbox', disabled: true } }`。
  - `li`：`[['className', 'task-list-item']]`；`ul`、`ol`：`[['className', 'contains-task-list']]`；`ol` 另加 `start`。
  - `details`：`open`；`td`、`th`：`colSpan`、`rowSpan`；`h1`–`h6`：`id`。
- `protocols`：`href` 为 `['http', 'https', 'mailto']`，`src` 为 `['http', 'https', 'data']`。`data` 只对图片开放，具体 MIME 和 base64 已由 policy 保证。
- `clobberPrefix: ''`：默认的 `user-content-` 会改掉标题 `id`，让 `#fragment` 找不到作者写的锚点。

没列入 `attributes` 的一律被删：`style`、`class`（上面列出者除外）、`id`（标题除外）、`name`、`srcset`、`poster`、`target`、`rel`、`download`、`ping`、`formaction` 以及所有 `on*`。消毒后的 HAST 就是最终结果，只有 KaTeX 输出在它之后生成（受信任、由 KaTeX 自己转义）。

`<details>` 靠白名单原样显示；第一版不移植 OpenChamber 把原始 `<details><summary>` 再解析成 Markdown 的插件，HTML 块里的 Markdown 按 CommonMark 规则走（需要空行分隔）。

### 自定义组件与样式接口

`components.tsx` 覆盖 `a`、`img`、`code`、`pre`、`table`、`blockquote`。覆盖 `pre` 和 `table` 是为了绕开 Streamdown 自带的代码块和表格外壳（它们靠 Tailwind 类名才有样式，本项目没有 Tailwind）：

- `a`：无 `href` → `<span>` 纯文本。`http://`/`https://` → 渲染 `<a href target="_blank" rel="noopener noreferrer">`，点击交给浏览器。`mailto:` → 普通 `<a>`。`#fragment` 和相对地址 → `onClick` 和 `onAuxClick` 一律 `preventDefault`，只有普通左键（`button === 0` 且不带 Ctrl、Meta、Shift、Alt）才执行：锚点走 `scrollToFragment`，相对地址以当前文件目录为基准解析后打开预览；解析失败或目标不是 `.md`/`.markdown` 时在工具栏下方提示「只能打开目录内的 Markdown 文件」。相对链接永远不会让页面导航或开新标签页，修饰键和中键点击什么都不做。
- `img`：`data:image/...` 和 `http(s)` 直接渲染 `<img>`（远程图由浏览器加载，不走目录句柄）。相对地址交给 `assets.ts`：未近视口或读取中渲染不带 `src` 的 `<span data-asset-state="pending">`（内容是 `alt`），绝不把原始相对 `src` 写进 DOM；读好渲染 `<img src={blobUrl} data-asset-state="loaded">`；失败渲染 `<span data-asset-state="failed">{文件名} · 图片无法加载</span>`；没有 `src` 时只留 `alt` 文本。
- `code`：行内代码。
- `pre`：从子 `<code>` 的 class 读语言名，渲染语言名 + 原生 `<pre><code>`，不做高亮、行号、按钮；没有语言时标 `text`。
- `table`：`<div className="md-table-scroll"><table …/></div>`，横向滚动由自己的 CSS 管。
- `blockquote`：原生元素，属性（含 `data-alert`）透传。

其余标签用 Streamdown 默认渲染，它加的 Tailwind 类名没有样式也无副作用；所有外观由 `markdown.css` 按 `.markdown-content` 下的元素选择器决定。块与块之间用子元素外边距排版（`p`、标题、列表、引用、`pre`、表格、`details` 等设上下 margin，不用 flex/gap），这样占位盒子的外边距复刻才准确。`.markdown-content` 的行高固定 24px，与窗口化估算一致。

## 窗口化

按 [`markdownWindow.ts`](packages/ui/src/components/chat/markdown/markdownWindow.ts) 的规则自己写（可连同 MIT 声明复制），不引聊天组件。

DOM 结构：滚动容器 `.preview-scroll`（`overflow-y: auto`）包住大文件提示、错误边界和 `<div data-markdown-content>`；后者包住文首组件和 Streamdown 根节点（`data-md-streamdown`）。每个顶层块渲染成 `<div data-block-index={index} data-block-key={key}>`，占位时同一个 div 另带 `data-block-placeholder` 和 `style={{ height, marginBlockStart, marginBlockEnd }}`。`key = blockKey(index, content)`，算法照 OpenChamber：`${index}:${content.length}:${djb2}`。

`MarkdownWindow`（每个文件一个实例）：

- 未 `attach` 前只渲染前 24 块，其余是估算高度的占位盒子。`useLayoutEffect` 里 `attach(container)`：滚动容器是向上找到的最近 `overflow-y` 为 `auto`/`scroll` 的祖先，找不到就全部渲染。`update()` 用 wrapper 的 `getBoundingClientRect()` 二分出与 `[滚动视口 top − 视口高, 底部 + 视口高]` 相交的块集合 `near`。scroll（passive）、`ResizeObserver`（rAF 节流）、`selectionchange` 和 hold 变化时重算。
- `holds === 0` 时，离开 `near`、不在 `pins`、也不是保活块的已渲染 wrapper 在卸载前测量：`height` 取 wrapper 高度，`start`/`end` 取第一个/最后一个子元素的 `getComputedStyle` 的 `marginBlockStart`/`marginBlockEnd`，按 `key` 存起来；没量过的用估算：`charsPerLine = max(20, round(container.clientWidth / 7.5))`，逐行 `ceil(行长 / charsPerLine)` 求和乘 24，每行至少一行。
- `holds > 0` 时所有块挂载。`hold()` 返回释放函数，可嵌套；`hold(undefined, true)` 用 `flushSync` 同步挂载，供锚点跳转用。
- 保活块不随离开视口卸载：点击过 `summary` 的块（attach 时在 container 上监听捕获阶段 `click`，命中 `closest('summary')` 就把所在块的 key 记入 `kept`，直到换文件）；不需要处理媒体播放。
- 选区：非折叠选区跨过未挂载块时取一个全局 hold，选区消失或折叠时释放；选区存在期间 `near` 里的块保留在 `next` 里（照 OpenChamber 的 `selecting` 逻辑）。

`WindowedBlock` 用 `useSyncExternalStore` 订阅 `window.isRendered(index)`，决定渲染 `<Block {...props} />` 还是占位盒子。只按顶层块窗口化：单个超大块（长代码围栏、大表格）整体挂载，这是已知限制。Streamdown 默认 `parseMarkdownIntoBlocks` 把带脚注引用/定义或链接引用定义的文件整篇当一块，窗口化对它自动退化为全部挂载或单块。

查找栏打开、大纲打开各取一个全局 hold，关闭或换文件释放。点页内锚点：`hold(undefined, true)` 同步挂上全部块，找目标、滚动，然后在下一帧释放。大纲点条目：目标已挂载，先滚动再关闭面板释放 hold。占位盒子用测量值，所以释放 hold 后滚动位置不跳。

## 图片资源

`AssetStore` 每个文件一个，经 context 提供给 `img` 组件，持有目录句柄、当前文件路径和 `Map<归一化路径, { status, url }>`。

- `img` 挂载后把占位元素交给 store 的 `IntersectionObserver`（`root` 是滚动容器，`rootMargin: '100% 0px'`）。进入上下一个视口高度才 `store.load(rawSrc)`：`paths.ts` 归一化、按段读 `File`、`URL.createObjectURL(file)`、通知订阅者。同一路径的并发请求合并，结果复用。查找或大纲打开时全部块挂载，但远处置的图不近视口仍然不读。
- 块因滚动卸载时组件取消观察，已读出的 blob URL 留在 store 里，回来直接可用；不 revoke，避免高度抽掉和重复读取。
- 换文件或预览卸载时 `store.dispose()`：断开 observer，标记已销毁，`revokeObjectURL` 所有地址。销毁后才完成的读取直接丢弃并立即 revoke 新建的 URL。读失败记为 failed，不重试；换文件后自然重来。
- 远程 `http(s)` 图和 `data:image/...` 内联图不经 store。

## 标题、锚点、查找与大纲

`headings.ts`：

- `readHeadings(root)` 读 `[data-markdown-content]` 里的 `h1`–`h6`。文字提取在克隆节点上做：把每个 `.katex` 替换成它 `.katex-mathml annotation` 里的 TeX 原文（没有就删掉 `.katex-mathml`），再取 `textContent`，空白折叠成单个空格并 `trim`，空的跳过。返回 `{ element, level, text }`。
- `slugify(text)`：转小写，删掉不是 `\p{L}`、`\p{N}`、空白、`-`、`_` 的字符，每段空白换成一个 `-`。中文等 Unicode 字母保留。
- 有效锚点：元素自带 `id` 就用它；否则用 `slugify(text)`；重名的依次加 `-1`、`-2`（和作者 `id` 撞名也继续递增）。`scrollToFragment(fragment)` 先 `decodeURIComponent`（失败用原串），再按有效锚点匹配，匹配不到再按 `slugify(解码后的串)` 匹配标题文字；找到后把元素滚到滚动容器顶部（留 16px），找不到静默不动。

查找（`find.tsx` + `findRanges.ts`）：

- 打开时取全局 hold，面板在工具栏下方：输入框、`n / m` 计数、「上一个」「下一个」按钮。`Ctrl+F`/`Cmd+F` 打开并聚焦（输入框内不劫持），`Escape` 关闭。关闭时先清高亮和 `CSS.highlights` 再释放 hold；换文件重置查询并关闭。
- 扫描在块挂载之后进行：打开期间挂 `MutationObserver`，用 120ms 防抖重扫。根是 `[data-markdown-content]`，`TreeWalker` 只取文本节点，跳过祖先匹配 `svg, script, style, template, .katex-mathml` 的节点，以及关闭的 `<details>` 里不属于其直接 `<summary>` 的文本；丢掉 `getClientRects()` 为空的命中。大小写折叠用 OpenChamber `findMatchRanges` 的做法，折叠后长度变了也映射回原文本下标。
- 用 CSS Custom Highlight API：全部命中注册为 `md-find`，当前命中注册为 `md-find-current`，样式写在 `::highlight(...)` 里。当前项变化或换文件时重建这两个 `Highlight` 对象。一条命中不跨文本节点。
- `Enter` 下一处、`Shift+Enter` 上一处，首尾循环。滚动按命中的 `Range.getBoundingClientRect()` 相对滚动容器居中，不调用 `scrollIntoView`。

大纲（`outline.tsx`）：

- 默认关闭，不写入任何存储。打开时取全局 hold，`readHeadings` 读当前标题，再用 `MutationObserver` 在块挂上或 DOM 变化后刷新；按最浅级别缩进列出 `text`。没有标题时显示「没有标题」。
- 点条目：把目标元素滚到滚动容器顶部，在同一次事件里关闭面板释放 hold（占位高度来自测量值，位置不跳）。`Escape` 关闭；`pointerdown` 捕获阶段监听，落在面板和切换按钮之外就关闭；换文件关闭。

## 样式与主题

`markdown.css` 一套 `.markdown-content` 样式：排版、标题、列表、任务列表（`li.task-list-item` 去圆点、复选框对齐）、表格滚动容器 `.md-table-scroll { overflow-x: auto }`、引用与五种 `[data-alert]` 左边框色、行内代码、`.md-code-block`（语言名小字 + 等宽 `pre`）、`details`/`summary`、图片 `max-width: 100%`、资源占位与错误文案、`hr`、`kbd`、`mark`、`sub`/`sup`。正文行高固定 24px，块间距用子元素上下 margin，与占位测量对齐。响应式宽度上限约 800px，窄屏侧栏可收起。

一套 CSS 变量分 `:root[data-theme='light']` 和 `[data-theme='dark']` 两组：背景、前景、次要文字、边框、代码底、强调色、提示框五色、查找高亮两色。初始主题读 `prefers-color-scheme`，工具栏按钮在亮/暗之间切换，不持久化。不复制 OpenChamber 的 `design-system.css`，不引 Tailwind。

## 夹具与完成标准

`scripts/make-fixtures.mjs` 生成 `fixtures/long.md`（约 1000 个顶层块，文末放标记词和末尾标题）和 `fixtures/large.md`（超过 520000 字符）；其余手写提交：

- `fixtures/short/article.md`：标题（含中文标题 `## 中文标题` 和原始 HTML `<h3 id="custom">`）、表格、任务列表、`$$` 块级和行内公式、`[!NOTE]`、`![dot](images/dot.png)`、`[other](other.md)`、`[anchor](#中文标题)`、`[custom](#custom)`、外链和 `mailto:`。
- `fixtures/short/other.md`、`fixtures/short/images/dot.png`（几十字节的 PNG）。
- `fixtures/frontmatter.md`：YAML 映射文首。
- `fixtures/unsafe.md`：`<script>`、`<iframe>`、`onerror`、`javascript:` 链接、无 `href` 的 `<a>`、`style` 属性、`<video>`。

单测（vitest，纯函数或 unified 管线，不需要浏览器）：`frontmatter` 的映射/列表/嵌套/非法/空/`+++`；`paths` 的归一化、`..` 逃逸、百分号解码、query/hash、反斜杠、协议相对；policy + schema 管线对 `unsafe.md` 各类输入以及 `data:image/svg+xml`、非禁用 `input`、标题 `id`、标题 `data-alert`、任务列表 class 的去留；`slugify` 与重名后缀；`findRanges` 的大小写折叠和下标；`blockKey`、`estimateHeight`。

浏览器验证用 `pnpm dev` 打开 `http://localhost:5173/?fixture`，点「打开文件夹」拿到夹具句柄，然后逐条核对：

1. 打开 `short/article.md`：公式渲染出 `.katex` 且没有 `.katex-error`；提示框有 `data-alert="note"` 和左边框；任务列表复选框带 `disabled`，勾选状态与源文一致；表格在 `.md-table-scroll` 里可横向滚动。初始视口外的图片是 `data-asset-state="pending"` 且 DOM 里没有相对 `src`；滚动到附近后变成 `<img src="blob:…" data-asset-state="loaded">`。普通左键点 `other` 切到 `short/other.md`；Ctrl+点击和中键点相对链接不切文件、不开新标签页、地址栏不变。点 `#中文标题` 和 `#custom` 滚到对应标题。
2. 打开 `frontmatter.md`：`dl` 属性表在正文上方，正文和页面里不再出现那块 `---`。
3. 打开 `unsafe.md`：DOM 里没有 `script`、`iframe`、`video`、`style` 属性；`window.__x` 未定义；控制台没有报错；没有英文 `[blocked]` 字样；`javascript:` 链接和无 `href` 的 `<a>` 显示为纯文本。
4. 打开 `long.md`：wrapper 总数等于顶层块数；视口外每个块带 `data-block-placeholder` 且有内联高度，已挂载（非占位）块只占少数；滚到中部后新块挂载、远处变回占位；滚动条能一路拖到底看到末尾标记词。打开查找搜末尾标记词：全部块不再有占位，计数 ≥ 1，`Enter` 滚到命中；关闭查找后占位恢复。打开大纲：能看到末尾标题，点它滚到文末并关闭面板；再打开后点面板外关闭。切文件后查找和大纲都关闭。
5. 打开 `large.md`：顶部出现「该文件较大（N KB），预览可能受限」，正文照常渲染；其他文件不出现提示。
6. 最后用真实 `showDirectoryPicker` 人工打开一次 `fixtures/`，确认文件列表、读取和图片加载与夹具句柄下一致。
