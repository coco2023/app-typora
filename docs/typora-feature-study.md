---
title: Typora 功能研究与 App Typora 实现对照
status: active
updated: 2026-12-18
canonical: this file
---

# Typora 功能研究与 App Typora 实现对照

> 调研日期：2026-12-16  
> 目的：在动手实现免费编辑器之前，先把 Typora 的产品能力拆清楚，再决定哪些可以完整实现、哪些只能部分实现、哪些应当明确留给后续版本。  
> 说明：本文是独立的产品与功能研究，不包含 Typora 的代码，也不代表 Typora 官方。文末列出了调研时参考的官方页面。

## 1. 一句话结论

Typora 的核心不是“Markdown 预览器”，而是把**文件管理、实时排版、写作专注、主题和导出**合成了一个纯文本编辑器：

- 所见即所得式的 **Live Preview / 即时渲染**，不需要切换编辑与预览窗口；
- 文件直接以 Markdown 保存在磁盘上，应用负责文件树、最近文件、保存与编码；
- 通过大纲、聚焦模式、打字机模式和主题让写作保持专注；
- 覆盖常用 Markdown、表格、代码、公式和图表，并支持 PDF、HTML、图片等导出；
- 通过 Pandoc 和命令行把能力扩展到 docx、EPUB、LaTeX 等格式。

## 2. Typora 功能拆解

### 2.1 写作体验

| 能力 | Typora 的做法 |
| --- | --- |
| 即时渲染 / Live Preview | 输入 Markdown 后立即呈现排版，语法符号随编辑状态隐去，不需要单独的预览面板。 |
| 源代码模式 | 可以切换到源码视图直接编辑 Markdown。 |
| 聚焦模式（Focus Mode） | 通过淡化当前行/段落以外的内容，把注意力收拢到正在写的部分。 |
| 打字机模式（Typewriter Mode） | 让当前编辑行始终保持在窗口中间。 |
| 大纲 | 侧栏显示文档标题层级，点击跳转。 |
| 查找与替换 | 在当前文档内搜索；工作区搜索支持区分大小写、全词和正则。 |
| 主题 | 内置主题，并允许用 CSS 自定义主题。 |
| 字数统计 | 状态栏提供字数、字符统计。 |
| 格式快捷方式 | 标题、强调、引用、列表、代码、表格、链接等都有快捷键或菜单项。 |

Typora 2.0 进一步强调“重新构建的写作体验”，公开页面提到浮动编辑工具栏等改进；这类较新的 UI 形态和经典 Typora 的固定工具栏并不完全相同。

### 2.2 文件与文件夹

- 直接编辑磁盘上的普通 Markdown 文件，不需要专有数据库。
- 打开文件、打开文件夹，侧栏以树形结构浏览文件。
- 文件树中新建、重命名、删除、移动文件（具体操作由桌面系统或应用菜单提供）。
- 最近文件、会话恢复。
- 支持多种字符编码的读取；未保存更改在关闭或切换前询问。
- 工作区搜索，支持区分大小写、全词、正则。
- 自动保存选项。
- 侧栏大纲、文件树和搜索结果切换。

### 2.3 Markdown 语法与扩展

根据官方 Writing Markdown 文档，Typora 读写 CommonMark 和 GitHub Flavored Markdown，并附带常用扩展：

- 标题、段落、强调、删除线、引用、分割线；
- 有序/无序列表、任务列表、嵌套列表；
- 代码块、行内代码、语法高亮、行号；
- 表格（GitHub 管道表格）；
- 链接、图片、脚注；
- YAML / TOML Front Matter；
- 数学公式（LaTeX，行内与块级）；
- 目录（TOC）；
- 图表（Mermaid、sequence、flowchart 等）；
- Callout、自定义容器、上下标、标记、Emoji 等扩展；
- 原始 HTML 块；
- 导入/导出时的附加语法（取决于配置和导出的目标格式）。

### 2.4 图片

- 图片以 Markdown 路径保存，可相对于文档、根目录或绝对路径引用。
- 从剪贴板粘贴图片、拖拽图片、从文件选择图片。
- 可配置复制图片到指定资源目录。
- 可设置导出时是否嵌入图片、是否带图注、根路径等。
- 图片预览和缩放。

### 2.5 数学与图表

- 行内和块级 LaTeX 数学，使用 MathJax（也可按平台/版本配置）。
- 图表以代码块形式保存在 Markdown 中，渲染为图形。
- 支持 Mermaid、sequence、flowchart、PlantUML 等（部分能力需要额外配置或网络资源）。
- 导出时保留公式和图表。

### 2.6 主题与外观

- 内置多套主题。
- 通过 CSS 自定义主题、字体、行距、代码风格和内容宽度。
- 导出可以单独指定主题，不必等于编辑时主题。
- 深色、浅色、护眼等视觉模式。

### 2.7 导出、导入与命令行

Typora 的 Export 页面列出的原生导出格式包括：

- PDF（支持页面设置、书签等）；
- HTML（带样式）；
- HTML（无样式）；
- 图片。

通过 Pandoc 集成，还可以把导入/导出扩展到 docx、LaTeX、EPUB、OpenOffice、MediaWiki 等格式。命令行支持打开文件、在源码模式打开、按导出配置导出，并可把结果输出到标准输出。

### 2.8 专注与效率

- 文件树、大纲和搜索都放在侧栏，减少窗口切换。
- 编辑器内格式化、插入表格、插入公式、插入图表等操作尽量不离开键盘。
- 对长文档的导航以标题层级为主。
- 自动保存与最近文件降低“忘记保存”的成本。

## 3. App Typora 的实现选择

### 3.1 技术路线

| 层 | 选型 | 作用 |
| --- | --- | --- |
| 桌面壳 | Electron 45 | Windows 窗口、原生菜单、文件对话框、系统回收站、PDF 打印、本地协议 |
| 编辑器内核 | Vditor 4.0.1（MIT） | 即时渲染（IR）、源码/分屏（SV）、GFM 解析、代码高亮、KaTeX、Mermaid |
| 主进程 | Node.js + Electron API | 文件读写、文件夹操作、最近文件、设置持久化、导出 |
| 渲染进程 | 原生 JavaScript + CSS | 文件树、大纲、查找替换、设置面板、主题、状态栏 |
| 本地资源 | 随应用打包的 Vditor 资产 | 完全离线使用，不依赖 CDN |
| 打包 | @electron/packager | 免安装的 Windows x64 目录和 ZIP |

### 3.2 为什么不是直接套一个 Markdown 预览器

普通的“编辑框 + 预览框”只能实现 Typora 的形，而即时渲染才是其核心。Vditor 的 IR 模式在正文中直接呈现排版后的块和内联内容，与 Typora 的 Live Preview 接近；它也可以切成源码模式和分屏模式，因此用一个编辑器内核就能覆盖三种工作方式。

### 3.3 本地文件与安全边界

- 应用页面通过 `app://` 本地协议加载，不依赖外部服务器。
- 文档中的相对图片通过 `doc://` 本地协议读取，既支持真实 Markdown 相对路径，也避免直接把 `file://` 暴露给页面。
- 渲染进程开启了 `contextIsolation`，没有 Node.js 直接访问能力；文件操作全部通过 preload 中白名单式的 IPC 完成。
- 远程图片允许显示，但正文里的原始 HTML 仍由 Vditor/Lute 进行净化处理；`iframe` 等媒体嵌入被关闭。
- 应用不包含遥测或账号系统；只有用户点击外部链接、打开远程图片或使用外部网页时才会产生网络访问。

## 4. 功能对照表

状态说明：✅ 已实现并测试；🟡 部分实现或近似实现；❌ 未实现。

### 4.1 写作与界面

| Typora 能力 | 本应用 | 说明 |
| --- | --- | --- |
| 即时渲染 Live Preview | ✅ | Vditor IR 模式；隐藏了标题语法标记以接近 Typora 的“干净画布” |
| 源代码模式 | ✅ | Vditor SV 编辑器 + 隐藏预览，等同于纯源码视图 |
| 分屏预览 | ✅ | 额外提供，方便核对渲染结果 |
| 富文本 WYSIWYG | 🟡 | Vditor 内核支持，但 UI 只暴露即时/源码/分屏 |
| 应用更新 | ✅ | Windows 便携版支持手动和启动检查，确认后下载签名包，重启安装及失败回滚 |
| TXT 编辑模式 | ✅ | 默认即时渲染，可切换源码与分屏，按文件记忆 |
| 纯文本 | ✅ | LOG、JSON、XML、SQL、YAML、YML、Properties 独立编辑与查找替换 |
| 多格式只读预览 | 部分支持 | PDF 支持全文连续滚动、页码跳转、缩放与文字选择；DOCX、XLSX、XLS、CSV 只读，详见[格式限制](../README.md#文件支持范围)。DOC 使用外部程序 |
| 多工作区 | ✅ | 多根目录、别名、拖拽排序、按需展开、主动定位和单独刷新。仅允许移除根节点关联，详见[操作说明](../README.md#多工作区) |
| 多窗口 | ✅ | 独立窗口、同文件只读保护、右键在新窗口打开，退出与更新前统一检查未保存内容，详见[操作说明](../README.md#多窗口与只读保护) |
| 侧栏布局 | ✅ | 左右拖动调整宽度（上限 45%），上下拖动分配区域高度，记忆布局，双击分隔线复位 |
| 文件树 | ✅ | 独立横向与纵向滚动，添加工作区、展开/折叠、新建文件/文件夹、重命名、移到回收站、在资源管理器中显示 |
| 大纲 | ✅ | 侧栏大纲，基于 Markdown 标题，点击跳转 |
| 查找/替换（当前文件） | ✅ | 支持区分大小写、正则、单个替换、全部替换 |
| 工作区搜索 | ❌ | 只搜索当前文件 |
| 全词匹配 | ❌ | 有大小写与正则选项，没有单独的“全词”开关 |
| 聚焦模式 | 🟡 | 即时渲染模式下淡化当前段落以外的块；不是 Typora 的逐行精确行为 |
| 打字机模式 | ✅ | Vditor 原生能力，可实时开关并持久化 |
| 主题 | 🟡 | 浅色/深色/护眼三套内置主题；不支持导入自定义 CSS 主题 |
| 字号/正文宽度 | ✅ | 设置面板可调；正文宽度还可在阅读区拖拽边界调整，按窗口独立，支持 Markdown、TXT 与 Word |
| 字数/字符统计 | ✅ | 状态栏实时更新 |
| 撤销/重做 | ✅ | Vditor 撤销栈，菜单快捷键可用 |
| 自动配对/自动缩进 | 🟡 | 继承 Vditor 的编辑行为，非独立实现 |
| 拼写检查 | ❌ | 未专门实现与验证 |

### 4.2 文件与持久化

| Typora 能力 | 本应用 | 说明 |
| --- | --- | --- |
| 新建/打开/保存/另存为 | ✅ | 支持 Markdown 与文本文件 |
| 最近文件 | ✅ | 侧栏列表独立纵向滚动，超宽省略；也可通过“文件 → 最近文件”菜单打开 |
| 未保存提示 | ✅ | 切换文档、新建、关闭窗口时会提示；退出应用或安装更新前检查全部窗口 |
| 恢复上次文件夹 | ✅ | 保存在本地状态文件中 |
| 自动保存 | ✅ | 可选的 20 秒间隔，仅对已命名文档生效 |
| 外部修改自动重载 | ❌ | 没有文件监视器 |
| 多种字符编码 | 🟡 | 以 UTF-8 为主，支持 UTF-8 BOM；读写时保留 LF/CRLF |
| 路径/拖拽导入 | ❌ | 仅支持对话框打开文件 |
| 图片复制到 assets、相对路径插入 | ✅ | 工具栏图片按钮；文件名会做安全清理并避免重名 |
| 粘贴/拖拽图片 | ❌ | 仍可通过工具栏插入 |
| 工作区文件重命名后的引用更新 | ❌ | 重命名文件/文件夹不会自动改写其他 Markdown 中的引用 |

### 4.3 Markdown 能力

| Typora 能力 | 本应用 | 说明 |
| --- | --- | --- |
| CommonMark / GFM | ✅ | 由 Vditor/Lute 提供 |
| 标题、强调、删除线、引用、列表 | ✅ | 即时渲染，工具栏可插入 |
| 任务列表 | ✅ | 渲染复选框并可点击 |
| 表格（GFM） | ✅ | Vditor 表格编辑器；即时渲染支持工具栏/右键菜单插入或删除整行、整列及删除整个表格；长内容自动换行、短列保留最小宽度，可拖动列边界调整相邻列宽，详见[表格操作](table-editing.md) |
| 代码块与高亮 | ✅ | highlight.js，内置本地主题 |
| 脚注 | ✅ | Vditor 脚注支持 |
| 数学公式（行内/块级） | ✅ | KaTeX，本地字体与脚本 |
| Mermaid 图 | ✅ | 本地 Mermaid 渲染，导出时内嵌 SVG |
| 其他图表（flowchart、graphviz 等） | 🟡 | 继承 Vditor 对代码块的支持，未逐项测试 |
| YAML Front Matter | 🟡 | 作为代码块显示；没有属性表编辑器 |
| TOC | ❌ | 未启用 `[TOC]` 生成界面 |
| Callout、上下标、标记、Emoji | 🟡 | Vditor 内核选项已打开或可用，未逐项测试 |
| Wiki 链接、嵌入、自定义容器 | ❌ | 未启用对应扩展 |
| 原始 HTML | 🟡 | 允许但会净化，复杂 HTML 不保证保留 |
| Markdown 原样保留 | ❌ | Vditor/Lute 会在编辑后规范化 Markdown（表格对齐、列表空行、任务列表大小写等）；打开时会以规范化结果作为“未修改”基线，避免误报脏状态 |

### 4.4 导出与导入

| Typora 能力 | 本应用 | 说明 |
| --- | --- | --- |
| 导出 HTML（带样式） | ✅ | 单文件 HTML；内嵌 KaTeX 字体、代码主题和本地图片；Mermaid 输出内嵌 SVG |
| 导出 PDF | ✅ | 使用 Chromium 打印引擎生成 A4 PDF，保留背景、公式和图表 |
| HTML（无样式） | ❌ | 只导出带样式的独立文档 |
| 导出图片（PNG 等） | ❌ | 未实现 |
| Pandoc 导出（docx/epub/latex 等） | ❌ | 未集成 |
| 从 docx 等格式导入 | ❌ | 仅打开 Markdown/文本 |
| 命令行导出 | ❌ | 仅支持启动时打开文件/文件夹 |
| 导出前独立选择主题 | ❌ | 使用当前编辑主题 |
| 导出页码范围、页眉页脚 | ❌ | 固定 A4 页面与 CSS 打印样式 |

### 4.5 Typora 2.0 相关

| Typora 2.0 的能力 | 本应用 |
| --- | --- |
| 浮动编辑工具栏 | ❌ 固定工具栏 |
| 重建后的写作体验 | 🟡 以 Vditor IR 模式近似 |
| 图表与数学 | ✅ 核心能力覆盖 |
| 新工具/新工作流 | 以本表已列能力为准，不把未公开或未实现部分算作支持 |

## 5. 明确不做或不冒充的部分

App Typora 是独立实现，不是 Typora 的源代码移植，也不宣称“完全兼容 Typora 的所有功能”。以下事项尤其需要说明：

1. **商业功能不对标**：本应用免费、MIT 许可，没有账号、订阅或云同步。
2. **导出不是 Pandoc**：HTML/PDF 走的是本地渲染和 Chromium 打印，不依赖外部工具。
3. **不是所有 Markdown 扩展都打开**：Wiki 链接、嵌入、自定义容器、TOC 等没有启用。
4. **文件选择与工作区搜索**：当前只支持单文件搜索，不扫描整个文件夹。
5. **Markdown 规范化**：Vditor 编辑后可能重排表格和列表，这是与 Typora 差异最明显的一处。

## 6. 验证方式

自动化测试位于 `tests/smoke.mjs`，用 Playwright 驱动真实 Electron 进程，覆盖：

- 文件夹与文件启动加载、文件树、标题和大纲；
- 即时渲染、源码模式、分屏预览之间的切换；
- KaTeX、Mermaid、任务列表、表格、本地相对路径图片；
- 查找、全部替换、单个替换；
- 源码编辑、保存、另存为对话框之外的保存路径；
- 文件树打开嵌套文件、在应用内新建 Markdown 文件；
- 工具栏插入图片（复制到 `assets/`）和插入公式；
- 主题切换、聚焦模式、打字机模式；
- 正文宽度设置引起的重排；
- 通过真实导出链路生成 HTML 与 PDF，并检查关键内容；
- 同一个测试可直接对开发版 Electron 和打包后的 `AppTypora.exe` 运行。

当前结果：开发版与打包版均通过。主界面和导出效果见 [mockups/screenshot.png](mockups/screenshot.png) 与 [mockups/export-preview.png](mockups/export-preview.png)。

## 7. 后续可以优先补的功能

1. 工作区全文搜索（区分大小写、全词、正则）。
2. 粘贴/拖拽图片并自动复制到 `assets/`。
3. 外部文件变更检测和重载提示。
4. 导出图片（PNG）和 HTML（无样式）。
5. 自定义 CSS 主题文件夹。
6. 更精确的聚焦模式（按块/按行）。
7. 通过可选 Pandoc 集成导出 docx/EPUB/LaTeX。
8. 命令行导出、可选的单实例快速切换。

## 8. 参考来源

以下页面在调研时用于确认 Typora 的官方功能说明：

- [Quick Start — Typora Support](https://support.typora.io/Quick-Start/)
- [Files and Folders — Typora Documentation](https://docs.typora.io/guide/files-and-folders)
- [Writing Markdown — Typora Documentation](https://docs.typora.io/guide/writing-markdown)
- [Export — Typora Support](https://support.typora.io/Export/)
- [Images in Typora — Typora Support](https://support.typora.io/Images/)
- [Math and Academic Functions — Typora Support](https://support.typora.io/Math/)
- [Draw Diagrams With Markdown — Typora Support](https://support.typora.io/Draw-Diagrams-With-Markdown/)
- [Focus Mode and Typewriter Mode — Typora Support](https://support.typora.io/Focus-Mode-and-Typewriter-Mode/)
- [About Themes — Typora Support](https://support.typora.io/Theme/)
- [Command Line — Typora Documentation](https://docs.typora.io/guide/command-line)
- [Changelog — Typora Documentation](https://docs.typora.io/changelogs)
- [Typora 2.0](https://v2.typora.io/)
- [Vditor（开源 Markdown 编辑器内核）](https://github.com/Vanessa219/vditor)
