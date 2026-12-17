---
title: Typora 同类项目与竞品矩阵
status: active
updated: 2026-12-17
canonical: this file
---

# Typora 同类项目与竞品矩阵

> 记录日期：2026-12-17。Star 数来自 GitHub 公开数据的粗略快照，只用于判断项目热度，不代表代码质量。
> 用途：了解“自己写一个 Typora 风格编辑器”这一方向上的已有实践，并为 App Typora 的后续功能规划提供参照。

## 竞品矩阵

| 项目 | 类型 | 特点 | 许可 |
| --- | --- | --- | --- |
| [marktext/marktext](https://github.com/marktext/marktext) | 完整桌面应用 | 最有名的免费 Typora 替代品之一，所见即所得，约 65k Star | MIT |
| [Vanessa219/vditor](https://github.com/Vanessa219/vditor) | 编辑器内核 | 支持类似 Typora 的即时渲染；App Typora 当前使用的编辑器内核，约 11.5k Star | MIT |
| [Milkdown/milkdown](https://github.com/Milkdown/milkdown) | 编辑器框架 | 基于 ProseMirror 的所见即所得 Markdown 编辑器框架，约 12.1k Star | MIT |
| [BND-1/horseMD](https://github.com/BND-1/horseMD) | 完整桌面应用 | 2026 年新项目，定位“免费的 Typora 平替”，带标签页和文件树，约 661 Star | MIT |
| [zuorn/Tydora](https://github.com/zuorn/Tydora) | 完整桌面应用 | 作者自述独立开发，WYSIWYG、双链、思维导图、无限画布，约 254 Star | Apache-2.0 |
| [BerryUIKI/Taleno](https://github.com/BerryUIKI/Taleno) | 小型桌面项目 | Tauri + Milkdown，本地优先、无分屏的原地所见即所得，约 7 Star | AGPL-3.0 |

## 从矩阵中得到的判断

1. **这条路线并不孤独**：GitHub 上既有 MarkText 这样的万人级社区项目，也有 Tydora、Taleno 这类个人或小团队自用后公开的项目。用 Vditor、Milkdown、ProseMirror 等内核做外壳是常见做法。
2. **个人项目仍有机会**：大项目追求全平台和完整功能，个人项目可以专注于更窄的场景，例如 Windows、中文写作、离线、轻量和更顺手的本地文件管理。
3. **不要直接拿“完整替代 Typora”做承诺**：MarkText 的功能广度远大于当前 App Typora；更准确的定位是“轻量、免费、离线的 Typora 风格编辑器”。
4. **许可要看清**：Taleno 使用 AGPL-3.0，代码不能直接并入 MIT 项目；功能形态可以参考，但复用代码前必须确认许可与署名要求。Vditor、Milkdown、MarkText、horseMD 均为 MIT，Tydora 为 Apache-2.0，引用时同样要保留相应声明。

## 功能规划参考

以下方向来自竞品和 Typora 功能研究，按 App Typora 当前阶段排序：

| 方向 | 竞品线索 | 对 App Typora 的价值 | 建议优先级 |
| --- | --- | --- | --- |
| 工作区全文搜索 | Typora、成熟编辑器普遍具备 | 长文档和文件夹变大后，只能搜当前文件会不够用 | P0 |
| 粘贴/拖拽图片 | Typora、Tydora 等 | 比工具栏按钮更符合日常截图写作习惯 | P0 |
| 导出图片（PNG） | Typora、MarkText | 分享排版结果时比 PDF 更轻便 | P0 |
| 自定义 CSS 主题 | Typora、MarkText | 让用户长期使用时更愿意留在自己的环境和字体里 | P1 |
| 外部文件修改检测 | Typora | 与 Git、其他编辑器并用时减少覆盖冲突 | P1 |
| 多标签/多窗口 | horseMD | 多篇笔记来回切换时更高效 | P1 |
| 更轻的启动与安装包 | Taleno | Electron 包体较大；可评估 Tauri 或其他方向，但不必立刻转栈 | P2 |
| WYSIWYG 富文本模式 | Vditor、Milkdown | 内核已支持，可作为额外的界面模式 | P2 |
| Pandoc 导入/导出 | Typora | 覆盖 docx、EPUB、LaTeX 等学术/出版场景 | P2 |
| 命令行导出 | Typora | 自动化和批处理场景 | P2 |
| 双向链接、思维导图、画布 | Tydora | 超出 Typora 核心范围；可作为实验性扩展，不建议先做 | P3 |

### 规划原则

- 先把日常高频路径做稳：**保存、搜索、图片、导出、打开大文件夹**。
- 不追求与 MarkText 比功能数量；优先补齐用户每天会碰到的缺口。
- 新的扩展功能默认不破坏纯 Markdown 文件的可移植性。
- 保持“无需账号、无需联网、直接操作本地文件”的产品边界。

## 参考来源

- [marktext/marktext](https://github.com/marktext/marktext)
- [Vanessa219/vditor](https://github.com/Vanessa219/vditor)
- [Milkdown/milkdown](https://github.com/Milkdown/milkdown)
- [BND-1/horseMD](https://github.com/BND-1/horseMD)
- [zuorn/Tydora](https://github.com/zuorn/Tydora)
- [BerryUIKI/Taleno](https://github.com/BerryUIKI/Taleno)
- [Typora 官方功能文档](https://support.typora.io/Quick-Start/)
