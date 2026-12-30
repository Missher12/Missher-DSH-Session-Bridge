# Session Bridge · 会话桥接

**会话桥接 1.2.7 支持 DSH 0.4.0-rc.2 和 0.4.1-alpha.1**。修复升级后永久删除和跨工作区移动误报“宿主不支持”的问题。预览版中，消息已出队但尚未写入对话时，插件会阻止删除和移动，直到消息写入或取消。

在 Intel Mac 上使用隔离的临时会话验证。DSH 0.4.0-rc.1 和 rc.2 已验证桌面端和 Web，0.4.1-alpha.1 仅验证 Web。

如果系统清空了已登记的“不在工作区”固定目录，插件会在启动或旧会话再次访问时补建空目录。已被系统清理的文件无法找回。

在已验证的 JSONL 环境中，永久删除只处理你确认的单个空闲会话。启动时写入锁被占用或存储暂时不可用，待恢复后重新打开菜单即可检查。失败的删除请求不会自动重发。仍有子会话的父会话会保留。跨工作区移动使用目标工作区默认环境的目录。

**支持 DSH 0.3.0-rc.2、rc.3 和 rc.4**。Session Bridge 1.2.7 在这些版本的已验证 JSONL 环境中支持永久删除空闲会话。在已验证的 rc.4 JSONL 环境中，可将空闲会话拖到另一工作区。移动后保留会话 ID 和历史，后续操作使用目标目录。rc.2 和 rc.3 仍不支持跨工作区拖动。

其他存储实现、平台或后续宿主版本需要单独验证。

> **临时工作区清理提醒**
>
> 若预览或清理期间有新会话加入，请停止确认，重新运行 `/scratch-clean` 预览并核对清单。连续执行 `/scratch-clean yes` 可能把该工作区从侧栏移除，磁盘上的目录和文件仍会保留。使用确认码执行的文件删除操作则不可撤销。

这是下文所述重复确认保护的已知例外。

---


![Session Bridge · 会话桥接（品牌插画）](docs/images/cover-v2.png)

中文 | [English](README.en.md) · [桌面端与安装包](https://github.com/Missher12/Missher-DeepseekHarness-Desktop) · [全部插件](https://github.com/Missher12/Missher-DeepseekHarness-Desktop/blob/main/plugins/README.zh.md)

为 DeepSeek Harness 显示与复制完整会话 ID，提供跨会话查询、读取和投递，以及临时工作区。

- 包名 `@missher/dsh-session-bridge`。**1.2.7** 在支持原生等待的 DSH 上可观察目标会话空闲、需要输入或超时。官方 DSH 0.2.2-rc.5 同时支持安全删除与拖放移动。
- 会话 ID 收在左侧会话的三点菜单里，顶部标题栏不再显示额外 ID 控件。
- 左侧三点菜单可复制完整 ID、工作目录或 `/bridge` 引用；删除和拖放按宿主能力启用。
- 独立、可卸载的 Cordis Bundle；不需要另装兼容插件。不是 DeepSeek 官方产品。
- [许可证](LICENSE) · [上游署名](THIRD_PARTY_NOTICES.md) · [兼容记录](COMPATIBILITY.json)

1.0.1 修复了多词会话标题重名时的误投。用完整 ID 可直接指定目标，投递保留正文换行、缩进和尾部空白。侧栏按点击的会话读取当前工作目录，并优先显示宿主的复制 ID 操作。

临时工作区成员变化后，请重新预览再确认清理。`session_read` 会先排除宿主注入的工作目录变更、运行上下文等提示，再统计和截取对话。用户引用的提示文字和会话间投递的消息会保留。

要永久删除普通或已归档会话，请从侧栏会话菜单选择“删除会话…”，核对会话 ID 后确认。**聊天记录无法恢复，工作区文件保留。** 运行中、排队中、被其他组件占用或仍有派生会话时，插件会拒绝删除。删除当前会话后会返回起始页。DSH 0.3.0-rc.1 不在此次删除适配范围内。

## 安装与更新

从 [1.2.7 Release](https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/tag/v1.2.7) 下载 `missher-dsh-session-bridge-1.2.7.tgz` 和 `SHA256SUMS`。从 1.0.12 升级前，请留意旧版的 `/scratch-clean yes` 会同时删除目录。从 1.1.0 起，`yes` 注销工作区并保留文件，文件删除由独立的 `files` 确认流程处理。

下载后可在包含两个文件的目录校验：macOS 用 `shasum -a 256 -c SHA256SUMS`，Linux 用 `sha256sum -c SHA256SUMS`。运行包已包含 `lib`，无需本地构建，也没有安装脚本。

**Desktop：**打开“插件 → 添加插件”，选择本地 `.tgz` 或填写下面固定地址。确认版本及组件 `session-bridge` 已启用；按 Host 提示重新加载，必要时完全退出后重开。Desktop 的 `desktop` profile 由应用管理，使用应用内安装入口。

固定下载地址见 [1.2.7 安装包](https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/download/v1.2.7/missher-dsh-session-bridge-1.2.7.tgz)。

**已有 DSH CLI 的 Web 用户：**在自己的 Web profile 安装；以下命令不修改 Desktop profile。

```sh
dsh plugin --profile web add /absolute/path/to/missher-dsh-session-bridge-1.2.7.tgz
```

首次测试使用独立 `DSH_HOME` / `DSH_AGENTS_HOME`。同时启用旧 `dsh-session-bridge`、开发别名 `session-bridge-dev` 或当前包的多个实例会重复注册工具。原位升级保留配置和数据。请等当前会话完成再更新，DSH 重载会使正在执行步骤里的旧工具注册失效。

## 使用

### 会话 ID 与菜单

在左侧目标会话行打开三点菜单。当前 DSH 显示“复制 Session ID”，缺少原生入口的宿主由插件提供“复制会话 ID”。两者都保留完整的 `session-` 前缀。菜单还可复制当前工作目录或 `/bridge <session-id> ` 引用。

在已核对的 DSH 0.2.2-rc.3、rc.4 与 rc.5 的统一菜单中，常用操作、复制信息、归档和删除以轻分隔线分组，所有操作使用宿主图标；复制 ID 只显示宿主的一项。旧版宿主继续使用原有菜单入口。

操作读取被点击的会话，包括归档行，不切换当前会话；目录未加载或复制失败会给出提示。删除入口对普通会话和归档会话都显示；拖放移动作用于侧栏会话行与工作区行。删除前会二次确认，工作区文件保留。拖放保留原会话 ID、标题和历史，并更新所在工作区与后续工作目录。干净的 DSH 0.2.2-rc.4 与 rc.5 只需安装 Session Bridge。0.2.2-rc.3 日常环境的安全删除与旧组件的移动接口继续可用。

### 「不在工作区」与 scratch

新会话选择器中的“不在工作区”固定紧跟在“添加工作区…”下方，已有的同一临时工作区也只在这里显示一次。加载时保留此位置；读取失败可重试，不把它混回普通工作区列表。选择后复用配置根目录下的 **`dsh-scratch` 工作区**，默认标题为“不在工作区”；macOS 的默认规范路径是 `/private/tmp/dsh-scratch`。它仍是**正式注册的工作区**，只是名字叫“不在工作区”，并不是真正无工作区的会话——宿主的 blank 会话输入流程需要工作区。

只打开选择器不会创建目录或会话。重复选择复用规范路径及真实工作区 ID，保留用户重命名；不合并其他同名项目。临时目录被系统清理后，再次选择会补回目录并沿用原注册；已经被清理的文件不会因此恢复。固定路径若是符号链接、非当前用户所有，或可被组/其他用户写入，创建请求会失败。

选择器末尾的“不在工作区”入口：

![新会话选择器末尾的“不在工作区”入口位置，早期版本截图](docs/images/scratch-workspace-alpha2.png)

模型工具 `session_scratch` 和 `/scratch` 则为每次调用建立独立的一次性目录；这与界面复用 `dsh-scratch` 的行为不同。临时目录可能被操作系统清理，不适合作为重要文件的唯一保存位置。

### 工具与命令

| 模型工具 | 作用 |
| --- | --- |
| `session_list` | 列出会话 ID、标题、目录和运行状态；默认排除子代理会话。 |
| `session_read` | 读取目标最近的用户/助手文本，不含思维链和工具结果；只读，不唤醒目标。 |
| `session_send` | 向目标投递真实 user-role 消息；`steer` 在步骤边界送达、空闲时开始回合，`turn` 排队为独立回合。 |
| `session_wait` | 宿主支持等待时可用。等目标空闲、需要输入或超时，只返回会话状态。用 `session_read` 核对回复。 |
| `session_scratch` | `session` 模式在独立临时目录创建会话；`directory` 模式不创建会话，但默认仍注册工作区，可用 `registerScratchWorkspace: false` 关闭。 |

目标接受精确 ID、忽略大小写的精确标题或唯一 ID 前缀；歧义会拒绝，不猜测。

投递或新建临时会话在提交给宿主前可以取消。如果临时工作区已注册，取消会保留它和目录中的文件，尚未提交的新建会话会停止。可用 `/scratch-clean` 预览闲置工作区。拖放移动超过 20 秒未收到结果时，提示核对会话所在的工作区，并恢复后续拖放操作。

| 人类命令 | 作用 |
| --- | --- |
| `/sessions [过滤词]` | 列出会话 ID 与标题。 |
| `/bridge <ID或标题> <消息>` | 给指定会话投递消息；含空格标题按可唯一解析的最长前缀识别。 |
| `/scratch [标签]` | 新建临时目录会话。 |
| `/scratch-clean` | 预览符合条件的工作区和路径。 |
| `/scratch-clean yes` | 从侧栏注销符合条件的工作区，保留目录及文件。 |
| `/scratch-clean files` | 单独列出可永久删除的目录及本次确认码。 |
| `/scratch-clean files <确认码>` | 注销所列工作区，永久删除已核对的目录及其中全部内容。 |

从 1.0.13 起，若要同时删除文件，先用 `files` 查看完整路径并确认。执行过 `yes` 的目录已离开工作区列表，之后需通过文件管理器处理。确认码对应整份目录清单，目录中的文件按执行时的内容删除。目录被替换或清单变化后，请重新核对。取消会停止处理后续项目，已开始递归删除的目录会处理完。

清理范围是 `scratchRoot` 下名称以 `dsh-` 开头的已注册工作区，仅选择没有会话或只有空白、空闲会话的项目。固定的 `dsh-scratch` 工作区及其内容会保留。筛选依据为路径和会话状态，其他同样命名的项目也可能入选。文件删除还会跳过符号链接目录，以及由其他已注册工作区共用或包含其他工作区的目录。

## 在 DSH 0.3.0-rc.4 中移动会话

将空闲会话拖到侧栏的目标工作区。移动后，后续相对路径以目标目录为准，原有项目文件保留在原处。运行中、排队中或存在后台活动时，请先等待任务结束。重启后要保留侧栏归属，请保持插件启用。

## Host 与平台边界

永久删除复用宿主写入锁，协调派生会话创建与父会话删除。运行中、后台活动、在线或冷会话有排队输入、其他所有者占用或仍有派生会话时拒绝操作。包内事务支持已核对的 DSH 0.2.2-rc.3、rc.4 和 rc.5 组合，包括原生 JSONL 和保留旧 0.1.0 会话组件的配置。

删除意图先持久化，之后清除普通/压缩日志及历史代文件，并经各自所有者清理工作区、归档、置顶和索引。中断后由同一插件重放未完成清理；清理失败明确返回“清理待完成”，保留删除意图并支持重试，不会报告成功。旧组件组合同时清除移动归属覆盖，并保留其原生派生关系锁与删除标记。保留最小删除标记和原生锁文件，避免会话 ID 被重新使用，工作区中的用户文件不删除。不要在清理未完成时移除插件；其他直接写存储的程序也必须遵循相同事务约定。

**干净 0.2.2-rc.4 与 rc.5 的移动**用宿主写入句柄追加工作目录事件，并通过原生工作区操作迁移归属。归档、置顶与已写入的消息历史保留。中断可重新拖放重试或在下次加载时恢复。该版本的移动归属由 Bridge 持久化维护，需要启用插件才能恢复分组。

适配器只接受已核对的服务实现。日常 rc.3 的旧组件外部直删入口仍在本插件的保护范围之外。较早的官方 **0.2.1-rc.4** 仍缺少安全删除和移动能力。

0.1.5 已核对官方 npm **DSH 0.2.1-rc.4** 的公开声明和实现：没有满足写入锁、并发派生会话与日志/索引一致性要求的永久删除接口，插件因此明确降级，不自行删除私有文件。官方有 `workspaces.insertBefore`，但它修改持久化排序，不是可释放的侧栏置底钩子；本插件保留宿主顺序，用户仍可用宿主拖拽排序。新会话选择器中的临时项仍在末尾。详见[接口调查与风险报告](docs/compatibility/official-rc4-0.1.5.md)。当前验证状态见 `COMPATIBILITY.json`；接口审计不等于官方宿主安装或 Electron 验收。

0.1.5 的客户端类型、后端/客户端构建、模块加载、61 项离线测试及真实 React/JSDOM 交互均通过。浏览器合成夹具实点验证了缺能力、查询失败、确认返回 501、取消与合成成功；没有运行官方 rc.4 完整 Host 或 Electron。浏览器工具的虚拟剪贴板未能完成回读，完整复制字节仅在组件测试中验证。

0.1.4 移除顶部 ID 后，Host/client 类型检查、隔离构建、模块加载与 59 项离线测试全部通过（0 失败、0 跳过）。完整 ID、目录和引用的侧栏复制测试保持通过。下方 0.1.3 实测记录作为历史基线保留。

2026-10-17 补充：已发布的 **0.1.3 原包**通过官方 npm DSH **0.2.1-alpha.5** 的有界 Loader、会话列举/读取、scratch 复用、缺能力降级与卸载检查，未改运行件或重包。官方版缺少 `deleteArchivedSession` 和 `registerTrailingWorkspace`：归档删除不可用，scratch 保留宿主普通排序。

这次没有运行 alpha.5 的真实页面或原生 Electron 验收；此前社区版截图不是官方版 UI 证据。具体层次与限制见[官方 alpha.5 增量记录](https://github.com/Missher12/Missher-DSH-Session-Bridge/blob/main/docs/compatibility/official-alpha5-20261017.md)。

Bridge 整体没有宿主版本号硬限制；包内删除适配另外核对服务实现，未知实现不启用。开发 SDK 的 rc.2 pin 只是开发链接，不是兼容范围门禁。

以下为 0.1.3 的历史验证记录，不代表 1.0.1 已完成相同验收。2026-10-14 在 Linux x64 / Node 22.22.1 上实测两套 **Missher 社区发行版**（都是为该桌面产品改过的构建，不是未经改动的官方版）：

| | DSH 0.2.0-rc.2 / Cordis 4.0.4 | DSH 0.2.1-alpha.2 / Cordis 4.0.5-alpha.1（desktop 0.2.1-alpha.2.20261014.1） |
| --- | --- | --- |
| 真实 Cordis Loader、客户端 boot graph、HTTP | 通过 | 通过 |
| Bridge 激活数 / 失败启用组件 | 1 / 0 | 1 / 0 |
| 实际 UI：1280 与 600px（侧栏展开） | 通过 | 通过 |
| 单行完整 ID、完整复制、Home/End、详情浮层与 Escape、放大后恢复自然宽度 | 通过 | 通过 |
| console error / 模型请求 / 外部 fetch | 0 / 0 / 0 | 0 / 0 / 0 |

| 能力 | 缺少对应扩展时 | 带对应公共扩展时 |
| --- | --- | --- |
| ID 显示与复制、跨会话工具、scratch、选择器末尾入口 | 插件提供 | 插件提供 |
| 将“不在工作区”组排在侧栏其他工作区之后 | 保留普通排序 | 使用 `uiWorkspace.registerTrailingWorkspace`；不改持久排序 |
| 永久删除聊天记录（普通或归档） | 显示禁用入口及原因；请求返回 POST 501，且不读取私有存储 | 会话菜单“删除会话…”二次确认；仅删聊天记录，工作区文件保留 |
| 将会话拖到另一个工作区 | 拖放后 Host 拒绝/不可用会显示原因；不重写日志/头/工作区表 | 会话行拖到侧栏工作区行；保留 ID、标题、完整记录，后续使用目标目录；同工作区拖放无副作用 |
| 工作区标题栏的专用归档图标 | 属于 Host，不由本插件包提供 | 同左 |

归档记录的二次确认（Missher 社区发行版 DSH 0.2.0-rc.2，仅合成记录）：

![归档会话的删除二次确认，说明工作区文件保留](docs/images/archive-confirm-rc2.png)


保留的 scratch 和归档确认图为 0.1.3 历史证据，来自隔离目录中的合成会话，不是原生 Electron。顶部 ID 已在 0.1.4 移除，旧顶部截图不再作为当前界面展示。

删除不可撤销。需要保留记录时，应先正常退出所有使用该数据目录的进程，备份完整 profile 与其实际配置的持久化存储；恢复时也先正常退出，并整体恢复同一份快照，不能只补回单个日志文件。

旧版依赖可选的 Host 生命周期接口：`sessionController.deleteSession`（优先）或 `deleteArchivedSession`（旧宿主），以及 `sessionController.moveSession`。已核对的 0.2.2-rc.3 至 rc.5 支持上文的包内删除事务。其他宿主仍按各自提供的能力显示操作。旧的独立宿主补丁记录见 [host-lifecycle-patch-20261031.md](docs/compatibility/host-lifecycle-patch-20261031.md)。

验证层次见 `COMPATIBILITY.json`。0.1.3在 Linux 隔离构建，59 条离线测试全通过（0 失败 0 跳过，worker 1）；其中 12 条 chip/浮层测试是 React + JSDOM 的受控几何行为检查，不等于像素或浏览器布局证据。`check-host-contracts` 通过的是共享 Host **source SDK 声明**，当时核查的社区安装包未提供对应 `.d.ts`；官方 rc.4 npm 包已有声明。样式所有权与 peer reload/self reload/unload 在真实安装的 alpha.2 模块系统 + Cordis Loader 上通过；历史上“无主 style 被 claim”的负对照在新版不再复现（owner 为 null），旧故障复现说法不适用于本版。归档删除的确认/取消/删除为 rc.2 真实点击、仅合成记录，工作区文件与其他会话保留、重启后删除仍持久。原生 Electron 点击、真实模型调用、其他官方版本与其他平台未验收。

## 配置

所有字段可选。Bundle 已声明正式实例，不要再插入第二个插件行。需要覆盖时，在目标 profile patch 中按既有 ID 更新配置：

```yaml
- id: session-bridge
  config:
    scratchRoot: /tmp
    scratchPrefix: dsh-session-
```

| 字段 | 默认值 | 含义 |
| --- | --- | --- |
| `scratchRoot` | POSIX `/tmp`；Windows 系统临时目录 | 临时目录的父目录。 |
| `scratchPrefix` | `dsh-session-` | 一次性目录前缀。 |
| `registerScratchWorkspace` | `true` | 将工具创建的临时目录注册为工作区，包含 `session` 与 `directory` 模式。 |
| `maxListedSessions` | `40` | 单次列举上限。 |
| `maxTranscriptTurns` | `20` | 最近转写回合上限。 |
| `maxMessageChars` | `8000` | 单条跨会话消息字符上限。 |
| `wakeColdSessions` | `true` | 允许唤醒冷会话投递；使用 Host 会话创建/恢复流程。 |
| `announceSessionId` | `true` | 系统提示中声明自身 ID 和跨会话工具。 |

## 停用、卸载与数据

在 Desktop 或 Web 的插件管理里关闭该 Bundle，按提示重新加载；重新打开开关即可启用。停用移除本插件的工具、命令、样式与界面入口，侧栏排序恢复 Host 默认行为。

卸载使用同一插件管理入口。Web CLI 用户也可以：

```sh
dsh plugin --profile web remove @missher/dsh-session-bridge
```

停用/卸载不会删除现有聊天记录、已投递消息、工作区或临时目录里的文件，也不会撤销已经开始的目标会话任务。Host 中独立保存的配置覆盖项可在确认不再需要后手动移除。回退时通过同一安装入口装回保留的旧 tarball；无需替换整个会话库。

## 隐私与权限

本插件没有独立遥测或外部上传服务；界面请求使用 Host 自身受鉴权的 HTTP 接口。它能通过 Host 读取会话目录和用户/助手文本，并向其他会话发送真实消息。目标模型处理收到的内容时，仍遵循目标会话的供应商、权限与费用设置。只向有权接收内容的会话投递，先确认目标。

跨会话信封标注来源及“同伴请求”，但没有额外人工审批队列或权限隔离层。它不提供聊天备份、账户间同步或跨 Host 通信。反馈问题时提供版本、步骤及脱敏错误，不提交会话库、API Key 或 Cookie。

## 独立源码开发

本仓库是唯一维护入口。使用 Node `>=22.19` 和 `packageManager` 指定的 pnpm `11.1.3`，并准备已构建的 rc.2 Harness SDK：

```sh
node scripts/link-harness.mjs /absolute/path/to/built-harness
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
node --test --test-concurrency=1 "tests/*.test.mjs"
pnpm pack --pack-destination ./dist
node scripts/check-package-boundary.mjs ./dist/missher-dsh-session-bridge-1.2.7.tgz
```

SDK 链接只用于开发，不提交或进入 tarball。安装包包含预构建运行文件、对应源码、许可证及用户说明；开发脚本和历史本机回执留在 Git 仓库。Node 半边仅使用结构化 `ctx` 服务，不运行时导入任何 `@deepseek-ai/dsh-*`。客户端保留三个 Host 静态请求：`react`、`react/jsx-runtime`、`@deepseek-ai/dsh-client-ui-primitives`；没有新增运行时依赖。

`build` 包含严格客户端类型检查和客户端模块加载自检；watch 仅转译，不能代替验收。源码 checkout 不等于已安装 app.asar，修改代码后必须核对目标应用实际加载的包；桌面禁用 HMR 或元数据缓存可能要求重启。
