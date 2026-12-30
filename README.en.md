# Session Bridge

**Session Bridge 1.2.7 supports DSH 0.4.0-rc.2 and 0.4.1-alpha.1.** Permanent deletion and workspace moves now check the services for each release. On alpha.1, both actions are blocked while input has left the queue but has yet to be committed or canceled.

We tested temporary sessions on Intel macOS using Desktop and Web for 0.4.0-rc.1 and rc.2, and Web only for 0.4.1-alpha.1.

If the system clears a registered fixed scratch directory, the plugin recreates the empty directory at startup or when an existing session next needs it. This cannot recover files the system removed.

On verified JSONL installations, permanent deletion affects only the idle session you confirm. If a lock or temporary storage problem prevents the startup check, reopen the menu after access returns. Failed deletion requests are never replayed. Parents with children remain protected. Workspace moves use the destination’s default environment directory.

**Supports DSH 0.3.0-rc.2, rc.3 and rc.4.** Version 1.2.7 enables permanent deletion of idle sessions on the verified JSONL setups for these releases. On the verified rc.4 JSONL setup, drag an idle session to another workspace to keep its ID and history and use the destination directory for subsequent work. This move remains unavailable on rc.2 and rc.3. Tested with temporary sessions in isolated DSH Web and Electron environments on Intel macOS.

![Session Bridge · 会话桥接（品牌插画）](docs/images/cover-v2.png)

[中文](README.md) | English · [Desktop and downloads](https://github.com/Missher12/Missher-DeepseekHarness-Desktop) · [All plugins](https://github.com/Missher12/Missher-DeepseekHarness-Desktop/blob/main/plugins/README.md)

Display and copy complete session IDs, list/read/message other sessions, and create scratch workspaces in DeepSeek Harness.

- `@missher/dsh-session-bridge` **1.2.7** can observe when a session goes idle, needs input, or reaches a wait deadline on hosts with native waiting. Official DSH 0.2.2-rc.5 also supports bundled deletion and workspace drag.
- Session identity lives in the left sidebar session menu; the header no longer shows an extra ID control.
- The sidebar menu also copies the full ID, the working directory and the session reference; deletion and workspace drag depend on host capabilities.
- An independently removable Cordis Bundle; no companion compatibility package is required. This is not an official DeepSeek product.
- [License](LICENSE) · [Upstream attribution](THIRD_PARTY_NOTICES.md) · [Compatibility record](COMPATIBILITY.json)

1.0.1 fixes misdelivery when a longer session title is ambiguous. An exact ID selects its session and message bodies keep their line breaks, indentation and trailing whitespace. The sidebar looks up the clicked session’s current directory and gives the native copy-ID action precedence.


## Safe deletion and workspace moves

Bridge provides permanent deletion on the reviewed 0.2.2-rc.3, rc.4, and rc.5 JSONL configurations, including those using the legacy 0.1.0 session components. It uses native writer leases and checks lineage, running or background activity, queued input on live and cold Sessions, and foreign writer ownership before removal.

A durable intent precedes removal of plain/compressed logs and retained generations. Workspace, archive, pin, projection-cache and SQLite cleanup runs through the respective owners. Interrupted cleanup is replayed on plugin startup; failures return cleanup-pending and retain an explicit retry path, never full success. Legacy move overrides are also removed through their owner; native lineage locks and tombstones remain in place. Minimal deletion markers and the stable lock file remain; workspace files are preserved. Keep the plugin installed while cleanup is pending. Other programs writing the same store must follow the same transaction contract.

Clean 0.2.2-rc.4 and rc.5 support workspace drag. The move appends a working-directory event using the Host writer, then updates workspace membership through the workspace owner. The original identity, title, history, archive and pin state are preserved. An interrupted move can resume after another drag or plugin reload. Bridge maintains the explicit placement for these moves and must be enabled for grouping.

The adapter only runs on reviewed implementations. The rc.3 legacy move API remains available in existing deployments. External calls to the legacy deletion methods remain outside the plugin’s protection. The older official 0.2.1-rc.4 lacks these deletion and move capabilities.

## Install and update

**Scratch cleanup warning.** If a session joins during preview or cleanup, run `/scratch-clean` again and review the new preview. Repeating `/scratch-clean yes` may unregister the workspace even though its files remain. File deletion with a confirmation code is irreversible.

`session_read` excludes host notices such as directory changes and runtime context before counting and limiting turns. Quoted text and relayed messages are preserved.

Select “Delete session…” for an idle or archived session and verify the ID before confirming. **Deleting chat history is irreversible. Workspace files are preserved.** Sessions with running or queued work, another owner, or child sessions are protected. Deleting the selected conversation returns to the start screen. DSH 0.3.0-rc.1 is outside this deletion adapter’s scope.

Download `missher-dsh-session-bridge-1.2.7.tgz` and `SHA256SUMS` from the [1.2.7 release](https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/tag/v1.2.7). Before upgrading from 1.0.12, note that its `/scratch-clean yes` also deletes the directories. Since 1.1.0, `yes` unregisters the workspaces and keeps their files. Use `files` to preview and confirm file deletion separately.

In the download directory, verify with `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. The package includes compiled `lib` files and has no install scripts; users do not need a build environment.

**Desktop:** open **Plugins → Add plugin** and select the local tarball or use the pinned URL below. Confirm the version and enabled `session-bridge` component. Reload as requested by the Host, or fully quit and reopen if required. Desktop owns its reserved `desktop` profile; use the application's plugin manager.

Use the [pinned 1.2.7 download](https://github.com/Missher12/Missher-DSH-Session-Bridge/releases/download/v1.2.7/missher-dsh-session-bridge-1.2.7.tgz).

**Web users with DSH CLI already installed:** install into your Web profile. This command does not modify Desktop's profile.

```sh
dsh plugin --profile web add /absolute/path/to/missher-dsh-session-bridge-1.2.7.tgz
```

Use separate `DSH_HOME` / `DSH_AGENTS_HOME` directories for initial testing. Running multiple instances, including the old `dsh-session-bridge` and the `session-bridge-dev` alias, causes duplicate tool registrations. In-place upgrades preserve configuration and data. Let active turns finish before updating, because a DSH reload invalidates replaced tool registrations in running steps.

## Use

### Session identity and menus

Open the target session’s three-dot menu in the left sidebar. The native copy-ID action takes precedence, with a fallback on hosts that lack it. Both copy the full `session-` prefix. The menu also copies the current working directory and the `/bridge <session-id> ` reference.

Actions use the selected row, including archived rows, without switching the current session. Missing directory information and clipboard failures produce feedback. “Delete session…” appears for ordinary and archived rows; dragging a session row onto a workspace header calls the same Host move transaction. A Host exposing `sessionController.deleteSession`/`moveSession` (or the legacy `deleteArchivedSession`) runs its own transaction after confirmation or a real drop. Unsupported Hosts show a disabled delete entry and the reason. Drag failures, running refusals and same-workspace drops are reported separately; a failed drop never shows success.

### “Outside a workspace” and scratch

The new-session workspace picker keeps “Outside a workspace” directly below “Add workspace…”, including during lookup and retry. An existing scratch workspace appears only in that fixed position. Selecting it reuses the registered **`dsh-scratch` workspace**. On macOS the default path is `/private/tmp/dsh-scratch`. The Host uses this workspace to start the new session.

![The scratch entry at the end of the new-session workspace picker in an earlier version](docs/images/scratch-workspace-alpha2.png)

Opening the picker alone creates no directory or session. Repeated selection reuses the canonical path and workspace ID, preserves user renaming and does not merge unrelated workspaces with matching titles. If the OS removed the temporary directory, selecting it recreates the directory and reuses the saved registration; this does not recover files already removed by the OS. A symlink, a directory owned by another user, or one writable by the group/others is rejected for the fixed scratch location.

The `session_scratch` tool and `/scratch` command instead create a separate temporary directory for every call. This differs from the UI's reusable `dsh-scratch` workspace. Operating-system cleanup may remove temporary files; do not keep the only copy of important work there.

### Tools and commands

| Model tool | Behavior |
| --- | --- |
| `session_list` | Lists IDs, titles, directories and running state; excludes subagent sessions by default. |
| `session_read` | Reads recent user/assistant text, excluding reasoning and tool results; does not wake the target. |
| `session_send` | Sends a real user-role message: `steer` delivers at a step boundary or starts an idle turn; `turn` queues a separate turn. |
| `session_wait` | On Hosts with native waiting, observes the target until idle, input is needed, or the deadline expires. Use `session_read` to check its reply. |
| `session_scratch` | `session` creates a session in a new scratch directory; `directory` creates no session but still registers a workspace by default; disable registration with `registerScratchWorkspace: false`. |

Targets accept an exact ID, case-insensitive exact title or unique ID prefix. Ambiguous references are rejected.

Cancel message delivery or scratch session creation before submission to the Host. Cancellation keeps any scratch workspace already registered, along with its files. Use `/scratch-clean` to preview unused scratch workspaces. If a drag move receives no result within 20 seconds, the client asks you to check the session’s workspace and enables further moves.

| Human command | Behavior |
| --- | --- |
| `/sessions [filter]` | Lists session IDs and titles. |
| `/bridge <ID or title> <message>` | Sends to the target; titles with spaces use the longest uniquely resolvable prefix. |
| `/scratch [label]` | Creates a temporary-directory session. |
| `/scratch-clean` | Preview eligible workspaces and their paths. |
| `/scratch-clean yes` | Remove eligible workspaces from the sidebar and keep their directories and files. |
| `/scratch-clean files` | List directories eligible for permanent deletion and show a confirmation code. |
| `/scratch-clean files <code>` | Unregister the listed workspaces and permanently delete the reviewed directories and all their contents. |

In 1.0.13, use the `files` preview first if you want to delete files. After `yes`, the folders leave the registry and can be handled in your file manager. The code covers the entire directory list. Deletion includes all contents present at execution. Review the new plan if a directory is replaced or the list changes. Cancellation stops subsequent workspaces. A directory already undergoing recursive deletion finishes as a unit.

Cleanup selects registered workspaces under `scratchRoot` with names beginning with `dsh-` and only empty, idle sessions or no sessions. It preserves the fixed `dsh-scratch` workspace and its contents. Other workspaces matching these naming and activity rules can qualify. File deletion also skips symlink directories and directories shared by or containing another registered workspace.

On the reviewed DSH 0.2.2-rc.3, rc.4, and rc.5 configurations, native actions, copied information, archive and deletion form separate menu groups with native icons. The Host owns the single Copy Session ID entry. Older Hosts retain the legacy menu contributions.

## Host and platform boundaries

0.1.5 inspects exact official npm **DSH 0.2.1-rc.4** contracts and implementations. There is no public permanent-delete operation coordinating writer ownership, concurrent forks and log/index consistency, so the plugin explains the limitation and leaves private storage untouched. Official `workspaces.insertBefore` changes persistent order; it is not a disposable sidebar placement hook. The sidebar therefore retains Host ordering and manual dragging, while the plugin’s scratch picker entry stays last. See the [API and risk report](docs/compatibility/official-rc4-0.1.5.md) and `COMPATIBILITY.json` for current evidence. Static API inspection does not establish official Host installation or native Electron acceptance.

0.1.5 passes client types, Host/client builds, module loading, all 61 offline tests and real React/JSDOM interactions. Actual browser clicks over synthetic responses cover unsupported capability, failed checks, POST 501, cancellation and synthetic success. No full official rc.4 Host or Electron was run. The browser tool’s virtual clipboard could not round-trip the copied value; exact copied bytes were verified only in component tests.

After removing the header ID in 0.1.4, Host/client typechecks, the isolated build, module loading and all 59 offline tests pass (0 failures, 0 skips). Sidebar copying of the complete ID, directory and bridge reference remains covered. The 0.1.3 records below remain historical baselines.

2026-10-17 increment: the **unchanged released 0.1.3 tarball** passed bounded Loader, session list/read, scratch reuse, missing-capability and unload checks against official npm DSH **0.2.1-alpha.5**. No runtime file was changed or repackaged. This official Host lacks `deleteArchivedSession` and `registerTrailingWorkspace`: archive deletion is unavailable and scratch keeps normal Host ordering.

No alpha.5 browser or native Electron UI was tested in this increment; the earlier community-Host screenshots are not official-Host UI evidence. See the [official alpha.5 acceptance record](https://github.com/Missher12/Missher-DSH-Session-Bridge/blob/main/docs/compatibility/official-alpha5-20261017.md) for evidence layers and limits.

There is no package-wide Host version gate. The deletion companion separately checks the reviewed service implementations and refuses unknown ones. The rc.2 development SDK pin is a development link only, not a compatibility gate.

The following records describe 0.1.3; they do not constitute 0.1.5 acceptance. On 2026-10-14, Linux x64 / Node 22.22.1, two actual **Missher community distributions** were exercised (both modified for this desktop product; neither is an unmodified official build):

| | DSH 0.2.0-rc.2 / Cordis 4.0.4 | DSH 0.2.1-alpha.2 / Cordis 4.0.5-alpha.1 (desktop 0.2.1-alpha.2.20261014.1) |
| --- | --- | --- |
| Real Cordis Loader, client boot graph, HTTP | passed | passed |
| Bridge activations / failed enabled components | 1 / 0 | 1 / 0 |
| Actual UI at 1280 and 600px (sidebar expanded) | passed | passed |
| One-line complete ID, full-id copy, Home/End, detail panel and Escape, natural width restored after growing the window | passed | passed |
| Console errors / model requests / external fetches | 0 / 0 / 0 | 0 / 0 / 0 |

| Capability | Without the extension | With the relevant public extension |
| --- | --- | --- |
| ID display and copying, cross-session tools, scratch and the picker entry | Provided by the plugin | Provided by the plugin |
| Place the scratch group last in the sidebar | Normal ordering | Uses `uiWorkspace.registerTrailingWorkspace`; persisted order is unchanged |
| Permanently delete history (ordinary or archived) | The disabled entry explains why; the request answers POST 501 without reading private storage | Row → Delete session → confirmation; chat history only, workspace files preserved |
| Move a session to another workspace | The drop reports the refusal/unsupported reason; POST 501; no log/header/workspace rewrite | Drag a session row onto a sidebar workspace header; id, title and full history kept; later turns use the target directory; same-workspace drops are no-ops |
| Dedicated archive icon in the workspace toolbar | Belongs to the Host, not supplied in this plugin package | Same |

Deletion cannot be undone. To preserve history, normally quit every process using that data directory and back up the complete profile plus its configured persistence storage. Restore the same complete snapshot while all such processes are stopped; restoring one log alone is insufficient.

Older releases depended on the optional Host deletion methods. The reviewed companion described above supplies the transaction on the named Hosts. Other Hosts depend on their own capabilities.

See `COMPATIBILITY.json` for the evidence layers. Version 0.1.3 builds in isolation on Linux and its 59 offline tests pass (0 failed, 0 skipped, worker 1); 12 of those are React and JSDOM chip/panel checks over controlled geometry, which are behavioural checks rather than pixel or browser layout evidence. `check-host-contracts` passes against the shared Host **source SDK declarations**; the inspected community packages lacked the corresponding declarations; official rc.4 npm packages now include them. Style ownership and peer reload/self reload/unload pass on the installed alpha.2 module system with the real Cordis Loader; the historical "unowned style gets claimed" negative control does not reproduce on this newer Host (owner is null), so that older failure description does not apply. Archive-delete confirm/cancel/delete are real rc.2 clicks over synthetic records: workspace files and other sessions are preserved, and the deletion survives a restart. Native Electron clicks, real-model calls, other official versions and other platforms are not accepted.

Archived-row confirmation on Missher community DSH 0.2.0-rc.2, synthetic records only:

![The delete confirmation for an archived session, stating that workspace files are kept](docs/images/archive-confirm-rc2.png)

The retained scratch and archive-confirmation images are historical 0.1.3 evidence from synthetic sessions in isolated directories, not native Electron. Version 0.1.4 removes the header ID, so the old header screenshots no longer represent the current UI.

## Configuration

All fields are optional. The Bundle already inserts the official component: do not add a second instance. To override settings, update the existing ID in the target profile patch:

```yaml
- id: session-bridge
  config:
    scratchRoot: /tmp
    scratchPrefix: dsh-session-
```

| Field | Default | Meaning |
| --- | --- | --- |
| `scratchRoot` | POSIX `/tmp`; system temporary directory on Windows | Parent directory for scratch work. |
| `scratchPrefix` | `dsh-session-` | Disposable-directory prefix. |
| `registerScratchWorkspace` | `true` | Register tool-created scratch directories as workspaces in both `session` and `directory` modes. |
| `maxListedSessions` | `40` | Maximum rows per list request. |
| `maxTranscriptTurns` | `20` | Maximum recent transcript turns. |
| `maxMessageChars` | `8000` | Maximum characters per cross-session message. |
| `wakeColdSessions` | `true` | Allow cold targets to be resumed through the Host session flow. |
| `announceSessionId` | `true` | Add the current ID and bridge tools to the system prompt. |

## Disable, uninstall and preserve data

Switch off the Bundle in Desktop or Web plugin management and reload as requested. Switch it back on to enable it. Disabling removes this plugin's tools, commands, styles and UI entries, and restores ordinary Host sidebar ordering.

Uninstall through the same manager. Web CLI users may also run:

```sh
dsh plugin --profile web remove @missher/dsh-session-bridge
```

Disabling or uninstalling does not delete existing chat history, delivered messages, workspaces or scratch files, and does not undo already-started target-session work. Separately saved Host configuration overrides can be removed manually when no longer needed. Roll back by installing the retained old tarball through the same entry point; replacing the entire session store is unnecessary.

## Privacy and permissions

The plugin has no independent telemetry or external upload service; UI requests use the Host's authenticated HTTP interface. It can read session directories and user/assistant text through Host services and send real messages to other sessions. When a target model processes a message, its existing provider, permission and billing settings apply. Confirm the target and send only content it is authorized to receive.

The envelope identifies the sender and marks the content as a peer request. There is no additional human-approval queue or permission-isolation layer. This is not a chat backup, account synchronization or cross-Host transport. Reports should include versions, reproduction steps and redacted errors, never session stores, API keys or cookies.

## Develop independently

This repository is the sole maintenance source. Use Node `>=22.19`, pnpm `11.1.3` as declared in `packageManager`, and an already-built rc.2 Harness SDK:

```sh
node scripts/link-harness.mjs /absolute/path/to/built-harness
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
node --test --test-concurrency=1 "tests/*.test.mjs"
pnpm pack --pack-destination ./dist
node scripts/check-package-boundary.mjs ./dist/missher-dsh-session-bridge-1.0.8.tgz
```

The SDK link is for development only and is neither committed nor packaged. The tarball contains compiled runtime files, corresponding source, licenses and user documentation; development scripts and historical local receipts remain in Git. The Node entry uses structural `ctx` services without runtime imports from `@deepseek-ai/dsh-*`. The client keeps three existing Host static requests: `react`, `react/jsx-runtime` and `@deepseek-ai/dsh-client-ui-primitives`. No runtime dependencies were added.

`build` includes strict client type checking and module-load checks. Watch mode only transpiles and cannot substitute for acceptance testing. Editing a checkout does not update another installed app.asar: verify the actual package loaded by the target application. Disabled desktop HMR or cached metadata may require a restart.
