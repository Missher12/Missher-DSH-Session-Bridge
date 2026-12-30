<div align="center">

<h1>Session Bridge · 会话桥接</h1>

</div>

**会话桥接 1.2.7 支持 DSH 0.4.0-rc.2 和 0.4.1-alpha.1**。修复升级后永久删除和跨工作区移动误报“宿主不支持”的问题。预览版中，消息已出队但尚未写入对话时，插件会阻止删除和移动，直到消息写入或取消。

在 Intel Mac 上使用隔离的临时会话验证。DSH 0.4.0-rc.1 和 rc.2 已验证桌面端和 Web，0.4.1-alpha.1 仅验证 Web。

如果系统清空了已登记的“不在工作区”固定目录，插件会在启动或旧会话再次访问时补建空目录。已被系统清理的文件无法找回。

在已验证的 JSONL 环境中，永久删除只处理你确认的单个空闲会话。启动时写入锁被占用或存储暂时不可用，待恢复后重新打开菜单即可检查。失败的删除请求不会自动重发。仍有子会话的父会话会保留。跨工作区移动使用目标工作区默认环境的目录。

**支持 DSH 0.3.0-rc.4**，同时兼容 rc.3 和 rc.2。Session Bridge 1.2.7 在这些版本的已验证 JSONL 环境中支持永久删除空闲会话。在已验证的 rc.4 JSONL 环境中，可将空闲会话拖到另一工作区。移动后保留会话 ID 和历史，后续操作使用目标目录。rc.2 和 rc.3 仍不支持跨工作区拖动。

其他存储实现、平台或后续宿主版本需要单独验证。

> **临时工作区清理提醒**
>
> 若预览或清理期间有新会话加入，请停止确认，重新运行 `/scratch-clean` 预览并核对清单。连续执行 `/scratch-clean yes` 可能把该工作区从侧栏移除，磁盘上的目录和文件仍会保留。使用确认码执行的文件删除操作则不可撤销。

[下载会话桥接 1.2.7 和校验文件](https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/tag/v1.2.7)。

<div align="center">

<p><img src="../docs/images/cover-v2.png" alt="Session Bridge · 会话桥接（品牌插画）" width="100%"></p>

<p>找到会话、传递消息，并让临时工作区各归其位。</p>

<p>
  <a href="https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/tag/v1.2.7"><img src="https://img.shields.io/badge/%E7%89%88%E6%9C%AC-1.2.7-4D6BFE?style=flat-square" alt="版本: 1.2.7"></a>
  <a href="https://github.com/Missher12/Missher-DSH-Session-Bridge"><img src="https://img.shields.io/badge/%E6%96%87%E6%A1%A3-%E4%B8%AD%E6%96%87-4D6BFE?style=flat-square" alt="文档: 中文"></a>
  <a href="https://github.com/Missher12/Missher-DSH-Session-Bridge/blob/main/LICENSE"><img src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF-MIT-6B7280?style=flat-square" alt="许可: MIT"></a>
</p>

<p><a href="#功能一览">功能一览</a> · <a href="#快速开始">快速开始</a> · <a href="#visual-guide">图解使用</a> · <a href="#使用场景">使用场景</a> · <a href="#常见问题">常见问题</a> · <a href="#详细文档">详细文档</a> · <a href="../README.en.md">English</a></p>

</div>

---

<!-- current-source -->
当前开发源码 **1.2.7** · [分支 `main`](https://github.com/Missher12/Missher-DSH-Session-Bridge/tree/main)。安装包见对应的 Release。
<!-- /current-source -->

## 功能一览

| 能做什么 | 说明 |
| --- | --- |
| **会话标识** | 从侧栏菜单复制完整会话 ID、工作目录与桥接引用。 |
| **跨会话协作** | 列出、读取或向明确指定的会话投递消息。 |
| **临时工作区** | 复用“不在工作区”入口，或为一次性工作创建独立目录。 |
| **移动与删除** | 在宿主提供相应生命周期接口时，使用拖放移动和确认删除。 |

## 快速开始

1. 下载 [1.2.7 安装包](https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/download/v1.2.7/missher-dsh-session-bridge-1.2.7.tgz)。
2. 在 DSH **插件 → 添加插件** 中选择下载的文件，安装并启用；按宿主提示重新加载或正常重启。
3. 在侧栏会话的三点菜单中复制 ID；在聊天中使用 `/sessions` 或 `/bridge`。

<!-- visual-guide -->
<a id="visual-guide"></a>

## 图解使用流程

先定位明确的目标会话，再选择只读查看或明确投递。

![会话桥接：四步使用流程](../docs/images/workflow-guide.svg)

[查看完整流程图](../docs/images/workflow-guide.svg)

| 步骤 | 怎样操作 | 需要留意 |
| --- | --- | --- |
| 1. 定位目标 | 在侧栏会话三点菜单复制完整 ID、工作目录或桥接引用。 | 使用完整 ID，避免把相似标题、当前聊天和目标会话混淆。 |
| 2. 只读参考 | 明确要求列出或读取目标会话，提取所需信息。 | 读取内容不等于给目标发消息；只读请求不要附带唤醒操作。 |
| 3. 明确投递 | 需要对方继续处理时，再说明目标 ID 与要发送的内容。 | 投递可能启动目标会话并产生模型费用，完成后检查回执。 |
| 4. 管理会话 | 使用临时工作区或宿主支持的移动、归档、删除入口。 | 生命周期能力由宿主提供；删除仍遵守原有确认规则。 |

### 试一次

> 只读查看会话 `<完整会话 ID>` 最近的交付结论，整理已完成与未解决事项。不向该会话投递消息。

使用后可以这样核对：

- 回执中的目标 ID 与预期一致。
- 只读操作与投递操作分开，没有误唤醒其他会话。
- 需要继续开发时确认真实工作目录，临时工作区不冒充原项目。

### 使用与配置

| 项目 | 建议 |
| --- | --- |
| 完整 ID | 以侧栏三点菜单提供的 ID 为准，不依赖会话标题猜测目标。 |
| 投递范围 | 消息应写清目标、上下文和需要的结果；不要把查询自动升级为派单。 |
| 会话管理 | 移动和删除等操作需要宿主相应能力；能力缺失时按提示处理。 |

<!-- existing-screenshots -->
### 界面示例

<table><tr><td><a href="../docs/images/scratch-workspace-alpha2.png"><img src="../docs/images/scratch-workspace-alpha2.png" alt="新会话选择器末尾的“不在工作区（临时目录）”入口" width="100%"></a></td><td><a href="../docs/images/archive-confirm-rc2.png"><img src="../docs/images/archive-confirm-rc2.png" alt="归档会话的删除二次确认，说明工作区文件保留" width="100%"></a></td></tr></table>

<sub>来自项目已有文档；截图版本与验证范围见<a href="../README.md">原始说明</a>，点击可放大。</sub>
<!-- /existing-screenshots -->

已有截图分别展示临时工作区和归档确认。完整 ID 的当前入口在侧栏三点菜单；旧版顶部布局不作为当前操作依据。
<!-- /visual-guide -->

## 使用前了解

- 跨会话投递会向目标发送真实消息，目标模型可能继续执行并产生费用。
- 永久删除不可撤销。未识别的存储实现会禁用插件内置的删除功能。

<!-- readme-expansion -->
## 使用场景

| 遇到的情况 | 怎样使用 |
| --- | --- |
| 多个相似标题的会话容易分不清 | 复制完整会话 ID、工作目录或桥接引用，明确指向同一个会话。 |
| 一个会话需要参考另一个会话的结果 | 在用户明确指定目标后列举、读取或投递消息，减少人工反复复制。 |
| 想做一次独立的小任务，暂时不加入现有项目 | 使用“不在工作区”的临时目录入口；移动和删除则按宿主实际提供的能力操作。 |

## 常见问题

<details>
<summary>为什么要用完整 ID，不能只写标题？</summary>

不同会话可以有相同标题。完整 ID 指向具体记录，尤其适合跨项目、归档记录或标题经常变化的场景。

</details>

<details>
<summary>为什么移动或删除入口不可用？</summary>

要永久删除普通或已归档会话，请从侧栏会话菜单选择“删除会话…”，核对会话 ID 后确认。**聊天记录无法恢复，工作区文件保留。** 运行中、排队中、被其他组件占用或仍有派生会话时，插件会拒绝删除。删除当前会话后会返回起始页。DSH 0.3.0-rc.1 不在此次删除适配范围内。

</details>

<details>
<summary>“不在工作区”会自动清空文件吗？</summary>

它实际仍是已登记的 scratch 工作区，并非自动销毁的沙箱。临时任务完成后，文件是否保留需要按自己的任务要求处理。

</details>

## 搭配使用

与 [Project Ops](https://github.com/Missher12/Missher-DSH-Project-Ops) 配合可以在明确会话后找到相关文件；与 [Superagent](https://github.com/Missher12/Missher-DSH-Superagent) 配合时，任务派发和生命周期仍由对应插件管理。

## 升级与数据

更新继续使用原会话标识与宿主数据。插件包不等于宿主删除／移动补丁；安装了插件也不意味着所有宿主都自动获得相同生命周期能力。
<!-- /readme-expansion -->

## 详细文档

[项目原说明](../README.md) · [兼容记录](../COMPATIBILITY.json) · [插件边界](../PLUGIN_BOUNDARIES.md) · [第三方声明](../THIRD_PARTY_NOTICES.md) · [许可证](../LICENSE)

原有功能细节、配置、截图与验证记录保留在上述文档中，历史结论按其注明的版本理解。
