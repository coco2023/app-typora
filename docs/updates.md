# Windows 自动更新与发布

## 使用便携版

解压整个 ZIP 到当前账户可写的专用目录，运行 `AppTypora-win32-x64/current/AppTypora.exe`。快捷方式指向这个 EXE，起始目录设为它所在的 current。保留整个目录结构，不要将自己的文档、源码、配置或其他程序放进 current。早期版本需要先手动换用带更新器的版本。

打开「设置 → 关于与更新」控制自动检查，或从「帮助 → 检查更新」手动查询。启动后异步访问 [GitHub 最新正式版](https://github.com/coco2023/app-typora/releases/latest)，默认六小时内最多自动查询一次。仅接受高于当前版本的 v主.次.修订 正式标签。跳过仅对该版本的自动提醒有效，稍后提醒会等下一次符合条件的启动。网络失败不会阻止使用，手动检查可重试。源码运行支持查询，安装仅用于指定目录结构的便携版。

选择「立即更新」后才下载。可中途取消。下载完成后可稍后重启，从设置继续安装。立即重启前若有未保存文档，可以保存或取消。自动更新仅获取版本信息、清单和安装包，不同步 Git，不发送文档内容、文件路径、工作区、最近记录或应用配置。GitHub 会像普通网络服务一样收到请求的 IP 和客户端标识。应用设置和工作区仍保存在用户数据目录，更新设置单独保存在 updates.json。

## 更新步骤及恢复

- 客户端按固定仓库、标签和文件名下载 update.json 及 ZIP。用内置 RSA 公钥验证签名，再校验 ZIP 大小和 SHA-256。签名绑定平台、版本、大小和散列，不对发布说明签名。Windows Authenticode 代码签名是另一项机制，本发行包未使用它。
- 独立程序 AppUpdater.exe 在 current 同级的随机 update-* 目录中运行，等待原应用退出，重新校验并解压签名包。旧 current 改名为 backup-update-*，新版目录接替原路径。新版编辑器就绪后才显示窗口。进程提前退出或 45 秒未就绪会尝试恢复旧目录并重新启动。
- 保留备份及诊断目录，确保磁盘空间足够容纳 ZIP、解压目录和旧版。确认新版本正常且没有个人文件后可自行清理旧备份。若断电、权限或占用导致无法自动恢复，关闭所有进程，保留故障现场，将最近可用的备份目录还原为 current，或在另一空目录解压已知可用版本。可查看 update-* 下的 failure.log 和 recovery.log。回退应用不回退用户配置。
- 避免在多个目录同时运行不同版本。请从可信来源取得首个完整安装包。若需更换签名密钥，先用旧密钥签发包含新公钥的过渡版本，并规划未升级用户的手动迁移。

### v0.6.6 起如何排查目录占用

- 更新由当前安装的 AppUpdater.exe 执行。升级到 v0.6.6 后，下次更新才会使用这套逻辑。
- 更新器最多等待主进程 90 秒。解压完成后，按可执行文件路径检查同一套 AppTypora 的其他进程。每次目录移动共用约 30 秒的等待和重试时间，每 500 毫秒检查一次。不会强制关闭占用文件的其他程序。
- 在弹窗所示目录查看 `update.log`。先看 source 和 target 确认移动方向，再看 Waiting for 和 File owner 后面的进程名称与 PID。Windows Restart Manager 只能识别部分文件占用，目录句柄、权限限制或短暂占用可能没有 PID。请核对进程后正常退出相关程序，避免按旧日志中的 PID 直接结束进程。
- `failure.log` 记录安装异常，`recovery.log` 记录恢复失败。若提示无法自动恢复，请保留备份和日志目录，按上方恢复步骤操作。日志可能包含本机目录和文件名，分享前请脱敏。

## 发布者首次配置

本仓库的公钥是 `src/main/update-key.json`。私钥仅保存在生成密钥的 Windows 账户下，路径为 `%LOCALAPPDATA%\AppTyporaSigning\release.dpapi`。DPAPI 文件依赖本机账户，无法作为跨机器的独立备份。请通过受控的密钥管理方式保管恢复副本。切勿提交密钥、复制到聊天或写入日志。已有密钥时不要再执行 init。

在原 Windows 账户中安装并登录 GitHub CLI，确认有维护本仓库 Actions Secrets 的权限。以下命令会把签名私钥配置到指定仓库的 Actions Secret，需由发布者执行一次。

```powershell
gh auth status
.\scripts\signing.ps1 github
```

Secret 名为 `APP_TYPORA_SIGNING_KEY`，值为 Base64 编码的 PKCS#8 DER 私钥。仅允许可信维护者发布 v* 标签和修改工作流，建议在 GitHub 设置标签保护。请确认仓库已启用 Actions 并允许工作流发布 Release。构建阶段不会打包本机密钥。不要给不受信任的分支或工作流开放签名权限。

## 每次发布

1. 修改 package.json 版本号和 CHANGELOG.md，新增形如 `## 0.5.0 · 2026-12-19` 的章节。提交并推送已审核的源码、工作流、脚本以及公钥。
2. 可先从 Actions 页面手动运行 Windows release。手动运行只测试和构建，不使用签名私钥，也不会发布。
3. 为该提交创建匹配版本的标签并单独推送，例如 `v0.5.0`。普通分支推送不会触发发布。
4. Windows 工作流安装锁定依赖，运行源码测试，编译更新器，构建 ZIP，再对便携版回归测试。随后提取版本说明并签名。密钥缺失、版本不匹配、测试或验签失败都会阻止发布步骤。
5. 检查正式 Release 中是否有同一构建生成的 `App-Typora-0.5.0-win-x64.zip` 和 `update.json`。确认该 Release 被 GitHub 标为 Latest。不要混用两次构建的 ZIP 与清单。已运行的同版本客户端不会收到更新提示。

## 本地验证

需要 Windows x64、Node.js 24、pnpm 11、Windows 自带的 .NET Framework 4.x 编译器和 tar.exe。打包输出在项目目录向上两级的 data/app-typora/release/v版本号。重复打包会覆盖该版本的构建产物，运行副本应独立存放。

```powershell
pnpm install --frozen-lockfile
pnpm vendor
pnpm test
pnpm package
$v = (Get-Content package.json -Raw | ConvertFrom-Json).version
$env:APPTYPORA_TEST_EXE = (Resolve-Path "../../data/app-typora/release/v$v/AppTypora-win32-x64/current/AppTypora.exe").Path
pnpm test
Remove-Item Env:APPTYPORA_TEST_EXE
.\scripts\signing.ps1 sign
```

最后一步只生成本地签名清单和 release-notes.md，不会发布。更新测试使用隔离目录和临时密钥，覆盖版本比较、检查间隔、跳过、取消、错误签名、损坏包、模拟升级与失败回滚。
