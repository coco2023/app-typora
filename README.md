# App Typora · v0.4.1

一个免费、离线的 Windows 桌面 Markdown 编辑器，核心写作体验参考 Typora：**即时渲染、专注写作、文件树、大纲、主题和导出**。

> 本项目是独立实现，不是 Typora 官方的替代品或源码移植。Typora 是 Typora 官方团队的商业产品；本项目与官方无关。

GitHub：[coco2023/app-typora](https://github.com/coco2023/app-typora)

![App Typora 主界面](docs/mockups/screenshot.png)

## 能做什么

- **即时渲染**：类似 Typora 的 Live Preview，在当前光标处直接看到排版结果。
- **三种工作视图**：即时渲染、源代码模式、分屏预览，随时切换。
- **文件与文件夹**：打开多种文档、打开文件夹、新建文件/文件夹、重命名、移到回收站、在资源管理器中显示。
- **大纲**：侧栏列出标题层级，点击跳转。
- **Markdown**：GFM、表格、任务列表、代码高亮、脚注、Front Matter、行内与块级公式、Mermaid 流程图。
- **公式与图表**：本地 KaTeX 与 Mermaid，无需联网。
- **图片**：工具栏插入图片并复制到文档旁的 `assets/` 目录，以相对路径写入。
- **查找与替换**：区分大小写、正则、替换当前匹配、全部替换。
- **主题**：浅色、深色、护眼；可调字号和正文宽度。
- **专注工具**：打字机模式（当前行居中）与聚焦模式（淡化其他段落）。
- **导出**：单文件 HTML 与 A4 PDF，保留公式、图表和本地图片。
- **本地保存**：直接读写磁盘上的 Markdown 文件，保留 LF/CRLF 与 UTF-8 BOM；支持最近文件和可选的自动保存。

更完整的 Typora 能力拆解、逐项对照和已知差异见 [Typora 功能研究与实现对照](docs/typora-feature-study.md)；同类项目和后续功能规划见 [竞品矩阵](docs/competitor-matrix.md) 与 [文档索引](docs/README.md)。

## 文件支持范围

在文件树中单击文件，或用 `Ctrl+O` 打开。最近文件可直接重新打开。需要原生排版或复杂编辑时，右键文件树中的文件，选择「使用系统默认程序打开」。每个文件最大 64 MiB。

| 类型 | 扩展名 | 操作 |
| --- | --- | --- |
| Markdown | md、markdown、mdown、mkd、mdwn | 即时渲染、源码、分屏、编辑和导出 |
| TXT | txt | 默认即时渲染，可切换源码和分屏，按文件记忆模式 |
| 纯文本 | log、json、xml、sql、yaml、yml、properties | 按原文编辑，支持查找替换、保存、另存为、自动保存 |
| Word | docx | 只读预览正文、基础样式、表格和常用内嵌位图 |
| PDF | pdf | 只读，翻页、跳页、缩放、适应宽度和选择文字 |
| 表格 | xlsx、xls、csv | 只读，切换工作表，查看合并单元格和缓存值 |
| 旧版 Word | doc | 交给已关联的系统程序打开 |

在工作区新建文件时，输入带扩展名的文件名（例如 `request.json`）即可创建空白纯文本。省略扩展名默认新建 Markdown。可编辑文件使用 UTF-8，保存时保留 BOM 状态及 LF 或 CRLF 风格。非 UTF-8 文件请先在其他工具中转码。

只读预览不提供保存、自动保存、替换和 Markdown 导出。文件树里的重命名和移到回收站仍属于磁盘操作。按 `Ctrl+F` 查找当前预览内容，PDF 限当前页，表格限当前分块（200 行 × 50 列），扫描件无 OCR。表格按原数据展示，不执行宏、不重算公式。CSV 推荐使用 UTF-8。Word 不保证还原分页、页眉页脚或复杂排版，表格不还原图表或透视表交互。加密文件请使用系统程序。

版本变化见 [更新记录](CHANGELOG.md)。

## TXT 编辑模式

TXT 与 Markdown 共用 Vditor 的「即时」「源码」「分屏」三个按钮，快捷键分别为 `Ctrl+Alt+1`、`Ctrl+Alt+2`、`Ctrl+Alt+3`。首次打开 TXT 默认即时渲染。此前选择过「纯文本」的 TXT 会在下次打开时自动转为「源码」。原来的第四个模式快捷键已移除，Vditor 在即时模式下可能将 Ctrl+Alt+4 识别为四级标题。

- 模式按完整路径保存在本机，重启后生效。移动文件或换电脑后可能需要重新选择。
- 切换时保留未保存的编辑。单纯打开或切换不会写入磁盘。保存沿用 TXT 扩展名、UTF-8 BOM 状态和换行风格。
- Vditor 编辑后可能规范化列表、空行和表格。对空格或固定列宽有严格要求的 TXT，建议使用外部纯文本编辑器。LOG、JSON 等仍使用内置纯文本编辑器。

## 多工作区

1. 点击「添加工作区」或左上角的加号，也可以按 `Ctrl+Shift+O`。每次选择一个根目录，已有工作区会保留。重复添加同一路径会定位到已有根节点。
2. 点击根节点或子文件夹展开。每一级完整列出直接子文件夹和支持的文件，文件夹排在前面。所有工作区共用滚动条，下方最近文件独立滚动。
3. 拖动根节点到另一根节点的上沿或下沿调整顺序。右键根节点可设置别名，清空别名恢复原名。悬停查看完整路径。
4. 点击「定位当前文件」展开父目录、滚动到目标并高亮。打开文件本身不会自动展开文件树。未保存或不在工作区内的文件不能定位。
5. 手动折叠再展开会恢复本次运行中展开过的子目录。右键根节点可单独刷新或折叠子目录。顶部刷新和全部折叠作用于整棵树，全部折叠会清除展开记录。
6. 右键根节点选择「从工作区移除」只解除关联，保留当前文档、最近文件和磁盘内容。子目录和文件没有此选项。对子项执行「重命名」「移到回收站」会影响磁盘内容。

首次升级会读取旧版最后打开的文件夹。工作区列表、别名、顺序保存在本机，每次启动所有根目录默认折叠。新建未命名文档默认使用列表首个目录作为保存位置，也可以在保存对话框另选位置。

## 调整侧栏布局

- 拖动侧栏右边缘调整宽度，默认 260px，最小 180px，最大为窗口宽度的 45%。窗口变窄或整体放大时优先遵守上限。
- 拖动工作区与最近文件之间的分隔线调整高度，默认工作区占文件面板的 64%。两项设置自动保存在本机，双击对应分隔线可单独恢复默认值。
- 文件树和最近文件各自上下滚动，标题与按钮保持固定。长文件名可在文件树底部横向滚动查看。最近文件仍按侧栏宽度截断并显示省略号。

## 自动更新

启动时在后台检查 GitHub 正式 Release，默认六小时内最多一次。「设置 → 关于与更新」可关闭自动检查，也可从帮助菜单手动检查。用户确认后下载，签名校验通过后可选择立即重启或稍后安装。保留整个便携包目录，个人文档放在 current 之外。升级不需要源码或 Git。

详见[更新流程、回滚及 GitHub Actions 发布配置](docs/updates.md)。

## 获取与运行

### 直接使用打包版

从 [GitHub Releases](https://github.com/coco2023/app-typora/releases) 下载最新 Windows x64 便携包，完整解压后运行 `AppTypora-win32-x64/current/AppTypora.exe` 即可。源码工作区的打包产物位于 `data/app-typora/release/v0.4.1/`；无需安装，也无需额外的 Node.js 环境。

- 系统：Windows 10/11 x64
- 首次启动会显示一篇欢迎示例；保存后即可正常编辑磁盘上的 Markdown。
- 这是一个免安装的便携版；如系统提示未知发布者，这是未签名的本地构建，不是应用内购买或联网验证。

### 从源码运行

推荐 Node.js 24 和 pnpm 11，打包和更新测试还使用 Windows 自带的 .NET Framework 编译器及 tar.exe。

```powershell
pnpm install
pnpm vendor
pnpm start
```

如果安装阶段 Electron 二进制没有自动下载，可以显式执行：

```powershell
node node_modules/electron/install.js
```

构建 Windows 便携包：

```powershell
pnpm package
```

从项目目录向上两级，在该目录下生成 `data/app-typora/release/v0.4.1/`：

- `AppTypora-win32-x64/current/AppTypora.exe`
- `App-Typora-<版本>-win-x64.zip`

运行自动化测试：

```powershell
pnpm test
```

测试使用 Playwright 驱动真实 Electron 进程；当前覆盖即时渲染、源码/分屏切换、文件树、查找替换、编辑保存、图片/公式插入、主题、聚焦/打字机、宽度设置、HTML/PDF 导出等路径，并且可以用环境变量 `APPTYPORA_TEST_EXE` 指向打包后的可执行文件再跑一遍。

## 常用快捷键

| 操作 | 快捷键 |
| --- | --- |
| 新建 / 打开文件 / 保存 | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` |
| 另存为 | `Ctrl+Shift+S` |
| 添加工作区 | `Ctrl+Shift+O` |
| 导出 HTML / PDF | `Ctrl+Shift+E` / `Ctrl+Alt+P` |
| 查找 / 替换 | `Ctrl+F` / `Ctrl+H` |
| 查找下一个 / 上一个 | `F3` / `Shift+F3` |
| 即时渲染 / 源代码 / 分屏 | `Ctrl+Alt+1` / `Ctrl+Alt+2` / `Ctrl+Alt+3` |
| 整体放大 / 缩小 | `Ctrl++` 或 `Ctrl+=` / `Ctrl+-` |
| 切换侧栏 | `Ctrl+Shift+L` |
| 聚焦模式 / 打字机模式 | `F8` / `F9` |
| 设置 | `Ctrl+,` |

在即时渲染模式下，按住 `Ctrl` 再单击链接会打开本地 Markdown 文件或外部网页；切换到分屏预览后，左侧的预览区域也可以直接点击链接。图片可以通过编辑器工具栏的图片按钮插入。

## 已知差异与限制

这是一款聚焦核心写作体验的免费编辑器，不是 Typora 的全功能复刻。当前最值得注意的边界是：

- 没有工作区全文搜索（只搜索当前文件）。
- 没有自定义 CSS 主题导入；内置三套主题。
- 不支持粘贴或拖拽图片；图片通过工具栏按钮插入。
- 不导出图片，不提供 Pandoc 的 docx/EPUB/LaTeX 导出或导入。
- 不监听外部文件修改；文件在应用外被改动后需要重新打开。
- Vditor/Lute 会在编辑后规范化 Markdown（例如表格对齐、列表空行、任务列表大小写）。打开文档时会用规范化结果作为“未修改”基线，避免误报未保存；但真正编辑并保存后，文件可能出现格式重排。
- 聚焦模式是“淡化当前段落以外的块”的近似实现，不是逐行精确复刻 Typora。
- 只打包了 Windows x64 便携版，支持签名更新包，没有安装器或 Windows Authenticode 代码签名。

完整列表和后续优先级见 [功能对照表](docs/typora-feature-study.md#4-功能对照表) 与 [竞品矩阵中的规划参考](docs/competitor-matrix.md#功能规划参考)。

## 技术结构

| 路径 | 说明 |
| --- | --- |
| `src/main/main.js` | Electron 主进程：窗口、菜单、本地协议、IPC、文件与文件夹操作、导出 |
| `src/main/export.js` | HTML 导出文档生成、KaTeX 字体与本地图片内嵌、PDF 渲染 |
| `src/preload/preload.js` | `contextBridge` 白名单 API |
| `src/renderer/` | 应用界面：顶栏、侧栏文件树、大纲、查找替换、设置、Vditor 集成 |
| `src/formats.js` | 扩展名、打开方式和写入权限 |
| `vendor/readers/` | 随包携带 PDF.js、JSZip、SheetJS 及其许可证 |
| `tests/workspaces.mjs` | 多根目录、旧配置迁移、排序、定位、折叠和移除权限 |
| `tests/txt-modes.mjs` | TXT 三种模式及旧偏好迁移、原文保护、未保存编辑与跨重启记忆 |
| `tests/formats.mjs` | 纯文本、只读预览、跨格式切换与文件写入保护 |
| `vendor/vditor/` | 随应用打包的 Vditor 4.0.1 资源（MIT） |
| `scripts/` | Vditor 资源复制、图标生成、Windows 打包 |
| `tests/smoke.mjs` | Playwright 端到端冒烟测试 |
| `docs/` | Typora 功能研究、竞品矩阵、功能规划、截图 |

渲染内核使用 [Vditor](https://github.com/Vanessa219/vditor)（MIT）；桌面壳使用 [Electron](https://www.electronjs.org/)（MIT）。项目自身以 MIT 许可发布，详见 [LICENSE](LICENSE)。

## 数据与隐私

- 应用不包含遥测、登录、云同步或付费验证。
- 侧栏布局由本机 localStorage 记忆。工作区列表、设置和最近文件保存在 Electron 的 userData 目录（通常位于 `%APPDATA%` 下的应用目录）中的 `state.json`。
- 文档保留在原本地路径；`assets/` 中保存通过工具栏插入的图片副本。
- 页面资源全部来自本地打包文件；更新检查与下载、打开外部链接或加载远程图片时需要联网，离线编辑不受影响。

## 许可与声明

MIT License。Vditor 与 Electron 的许可文件保留在各自目录中。Typora 是其权利人的商标；本项目与 Typora 官方没有关联、赞助或背书关系，也未使用 Typora 的源代码。
