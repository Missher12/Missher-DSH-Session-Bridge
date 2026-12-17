window.__ModuleLoader__.load({
  id: "@missher/dsh-session-bridge",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  ChipPanelOverlay: () => ChipPanelOverlay,
  ScratchWorkspacePicker: () => ScratchWorkspacePicker,
  SessionIdChip: () => SessionIdChip,
  apply: () => apply,
  copyPayload: () => copyPayload,
  createChipPanelActions: () => createChipPanelActions,
  createSessionCopyActions: () => createSessionCopyActions,
  createSessionDeleteActions: () => createSessionDeleteActions,
  createSessionMoveActions: () => createSessionMoveActions,
  inject: () => inject,
  readSessionDeleteCapability: () => readSessionDeleteCapability,
  scratchPickerInjected: () => scratchPickerInjected,
  shortenSessionId: () => shortenSessionId,
  writeClipboard: () => writeClipboard
});
module.exports = __toCommonJS(index_exports);

// src/client/ScratchWorkspacePicker.tsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/locales.ts
var NS = "sessionBridge";
var zh = {
  "delete.action": "\u5220\u9664\u4F1A\u8BDD\u2026",
  "delete.checkingAction": "\u5220\u9664\u4F1A\u8BDD\uFF08\u68C0\u67E5\u4E2D\u2026\uFF09",
  "delete.runningAction": "\u5220\u9664\u4F1A\u8BDD\uFF08\u8FD0\u884C\u4E2D\uFF09",
  "delete.unavailableAction": "\u5220\u9664\u4F1A\u8BDD\uFF08\u5BBF\u4E3B\u6682\u4E0D\u652F\u6301\uFF09",
  "delete.failedAction": "\u5220\u9664\u4F1A\u8BDD\uFF08\u68C0\u67E5\u5931\u8D25\uFF0C\u8BF7\u91CD\u5F00\u83DC\u5355\uFF09",
  "delete.title": "\u5220\u9664\u804A\u5929\u8BB0\u5F55\uFF1F",
  "delete.description": "\u6B64\u64CD\u4F5C\u5C06\u6C38\u4E45\u5220\u9664\u8BE5\u4F1A\u8BDD\u7684\u804A\u5929\u8BB0\u5F55\uFF0C\u65E0\u6CD5\u64A4\u9500\u3002\u5DE5\u4F5C\u533A\u91CC\u7684\u5B9E\u9645\u6587\u4EF6\u4F1A\u4FDD\u7559\u3002",
  "delete.confirm": "\u786E\u8BA4\u5220\u9664",
  "delete.pending": "\u6B63\u5728\u5220\u9664\u2026",
  "delete.done": "\u804A\u5929\u8BB0\u5F55\u5DF2\u5220\u9664",
  "delete.notArchived": "\u6B64\u5BBF\u4E3B\u53EA\u652F\u6301\u5220\u9664\u5DF2\u5F52\u6863\u4F1A\u8BDD\uFF1B\u8BF7\u5148\u5F52\u6863\u540E\u518D\u5220\u9664\u3002",
  "delete.busy": "\u4F1A\u8BDD\u4ECD\u5728\u8FD0\u884C\u3001\u6392\u961F\u6216\u88AB\u5176\u4ED6\u4EFB\u52A1\u5360\u7528\uFF0C\u8BF7\u7ED3\u675F\u76F8\u5173\u6D3B\u52A8\u540E\u91CD\u8BD5\u3002",
  "delete.children": "\u8BE5\u4F1A\u8BDD\u8FD8\u6709\u6D3E\u751F\u4F1A\u8BDD\u3002\u8BF7\u5148\u5904\u7406\u6D3E\u751F\u4F1A\u8BDD\uFF0C\u518D\u5220\u9664\u539F\u4F1A\u8BDD\u3002",
  "delete.unsupported": "\u6B64\u5BBF\u4E3B\u4E0D\u652F\u6301\u5B89\u5168\u5220\u9664\u804A\u5929\u8BB0\u5F55\uFF1A\u7F3A\u5C11\u7EDF\u4E00\u5904\u7406\u5199\u5165\u9501\u3001\u6D3E\u751F\u4F1A\u8BDD\u548C\u7D22\u5F15\u7684\u5220\u9664\u63A5\u53E3\u3002",
  "delete.checking": "\u6B63\u5728\u68C0\u67E5\u6B64\u5BBF\u4E3B\u7684\u5220\u9664\u80FD\u529B\u2026",
  "delete.checkFailed": "\u672A\u80FD\u786E\u8BA4\u6B64\u5BBF\u4E3B\u7684\u5220\u9664\u80FD\u529B\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u83DC\u5355\u91CD\u8BD5\u3002",
  "delete.failed": "\u5220\u9664\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "delete.unconfirmed": "\u672A\u6536\u5230\u5220\u9664\u7ED3\u679C\u3002\u8BF7\u5148\u68C0\u67E5\u4F1A\u8BDD\u662F\u5426\u8FD8\u5728\u3002",
  "delete.cleanupPending": "\u5220\u9664\u5DF2\u5F00\u59CB\uFF0C\u5173\u8054\u4FE1\u606F\u5C1A\u672A\u6E05\u7406\u5B8C\u6210\u3002\u8BF7\u91CD\u8BD5\uFF1B\u91CD\u65B0\u52A0\u8F7D\u63D2\u4EF6\u4E5F\u4F1A\u7EE7\u7EED\u6E05\u7406\u3002",
  "delete.notFound": "\u8BE5\u4F1A\u8BDD\u5DF2\u4E0D\u5B58\u5728\u3002",
  "delete.running": "\u4F1A\u8BDD\u6B63\u5728\u8FD0\u884C\uFF0C\u505C\u6B62\u540E\u518D\u5220\u9664\u3002",
  "move.session": "\u4F1A\u8BDD",
  "move.pending": "\u6B63\u5728\u79FB\u52A8\u2026",
  "move.done": "\u4F1A\u8BDD\u5DF2\u79FB\u52A8",
  "move.busy": "\u4F1A\u8BDD\u4ECD\u5728\u672C\u5E94\u7528\u5185\u6253\u5F00\u6216\u8FD0\u884C\uFF0C\u8BF7\u505C\u6B62\u6D3B\u52A8\u540E\u91CD\u8BD5\u3002",
  "move.active": "\u4F1A\u8BDD\u4ECD\u6709\u6D3B\u52A8\u4EFB\u52A1\uFF0C\u8BF7\u505C\u6B62\u540E\u518D\u79FB\u52A8\u3002",
  "move.unsupported": "\u6B64\u5BBF\u4E3B\u7F3A\u5C11\u53EF\u7528\u7684\u4F1A\u8BDD\u79FB\u52A8\u63A5\u53E3\uFF0C\u65E0\u6CD5\u5B89\u5168\u79FB\u52A8\u3002",
  "move.failed": "\u79FB\u52A8\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "move.unconfirmed": "\u672A\u6536\u5230\u79FB\u52A8\u7ED3\u679C\uFF0C\u8BF7\u5148\u6838\u5BF9\u4F1A\u8BDD\u6240\u5728\u7684\u5DE5\u4F5C\u533A\u3002",
  "move.cleanupPending": "\u4F1A\u8BDD\u5F52\u5C5E\u5C1A\u672A\u66F4\u65B0\u5B8C\u6210\u3002\u8BF7\u91CD\u65B0\u62D6\u653E\u4EE5\u91CD\u8BD5\u3002",
  "move.same": "\u4F1A\u8BDD\u5DF2\u5728\u8BE5\u5DE5\u4F5C\u533A\u3002",
  "move.targetMissing": "\u76EE\u6807\u5DE5\u4F5C\u533A\u5DF2\u4E0D\u5B58\u5728\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u83DC\u5355\u3002",
  "move.archivedNote": "\u5F52\u6863\u4E0E\u7F6E\u9876\u72B6\u6001\u4F1A\u4FDD\u7559\u3002",
  "chip.copy": "\u590D\u5236\u4F1A\u8BDD ID",
  "chip.copied": "\u5DF2\u590D\u5236",
  "chip.failed": "\u590D\u5236\u5931\u8D25",
  "chip.open": "\u4F1A\u8BDD\u6807\u8BC6\u4E0E\u4F4D\u7F6E",
  "chip.idRegion": "\u5B8C\u6574\u4F1A\u8BDD ID\uFF1A{id}\u3002\u4F7F\u7528\u5DE6\u53F3\u65B9\u5411\u952E\u6A2A\u5411\u67E5\u770B\u3002",
  "menu.copyCwd": "\u590D\u5236\u5DE5\u4F5C\u76EE\u5F55",
  "menu.copyBridge": "\u590D\u5236 /bridge \u5F15\u7528",
  "menu.cwdUnavailable": "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u6B64\u4F1A\u8BDD\u7684\u5DE5\u4F5C\u76EE\u5F55",
  "panel.title": "\u4F1A\u8BDD\u6807\u8BC6",
  "panel.id": "\u4F1A\u8BDD ID",
  "panel.cwd": "\u5DE5\u4F5C\u76EE\u5F55",
  "panel.cwdUnknown": "\uFF08\u672A\u77E5\uFF09",
  "panel.bridge": "\u5728\u5176\u4ED6\u4F1A\u8BDD\u91CC\u5F15\u7528",
  "panel.bridgeHint": "\u590D\u5236\u540E\u5728\u53E6\u4E00\u4E2A\u4F1A\u8BDD\u7684\u8F93\u5165\u6846\u91CC\u7C98\u8D34\uFF0C\u5373\u53EF\u7ED9\u5B83\u53D1\u6D88\u606F\u3002",
  "panel.copyField": "\u590D\u5236{field}",
  "panel.close": "\u5173\u95ED",
  "picker.choose": "\u9009\u62E9\u5DE5\u4F5C\u533A",
  "picker.back": "\u8FD4\u56DE",
  "picker.search": "\u641C\u7D22\u5DE5\u4F5C\u533A",
  "picker.noMatches": "\u6CA1\u6709\u5339\u914D\u7684\u5DE5\u4F5C\u533A",
  "picker.previous": "\u4E0A\u4E00\u9875",
  "picker.next": "\u4E0B\u4E00\u9875",
  "picker.addWorkspace": "\u6DFB\u52A0\u5DE5\u4F5C\u533A\u2026",
  "picker.scratchTitle": "\u4E0D\u5728\u5DE5\u4F5C\u533A",
  "picker.starting": "\u6B63\u5728\u521B\u5EFA\u4E34\u65F6\u76EE\u5F55\u2026",
  "picker.loading": "\u52A0\u8F7D\u4E2D\u2026",
  "picker.retry": "\u91CD\u65B0\u8BFB\u53D6\u5DE5\u4F5C\u533A",
  "picker.defaultWorkspace": "\u9ED8\u8BA4\u5DE5\u4F5C\u533A",
  "picker.cancel": "\u53D6\u6D88",
  "picker.errorTitle": "\u65E0\u6CD5\u5B8C\u6210",
  "picker.scratchHint": "\u4F7F\u7528\u540C\u4E00\u4E2A\u4E34\u65F6\u76EE\u5F55\u548C\u540D\u4E3A\u300C\u4E0D\u5728\u5DE5\u4F5C\u533A\u300D\u7684\u5DE5\u4F5C\u533A\uFF0C\u4FDD\u7559\u73B0\u6709\u9879\u76EE\u3002"
};
var en = {
  "delete.action": "Delete session\u2026",
  "delete.checkingAction": "Delete session (checking\u2026)",
  "delete.runningAction": "Delete session (running)",
  "delete.unavailableAction": "Delete session (unsupported by Host)",
  "delete.failedAction": "Delete session (check failed; reopen menu)",
  "delete.title": "Delete chat history?",
  "delete.description": "This permanently deletes this session\u2019s chat history and cannot be undone. Files in the workspace are kept.",
  "delete.confirm": "Delete permanently",
  "delete.pending": "Deleting\u2026",
  "delete.done": "Chat history deleted",
  "delete.notArchived": "This Host can only delete archived sessions. Archive it before deleting.",
  "delete.busy": "This session is running, has queued work, or is owned by another task. Finish that activity, then retry.",
  "delete.children": "This session has derived sessions. Handle those before deleting their parent.",
  "delete.unsupported": "This Host cannot safely delete chat history: it lacks a deletion path coordinating writer locks, derived sessions and indexes.",
  "delete.checking": "Checking this Host\u2019s deletion capability\u2026",
  "delete.checkFailed": "Could not check this Host\u2019s deletion capability. Reopen the menu to retry.",
  "delete.failed": "Deletion did not complete. Please retry.",
  "delete.unconfirmed": "Deletion could not be confirmed. Check whether the session is still there.",
  "delete.cleanupPending": "Deletion started, but related records still need cleanup. Retry; reloading the plugin also resumes cleanup.",
  "delete.notFound": "This session no longer exists.",
  "delete.running": "This session is running. Stop it before deleting.",
  "move.session": "Session",
  "move.pending": "Moving\u2026",
  "move.done": "Session moved",
  "move.busy": "This session is open or running in this app. Stop its activity before moving.",
  "move.active": "This session still has active work. Stop it before moving.",
  "move.unsupported": "This Host lacks a safe session move interface.",
  "move.failed": "The move did not complete. Please retry.",
  "move.unconfirmed": "Move result unavailable. Check the session\u2019s current workspace.",
  "move.cleanupPending": "Workspace update is incomplete. Drag the session again to retry.",
  "move.same": "The session is already in that workspace.",
  "move.targetMissing": "The target workspace no longer exists. Reopen the menu.",
  "move.archivedNote": "Archive and pin state are kept.",
  "chip.copy": "Copy session ID",
  "chip.copied": "Copied",
  "chip.failed": "Copy failed",
  "chip.open": "Session identity and location",
  "chip.idRegion": "Full session ID: {id}. Use the left and right arrow keys to scroll.",
  "menu.copyCwd": "Copy working directory",
  "menu.copyBridge": "Copy /bridge reference",
  "menu.cwdUnavailable": "This session\u2019s working directory is not available yet",
  "panel.title": "Session identity",
  "panel.id": "Session ID",
  "panel.cwd": "Working directory",
  "panel.cwdUnknown": "(unknown)",
  "panel.bridge": "Reference from another session",
  "panel.bridgeHint": "Paste this into another session's composer to message this one.",
  "panel.copyField": "Copy {field}",
  "panel.close": "Close",
  "picker.choose": "Choose workspace",
  "picker.back": "Back",
  "picker.search": "Search workspaces",
  "picker.noMatches": "No matching workspaces",
  "picker.previous": "Previous page",
  "picker.next": "Next page",
  "picker.addWorkspace": "Add workspace\u2026",
  "picker.scratchTitle": "Outside a workspace",
  "picker.starting": "Creating a temp folder\u2026",
  "picker.loading": "Loading\u2026",
  "picker.retry": "Reload workspaces",
  "picker.defaultWorkspace": "Default workspace",
  "picker.cancel": "Cancel",
  "picker.errorTitle": "Could not complete",
  "picker.scratchHint": 'Reuse one temporary folder and a workspace named "Outside a workspace", leaving existing projects unchanged.'
};
function translateBridgeText(t, key, params) {
  if (t !== void 0) return t(key, params);
  const pattern = en[key];
  if (params === void 0) return pattern;
  return pattern.replace(/\{(\w+)\}/g, (match, name) => params[name] === void 0 ? match : String(params[name]));
}

// src/client/scratch-picker-model.ts
var import_react = require("react");
var ADD_WORKSPACE = "::add-workspace";
var SCRATCH = "::scratch-session";
var RETRY = "::scratch-retry";
function messageOf(reason) {
  return reason instanceof Error ? reason.message : String(reason);
}
function useScratchPicker({
  open,
  onPick,
  onClose,
  useWorkspaces,
  createWorkspace,
  pickDirectory,
  findScratchWorkspace,
  startScratchSession,
  t
}) {
  const snapshot = useWorkspaces((state) => state);
  const workspaces = snapshot.items;
  const scratchTitle = translateBridgeText(t, "picker.scratchTitle");
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)(null);
  const [scratchWorkspaceId, setScratchWorkspaceId] = (0, import_react.useState)(null);
  const [lookingUpScratch, setLookingUpScratch] = (0, import_react.useState)(true);
  const [lookupFailed, setLookupFailed] = (0, import_react.useState)(false);
  const [lookupRevision, setLookupRevision] = (0, import_react.useState)(0);
  const workspaceIds = workspaces.map((workspace) => workspace.workspaceId).join("\0");
  (0, import_react.useEffect)(() => {
    if (!open) return;
    const controller = new AbortController();
    setLookingUpScratch(true);
    setLookupFailed(false);
    void findScratchWorkspace(controller.signal).then((id) => {
      if (!controller.signal.aborted) setScratchWorkspaceId(id);
    }).catch((reason) => {
      if (!controller.signal.aborted) {
        setScratchWorkspaceId((previous) => workspaces.some((workspace) => workspace.workspaceId === previous) ? previous : null);
        setLookupFailed(true);
        setError(messageOf(reason));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLookingUpScratch(false);
    });
    return () => {
      controller.abort();
    };
  }, [open, workspaceIds, findScratchWorkspace, lookupRevision]);
  const selectWorkspace = (choose) => {
    onClose();
    setBusy(true);
    void (async () => {
      try {
        await choose();
      } catch (reason) {
        setError(messageOf(reason));
      } finally {
        setBusy(false);
      }
    })();
  };
  const chooseDirectory = () => selectWorkspace(async () => {
    const path = await pickDirectory();
    if (path === null || path.length === 0) return;
    const workspace = await createWorkspace({ path });
    onPick(workspace.workspaceId);
  });
  const startScratch = () => selectWorkspace(async () => {
    const { workspaceId } = await startScratchSession(scratchTitle);
    setScratchWorkspaceId(workspaceId);
    onPick(workspaceId);
  });
  const handleSelect = (id) => {
    if (id === RETRY) {
      setError(null);
      setLookupRevision((previous) => previous + 1);
      return;
    }
    if (id === ADD_WORKSPACE) {
      chooseDirectory();
      return;
    }
    if (id === SCRATCH || id === scratchWorkspaceId) {
      startScratch();
      return;
    }
    onPick(id);
  };
  const scratch = workspaces.find((workspace) => workspace.workspaceId === scratchWorkspaceId);
  const canListWorkspaces = !lookingUpScratch && !lookupFailed || scratch !== void 0;
  return {
    snapshot,
    workspaces,
    scratch,
    scratchTitle,
    scratchWorkspaceId,
    canListWorkspaces,
    busy,
    error,
    lookingUpScratch,
    lookupFailed,
    handleSelect,
    closeModal: () => {
      setError(null);
    }
  };
}

// src/client/ScratchWorkspacePicker.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function navigate(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
  const rows = [...event.currentTarget.querySelectorAll("button:enabled")];
  const current = rows.indexOf(event.target);
  if (current < 0) return;
  const last = rows.length - 1;
  const index = {
    ArrowDown: current === last ? 0 : current + 1,
    ArrowUp: current === 0 ? last : current - 1,
    Home: 0,
    End: last
  }[event.key];
  if (typeof index !== "number") return;
  event.preventDefault();
  rows[index]?.focus();
}
function WorkspacePage({ selectedId, onClose, t, state }) {
  const {
    snapshot,
    workspaces,
    scratch,
    scratchTitle,
    scratchWorkspaceId,
    canListWorkspaces,
    busy,
    lookingUpScratch,
    lookupFailed,
    handleSelect
  } = state;
  const list = (0, import_react2.useRef)(null);
  const [query, setQuery] = (0, import_react2.useState)("");
  const [page, setPage] = (0, import_react2.useState)();
  const projects = canListWorkspaces ? workspaces.filter((w) => w.workspaceId !== scratchWorkspaceId) : [];
  const searchable = projects.length > 12;
  const term = searchable ? query.trim().toLocaleLowerCase() : "";
  const matches = term ? projects.filter((w) => w.title.toLocaleLowerCase().includes(term)) : projects;
  const size = 5;
  const pages = Math.ceil(matches.length / size);
  const selectedPage = Math.max(0, Math.floor(matches.findIndex((w) => w.workspaceId === selectedId) / size));
  const current = Math.max(0, Math.min(page ?? selectedPage, pages - 1));
  const title = translateBridgeText(t, "picker.choose");
  function row(id, label, icon, disabled = false) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        type: "button",
        className: "dsh-sbp-row",
        "data-id": id,
        disabled: busy || disabled,
        "aria-current": selectedId === id ? "true" : void 0,
        title: label,
        onClick: () => handleSelect(id),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-sbp-icon", "aria-hidden": "true", children: icon }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-sbp-label", children: label }),
          selectedId === id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-sbp-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCheckOutlineRegular, { size: 16 }) })
        ]
      },
      id
    );
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Modal, { headless: true, backdropBlur: false, open: true, title, onClose, className: "dsh-sbp-dialog", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-sbp-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        className: "dsh-sbp-back",
        type: "button",
        "data-modal-autofocus": true,
        onClick: onClose,
        onKeyDown: (event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          const rows = list.current?.querySelectorAll("button:enabled");
          if (!rows?.length) return;
          event.preventDefault();
          rows[event.key === "ArrowUp" ? rows.length - 1 : 0]?.focus();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconChevronLeftOutlineRegular, { size: 16 }),
          translateBridgeText(t, "picker.back")
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: title }),
    searchable && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        className: "dsh-sbp-search",
        type: "text",
        value: query,
        "aria-label": translateBridgeText(t, "picker.search"),
        placeholder: translateBridgeText(t, "picker.search"),
        onChange: (event) => {
          setQuery(event.currentTarget.value);
          setPage(0);
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", { "aria-label": title, ref: list, onKeyDown: navigate, className: "dsh-sbp-group", children: [
      matches.slice(current * size, (current + 1) * size).map((workspace) => row(workspace.workspaceId, workspace.title, /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconFolderCloseRegular, { size: 16 }))),
      term && !matches.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-sbp-status", role: "status", children: translateBridgeText(t, "picker.noMatches") }),
      lookupFailed && row(RETRY, translateBridgeText(t, "picker.retry"), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconFolderCloseRegular, { size: 16 }), lookingUpScratch),
      row(ADD_WORKSPACE, translateBridgeText(t, "picker.addWorkspace"), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 16 })),
      row(
        scratch?.workspaceId ?? SCRATCH,
        scratch?.title ?? (busy ? translateBridgeText(t, "picker.starting") : scratchTitle),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSparkleRegular, { size: 16 }),
        scratch === void 0 && (lookingUpScratch || lookupFailed)
      )
    ] }),
    pages > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-sbp-pages", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: current === 0, onClick: () => setPage(current - 1), children: translateBridgeText(t, "picker.previous") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { "aria-live": "polite", children: [
        current + 1,
        " / ",
        pages
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: current === pages - 1, onClick: () => setPage(current + 1), children: translateBridgeText(t, "picker.next") })
    ] }),
    (snapshot.phase === "pending" || lookingUpScratch) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-sbp-status", role: "status", children: translateBridgeText(t, "picker.loading") }),
    !workspaces.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-sbp-hint", role: "note", children: translateBridgeText(t, "picker.scratchHint") })
  ] }) });
}
function ScratchWorkspacePicker(props) {
  const { open, anchorRef, selectedId, onClose, t } = props;
  const state = useScratchPicker(props);
  const { error, closeModal } = state;
  (0, import_react2.useLayoutEffect)(() => {
    const trigger = anchorRef?.current;
    if (!trigger || trigger.getAttribute("aria-haspopup") !== "menu") return;
    trigger.setAttribute("aria-haspopup", "dialog");
    return () => {
      if (trigger.getAttribute("aria-haspopup") === "dialog") trigger.setAttribute("aria-haspopup", "menu");
    };
  }, [anchorRef]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WorkspacePage, { state, selectedId, onClose, t }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      import_dsh_client_ui_primitives.Modal,
      {
        open: error !== null,
        backdropBlur: false,
        className: "dsh-sbp-notice",
        onClose: closeModal,
        closeLabel: translateBridgeText(t, "panel.close"),
        title: translateBridgeText(t, "picker.errorTitle"),
        footer: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: closeModal, children: translateBridgeText(t, "picker.cancel") }),
        children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { role: "alert", children: error })
      }
    )
  ] });
}

// src/scratch-wire.ts
var SCRATCH_PATH = "/api/session-bridge/ensure-workspace";
function scratchWorkspace(value) {
  if (typeof value !== "object" || value === null || !("workspaceId" in value) || !("path" in value) || !("title" in value) || typeof value.workspaceId !== "string" || value.workspaceId.length === 0 || typeof value.path !== "string" || value.path.length === 0 || typeof value.title !== "string" || value.title.length === 0) {
    throw new TypeError("session-bridge returned an invalid workspace");
  }
  return { workspaceId: value.workspaceId, path: value.path, title: value.title };
}

// src/client/scratch-picker-injection.ts
function scratchPickerInjected(ctx) {
  return {
    createWorkspace: (input) => ctx.workspaces.create(input),
    pickDirectory: () => ctx.uiWorkspace.pickDirectory(),
    findScratchWorkspace: async (signal) => {
      const response = await fetch(SCRATCH_PATH.slice(1), { credentials: "same-origin", cache: "no-store", signal });
      if (!response.ok) throw new Error(`scratch lookup failed: HTTP ${response.status}`);
      const result = await response.json();
      if (!result.ok) throw new Error(result.error.message);
      return result.value === null ? null : scratchWorkspace(result.value).workspaceId;
    },
    startScratchSession: async (title) => {
      const response = await fetch(SCRATCH_PATH.slice(1), {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title })
      });
      if (!response.ok) throw new Error(`scratch request failed: HTTP ${response.status}`);
      const result = await response.json();
      if (!result.ok) throw new Error(result.error.message);
      const workspace = scratchWorkspace(result.value);
      return await ctx.workspaces.create({ path: workspace.path });
    }
  };
}

// src/client/scratch-placement.ts
function trackScratchPlacement(workspaces, find, register) {
  let generation;
  let release;
  let registered = null;
  let previous;
  const place = (id) => {
    if (registered === id) return;
    release?.();
    release = void 0;
    registered = id;
    if (id !== null) release = register(id);
  };
  const refresh = () => {
    const snapshot = workspaces.getSnapshot();
    const ids = snapshot.items.map((item) => item.workspaceId);
    const key = JSON.stringify([ids, snapshot.phase, snapshot.state]);
    if (key === previous) return;
    previous = key;
    generation?.abort();
    const controller = new AbortController();
    generation = controller;
    if (registered !== null && !ids.includes(registered)) place(null);
    void find(controller.signal).then((id) => {
      if (!controller.signal.aborted) place(id !== null && ids.includes(id) ? id : null);
    }).catch((reason) => {
      if (!controller.signal.aborted) console.warn("session-bridge: scratch placement lookup failed", reason);
    });
  };
  const unsubscribe = workspaces.subscribe(refresh);
  refresh();
  return () => {
    generation?.abort();
    unsubscribe();
    place(null);
  };
}

// src/client/action-state.ts
function createActionState(initial) {
  const listeners = /* @__PURE__ */ new Set();
  let state = initial;
  let disposed = false;
  return {
    getSnapshot: () => state,
    isDisposed: () => disposed,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish(next) {
      if (disposed) return;
      state = next;
      for (const listener of listeners) listener();
    },
    dispose() {
      disposed = true;
      listeners.clear();
      state = initial;
    }
  };
}

// src/client/session-menu.tsx
var import_react3 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/clipboard.ts
var SHORT_HEAD = 8;
var SHORT_TAIL = 4;
function shortenSessionId(sessionId) {
  const body = sessionId.startsWith("session-") ? sessionId.slice("session-".length) : sessionId;
  if (body.length <= SHORT_HEAD + SHORT_TAIL + 1) return body;
  return `${body.slice(0, SHORT_HEAD)}\u2026${body.slice(-SHORT_TAIL)}`;
}
function copyPayload(key, sessionId, cwd) {
  switch (key) {
    case "id":
      return { key, text: sessionId };
    case "cwd":
      return cwd === void 0 || cwd.length === 0 ? void 0 : { key, text: cwd };
    case "bridge":
      return { key, text: `/bridge ${sessionId} ` };
  }
}
async function writeClipboard(text, host = globalThis) {
  const clipboard = host.navigator?.clipboard;
  if (clipboard !== void 0) {
    try {
      await clipboard.writeText(text);
      return "copied";
    } catch {
    }
  }
  const doc = host.document;
  if (doc === void 0 || typeof doc.execCommand !== "function") return "failed";
  try {
    const scratch = doc.createElement("textarea");
    scratch.value = text;
    scratch.setAttribute("readonly", "");
    scratch.style.position = "fixed";
    scratch.style.top = "0";
    scratch.style.left = "0";
    scratch.style.opacity = "0";
    scratch.style.pointerEvents = "none";
    doc.body.appendChild(scratch);
    scratch.select();
    const ok = doc.execCommand("copy");
    scratch.remove();
    return ok ? "copied" : "failed";
  } catch {
    return "failed";
  }
}

// src/client/session-menu.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
async function currentDirectory(sessions, sessionId, remote) {
  const row = sessions.list.getSnapshot().byId[sessionId];
  if (typeof remote?.projections !== "function") return row?.projectionValues?.workingDirectory || row?.cwd;
  const result = await remote.projections({ sessionId }, AbortSignal.timeout(1e4));
  if (!result.ok || result.value?.kind !== "sequenced") return void 0;
  return result.value.values.workingDirectory || row?.cwd;
}
function createSessionCopyActions(sessions, write = writeClipboard, getRemote) {
  const { getSnapshot, subscribe, publish, dispose, isDisposed } = createActionState(null);
  let sequence = 0;
  return {
    getSnapshot,
    subscribe,
    dismiss: () => {
      publish(null);
    },
    dispose,
    async copy(kind, sessionId) {
      if (isDisposed()) return;
      const request = ++sequence;
      let cwd;
      if (kind === "cwd") {
        try {
          cwd = await currentDirectory(sessions, sessionId, getRemote?.());
        } catch {
        }
        if (isDisposed() || request !== sequence) return;
      }
      const payload = copyPayload(kind, sessionId, cwd);
      if (payload === void 0) {
        publish({ sequence: request, key: "menu.cwdUnavailable", success: false });
        return;
      }
      const success = await write(payload.text).then((outcome) => outcome === "copied", () => false);
      if (request === sequence) publish({ sequence: request, key: success ? "chip.copied" : "chip.failed", success });
    }
  };
}
function SessionCopyMenuSeparator() {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dsh-sb-menuSeparator", role: "separator" });
}
function SessionCopyMenuItem({ sessionId, kind, copyReference, useMenuOpenState, t }) {
  const [, setMenuOpen] = useMenuOpenState();
  const key = { id: "chip.copy", cwd: "menu.copyCwd", bridge: "menu.copyBridge" }[kind];
  const Icon = { id: import_dsh_client_ui_primitives2.IconCopyOutlineRegular, cwd: import_dsh_client_ui_primitives2.IconFolderCloseRegular, bridge: import_dsh_client_ui_primitives2.IconLinkOutlineRegular }[kind];
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.MenuItemButton, { icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Icon, { size: 16, className: "dsh-sb-actionIcon" }), onSelect: () => {
    void copyReference(kind, sessionId);
    setMenuOpen(false);
  }, children: t === void 0 ? en[key] : t(key) });
}
function SessionCopyNotice({ copyActions, t }) {
  const notice = (0, import_react3.useSyncExternalStore)(copyActions.subscribe, copyActions.getSnapshot);
  if (notice === null) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    import_dsh_client_ui_primitives2.Toast,
    {
      text: t === void 0 ? en[notice.key] : t(notice.key),
      tone: notice.success ? "success" : void 0,
      onDone: copyActions.dismiss
    },
    notice.sequence
  );
}

// src/client/session-context-menu.ts
var import_react4 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/session-delete-wire.ts
var SESSION_DELETE_PATH = "/api/session-bridge/delete-session";

// src/client/delete-capability.ts
async function readSessionDeleteCapability(signal, send = fetch) {
  const response = await send(SESSION_DELETE_PATH.slice(1), {
    credentials: "same-origin",
    cache: "no-store",
    signal
  });
  if (response.status === 501) return "unsupported";
  if (!response.ok) return "error";
  const result = await response.json();
  if (result === null || typeof result !== "object" || !("supported" in result)) return "error";
  return result.supported === true ? "supported" : result.supported === false ? "unsupported" : "error";
}
function watchSessionDeleteCapability(publish) {
  const controller = new AbortController();
  const deliver = (status) => {
    if (!controller.signal.aborted) publish(status);
  };
  const timeout = setTimeout(() => {
    deliver("error");
    controller.abort();
  }, 1e4);
  void readSessionDeleteCapability(controller.signal).then(deliver, () => {
    deliver("error");
  }).finally(() => {
    clearTimeout(timeout);
  });
  return () => {
    clearTimeout(timeout);
    controller.abort();
  };
}

// src/client/session-context-menu.ts
function deletionCapability() {
  const listeners = /* @__PURE__ */ new Set();
  let status = "checking";
  let stop;
  return {
    getSnapshot: () => status,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        status = "checking";
        stop = watchSessionDeleteCapability((value) => {
          status = value;
          for (const notify of listeners) notify();
        });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop?.();
      };
    }
  };
}
function registerSessionContextMenu(ctx, copy, deletion) {
  const menus = ctx.get?.("contextMenus");
  if (typeof menus?.register !== "function" || typeof ctx.locale.bind !== "function") return false;
  const t = ctx.locale.bind(NS);
  const capability = deletionCapability();
  const observed = [capability];
  if (ctx.sessions.list.subscribe) observed.push({
    getSnapshot: () => ctx.sessions.list.getSnapshot(),
    subscribe: ctx.sessions.list.subscribe.bind(ctx.sessions.list)
  });
  const localeSources = ctx.locale.subscribe ? [{
    getSnapshot: () => void 0,
    subscribe: ctx.locale.subscribe.bind(ctx.locale)
  }] : [];
  ctx.slots.inject("contextMenu.icon", () => {
    for (const [key, Icon] of Object.entries({
      "sessionBridge.cwd": import_dsh_client_ui_primitives3.IconFolderCloseRegular,
      "sessionBridge.bridge": import_dsh_client_ui_primitives3.IconLinkOutlineRegular,
      "sessionBridge.delete": import_dsh_client_ui_primitives3.IconTrashOutlineRegular
    })) ctx.slots.register({ name: "contextMenu.icon", key }, () => (0, import_react4.createElement)(Icon, { size: 16, className: "dsh-sb-actionIcon" }));
  });
  ctx.effect(() => menus.register({
    id: "sessionBridge.copy",
    target: "session",
    order: 510,
    observe: () => localeSources,
    resolve: ({ sessionId }) => [
      { id: "cwd", label: t("menu.copyCwd"), icon: { key: "sessionBridge.cwd" }, run: () => copy.copy("cwd", sessionId) },
      { id: "bridge", label: t("menu.copyBridge"), icon: { key: "sessionBridge.bridge" }, run: () => copy.copy("bridge", sessionId) }
    ]
  }), "session-bridge: native copy menu");
  ctx.effect(() => menus.register({
    id: "sessionBridge.delete",
    target: "session",
    order: 700,
    observe: () => [...observed, ...localeSources],
    resolve: ({ sessionId }) => {
      const status = capability.getSnapshot();
      const running = ctx.sessions.list.getSnapshot().byId[sessionId]?.running === true;
      const disabled = running || status !== "supported";
      const key = running ? "delete.runningAction" : status === "checking" ? "delete.checkingAction" : status === "unsupported" ? "delete.unavailableAction" : status === "error" ? "delete.failedAction" : "delete.action";
      return [{
        id: "delete",
        label: t(key),
        icon: { key: "sessionBridge.delete" },
        danger: true,
        separatorBefore: true,
        afterContent: true,
        disabled,
        run: () => {
          if (!disabled) deletion.request(sessionId);
        }
      }];
    }
  }), "session-bridge: native delete menu");
  return true;
}

// src/client/session-delete.tsx
var import_react5 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime3 = require("react/jsx-runtime");
var DELETE_REPLY_TIMEOUT_MS = 2e4;
function createSessionDeleteActions(send = fetch, onDeleted) {
  const { getSnapshot, subscribe, publish, dispose, isDisposed } = createActionState(null);
  return {
    getSnapshot,
    subscribe,
    request(sessionId) {
      if (isDisposed() || getSnapshot()?.pending || sessionId.length === 0) return;
      publish({ sessionId, pending: false, done: false });
    },
    dismiss() {
      if (getSnapshot()?.pending !== true) publish(null);
    },
    dispose,
    async confirm() {
      const state = getSnapshot();
      if (isDisposed() || state === null || state.pending || state.done || state.error !== void 0) return;
      const { sessionId } = state;
      publish({ sessionId, pending: true, done: false });
      try {
        const response = await send(SESSION_DELETE_PATH.slice(1), {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, confirmed: true }),
          signal: AbortSignal.timeout(DELETE_REPLY_TIMEOUT_MS)
        });
        if (response.status === 501) {
          publish({ sessionId, pending: false, done: false, error: "delete.unsupported" });
          return;
        }
        const result = await response.json();
        if (!response.ok || result.ok !== true || result.value?.sessionId !== sessionId) {
          const key = (result.error?.code === "session/delete-not-archived" ? "delete.notArchived" : {
            "session/delete-unsupported": "delete.unsupported",
            "session/delete-active": "delete.busy",
            "session/delete-owned": "delete.busy",
            "session/delete-busy": "delete.busy",
            "session/delete-has-children": "delete.children",
            "session/delete-not-found": "delete.notFound",
            "session/delete-cleanup-pending": "delete.cleanupPending"
          }[result.error?.code ?? ""]) ?? "delete.failed";
          publish({ sessionId, pending: false, done: false, error: key });
          return;
        }
        publish({ sessionId, pending: false, done: true });
        if (!isDisposed()) {
          try {
            onDeleted?.(sessionId);
          } catch {
          }
        }
      } catch {
        publish({ sessionId, pending: false, done: false, error: "delete.unconfirmed" });
      }
    }
  };
}
function SessionDeleteMenuItem({ sessionId, sessions, deleteActions, useMenuOpenState, t }) {
  const [menuOpen, setMenuOpen] = useMenuOpenState();
  const [capability, setCapability] = (0, import_react5.useState)({ sessionId, status: "checking" });
  (0, import_react5.useEffect)(() => {
    setCapability({ sessionId, status: "checking" });
    if (!menuOpen) return;
    return watchSessionDeleteCapability((status2) => {
      setCapability({ sessionId, status: status2 });
    });
  }, [menuOpen, sessionId]);
  const status = capability.sessionId === sessionId ? capability.status : "checking";
  const running = sessions.list.getSnapshot().byId[sessionId]?.running === true;
  const tr = t ?? ((key) => en[key]);
  const supported = status === "supported";
  const reason = running ? "delete.running" : status === "unsupported" ? "delete.unsupported" : status === "error" ? "delete.checkFailed" : "delete.checking";
  const blocked = running || !supported;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.MenuItemButton, { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.IconTrashOutlineRegular, { size: 16, className: "dsh-sb-actionIcon" }), danger: true, separatorBefore: true, disabled: blocked, onSelect: () => {
      setMenuOpen(false);
      deleteActions.request(sessionId);
    }, children: tr("delete.action") }),
    blocked && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsh-sb-deleteHint", role: "note", children: tr(reason) })
  ] });
}
function SessionDeleteDialog({ deleteActions, t }) {
  const state = (0, import_react5.useSyncExternalStore)(deleteActions.subscribe, deleteActions.getSnapshot);
  const tr = t ?? ((key) => en[key]);
  if (state === null) return null;
  if (state.pending) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.Toast, { text: tr("delete.pending"), holdMs: DELETE_REPLY_TIMEOUT_MS, onDone: deleteActions.dismiss }, "pending");
  }
  if (state.done) return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.Toast, { text: tr("delete.done"), tone: "success", onDone: deleteActions.dismiss }, "done");
  if (state.error !== void 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.Toast, { text: tr(state.error), holdMs: 8e3, onDone: deleteActions.dismiss }, "error");
  }
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
    import_dsh_client_ui_primitives4.Modal,
    {
      open: true,
      backdropBlur: false,
      className: "dsh-sbp-notice",
      title: tr("delete.title"),
      closeLabel: tr("panel.close"),
      description: tr("delete.description"),
      onClose: deleteActions.dismiss,
      footer: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.Button, { variant: "outline", "data-modal-autofocus": true, onClick: deleteActions.dismiss, children: tr("picker.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives4.Button, { variant: "primary", onClick: () => {
          void deleteActions.confirm();
        }, children: tr("delete.confirm") })
      ] }),
      children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("code", { className: "dsh-sb-deleteSessionId", children: state.sessionId })
    }
  );
}

// src/client/session-move.tsx
var import_react6 = require("react");
var import_dsh_client_ui_primitives5 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/session-move-wire.ts
var SESSION_MOVE_PATH = "/api/session-bridge/move-session";

// src/client/session-move.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
var MOVE_REPLY_TIMEOUT_MS = 2e4;
function moveErrorKey(code) {
  return {
    "session/move-unsupported": "move.unsupported",
    "session/move-active": "move.active",
    "session/move-busy": "move.busy",
    "session/move-cleanup-pending": "move.cleanupPending",
    "session/move-same-workspace": "move.same",
    "session/move-target-missing": "move.targetMissing",
    "session/move-not-found": "move.failed"
  }[code ?? ""] ?? "move.failed";
}
function createSessionMoveActions(send = fetch, onMoved) {
  const { getSnapshot, subscribe, publish, dispose, isDisposed } = createActionState(null);
  let activeRequest;
  return {
    getSnapshot,
    subscribe,
    dismiss() {
      if (getSnapshot()?.phase !== "pending") publish(null);
    },
    dispose() {
      dispose();
      activeRequest?.abort();
    },
    async moveTo(sessionId, targetWorkspaceId) {
      if (isDisposed() || getSnapshot()?.phase === "pending" || sessionId.length === 0 || targetWorkspaceId.length === 0) return;
      const request = new AbortController();
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(MOVE_REPLY_TIMEOUT_MS)]);
      activeRequest = request;
      publish({ sessionId, targetWorkspaceId, phase: "pending" });
      try {
        const response = await send(SESSION_MOVE_PATH.slice(1), {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, targetWorkspaceId, confirmed: true }),
          signal
        });
        signal.throwIfAborted();
        if (response.status === 501) {
          publish({ sessionId, targetWorkspaceId, phase: "error", error: "move.unsupported" });
          return;
        }
        const result = await response.json();
        signal.throwIfAborted();
        if (!response.ok || result.ok !== true || result.value?.sessionId !== sessionId || result.value.targetWorkspaceId !== targetWorkspaceId) {
          publish({ sessionId, targetWorkspaceId, phase: "error", error: moveErrorKey(result.error?.code) });
          return;
        }
        publish({ sessionId, targetWorkspaceId, phase: "done" });
        if (!isDisposed()) {
          try {
            onMoved?.();
          } catch {
          }
        }
      } catch {
        publish({ sessionId, targetWorkspaceId, phase: "error", error: "move.unconfirmed" });
      } finally {
        if (activeRequest === request) activeRequest = void 0;
      }
    }
  };
}
function SessionMoveToast({ moveActions, t }) {
  const state = (0, import_react6.useSyncExternalStore)(moveActions.subscribe, moveActions.getSnapshot);
  const tr = t ?? ((key2) => en[key2]);
  if (state === null) return null;
  const key = `${state.phase}-${state.sessionId}-${state.targetWorkspaceId}`;
  if (state.phase === "pending") {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives5.Toast, { text: tr("move.pending"), holdMs: MOVE_REPLY_TIMEOUT_MS, onDone: () => {
    } }, key);
  }
  if (state.phase === "done") {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives5.Toast, { text: tr("move.done"), tone: "success", onDone: moveActions.dismiss }, key);
  }
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives5.Toast, { text: tr(state.error ?? "move.failed"), holdMs: 6e3, onDone: moveActions.dismiss }, key);
}

// src/client/session-drag.ts
var SESSION_ROW = '[data-row-key^="session:"]';
var WORKSPACE_ROW = '[data-row-key^="workspace:"]';
var DROP_CLASS = "dsh-sb-drop-target";
function rowKey(element, prefix) {
  const key = element?.closest(`[data-row-key^="${prefix}"]`)?.getAttribute("data-row-key");
  return key?.startsWith(prefix) === true ? key.slice(prefix.length) : void 0;
}
function installSessionDrag(actions, workspaces) {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return () => {
  };
  let dragged = null;
  let highlighted = null;
  const items = () => workspaces.getSnapshot().items;
  const clearHighlight = () => {
    highlighted?.classList.remove(DROP_CLASS);
    highlighted = null;
  };
  const target = (event) => {
    const element = event.target instanceof Element ? event.target : null;
    const workspaceRow = element?.closest(WORKSPACE_ROW);
    if (workspaceRow !== null) {
      const id = rowKey(workspaceRow, "workspace:");
      if (id !== void 0 && items().some((workspace) => workspace.workspaceId === id)) {
        return { id, row: workspaceRow, kind: "workspace" };
      }
    }
    const sessionRow = element?.closest(SESSION_ROW);
    const sessionId = rowKey(sessionRow, "session:");
    const owner = sessionId === void 0 ? void 0 : items().find((w) => w.sessionIds?.includes(sessionId));
    return sessionRow !== null && owner !== void 0 ? { id: owner.workspaceId, row: sessionRow, kind: "session" } : void 0;
  };
  const resetNativeHover = (active, event) => {
    const transfer = event.dataTransfer;
    if (transfer === null || !active.element.isConnected) return;
    const rect = active.element.getBoundingClientRect();
    const synthetic = active.element.ownerDocument.createEvent("Event");
    synthetic.initEvent("dragover", true, true);
    Object.defineProperty(synthetic, "dataTransfer", { value: transfer });
    Object.defineProperty(synthetic, "clientY", { value: rect.top + 1 });
    Object.defineProperty(synthetic, "clientX", { value: rect.left + 1 });
    active.element.dispatchEvent(synthetic);
  };
  const onDragStart = (event) => {
    const element = event.target instanceof Element ? event.target : null;
    const sessionId = rowKey(element, "session:");
    const row = element?.closest(SESSION_ROW);
    if (sessionId === void 0 || row === null) return;
    const sourceWorkspaceId = items().find((workspace) => workspace.sessionIds?.includes(sessionId))?.workspaceId;
    dragged = { sessionId, sourceWorkspaceId, element: row };
  };
  const onDragOver = (event) => {
    if (dragged === null) return;
    const found = target(event);
    if (found === void 0 || found.id === dragged.sourceWorkspaceId) {
      clearHighlight();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const transfer = event.dataTransfer;
    if (transfer !== null) transfer.dropEffect = "move";
    if (highlighted !== found.row) {
      clearHighlight();
      highlighted = found.row;
      highlighted.classList.add(DROP_CLASS);
    }
  };
  const onDrop = (event) => {
    if (dragged === null) return;
    const found = target(event);
    const active = dragged;
    dragged = null;
    clearHighlight();
    if (found === void 0) return;
    if (found.id === active.sourceWorkspaceId) {
      if (found.kind === "workspace") resetNativeHover(active, event);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    resetNativeHover(active, event);
    void actions.moveTo(active.sessionId, found.id);
  };
  const onDragEnd = () => {
    dragged = null;
    clearHighlight();
  };
  document.addEventListener("dragstart", onDragStart, true);
  document.addEventListener("dragover", onDragOver, true);
  document.addEventListener("drop", onDrop, true);
  document.addEventListener("dragend", onDragEnd, true);
  return () => {
    document.removeEventListener("dragstart", onDragStart, true);
    document.removeEventListener("dragover", onDragOver, true);
    document.removeEventListener("drop", onDrop, true);
    document.removeEventListener("dragend", onDragEnd, true);
    onDragEnd();
  };
}

// src/client/sidebar.tsx
function createSidebarActions(ctx) {
  const copyActions = createSessionCopyActions(ctx.sessions, void 0, () => ctx.get?.("remote.session"));
  const refreshSessions = () => {
    try {
      ctx.sessions.refresh?.();
    } catch {
    }
  };
  const deleteActions = createSessionDeleteActions(fetch, (sessionId) => {
    const navigation = ctx.uiWorkspace;
    try {
      if (navigation.mainReference?.sessionId === sessionId && navigation.selection?.getSnapshot().sessionId === sessionId) navigation.clearMain?.();
    } finally {
      refreshSessions();
    }
  });
  const moveActions = createSessionMoveActions(fetch, refreshSessions);
  ctx.effect(() => installSessionDrag(moveActions, ctx.workspaces.list), "session-bridge: workspace drag move");
  ctx.effect(() => () => {
    deleteActions.dispose();
    moveActions.dispose();
  }, "session-bridge: deletion and drag move");
  ctx.effect(() => () => {
    copyActions.dispose();
  }, "session-bridge: sidebar actions");
  return { copyActions, deleteActions, moveActions };
}
function mountSidebar(ctx, actions) {
  const { copyActions, deleteActions, moveActions } = actions;
  if (!registerSessionContextMenu(ctx, copyActions, deleteActions)) {
    const menu = "sidebar.workspaces.session.menu.item";
    ctx.slots.inject(menu, () => ctx.slots.register({
      name: menu,
      id: "dsh-session-bridge.information-separator",
      order: 440
    }, SessionCopyMenuSeparator));
    for (const [index, kind] of ["id", "cwd", "bridge"].entries()) {
      ctx.slots.inject(menu, () => ctx.slots.register({
        name: menu,
        order: 500 + index * 10,
        locale: NS,
        // Share the native cell. Its default priority (0) wins while mounted.
        ...kind === "id" ? { id: "session-id", priority: 1 } : { id: `dsh-session-bridge.copy-${kind}` },
        inject: () => ({ kind, copyReference: copyActions.copy })
      }, SessionCopyMenuItem));
    }
    ctx.slots.inject(menu, () => ctx.slots.register({
      name: menu,
      id: "dsh-session-bridge.delete",
      order: 600,
      locale: NS,
      inject: () => ({ sessions: ctx.sessions, deleteActions })
    }, SessionDeleteMenuItem));
  }
  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "dsh-session-bridge.delete-dialog",
    locale: NS,
    inject: () => ({ deleteActions })
  }, SessionDeleteDialog));
  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "dsh-session-bridge.move-toast",
    locale: NS,
    inject: () => ({ moveActions })
  }, SessionMoveToast));
  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "dsh-session-bridge.copy-notice",
    locale: NS,
    inject: () => ({ copyActions })
  }, SessionCopyNotice));
}

// src/client/styles.ts
var STYLE_ID = "dsh-session-bridge-styles";
var STYLES = `
:where(button[role=menuitem]:has(.dsh-sb-actionIcon), .dsh-sbp-dialog, .dsh-sbp-notice, .dsh-sb-menuSeparator, .dsh-sb-deleteHint,
       .dsh-sb-deleteSessionId, .dsh-sbc-root, .dsh-sbc-panel, .dsh-sb-drop-target) {
  --sz-16: 16px; --sz-24: 24px; --sz-32: 32px; --sz-40: 40px;
  --sp-0: 0px; --sp-4: 4px; --sp-8: 8px; --sp-12: 12px;
  --sp-16: 16px; --sp-24: 24px; --sp-32: 32px;
  --r-dialog: 24px; --r-nav: max(0px, calc(var(--r-dialog) - var(--sp-12)));
  --r-group: 16px; --r-group-row: max(0px, calc(var(--r-group) - var(--sp-4)));
  --r-ctl: 8px; --lh-label: 24px;
  --ico-first-label: calc((var(--lh-label) - var(--sz-16)) / 2);
}
.dsh-sbp-dialog[role=dialog], .dsh-sbp-notice[role=dialog] {
  --dsw-elevation-prominent: none;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-dialog);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
}
.dsh-sbp-notice[role=dialog] button { height: var(--sz-32); border-radius: var(--r-ctl); }
.dsh-sbp-notice [role=alert] { overflow-wrap: anywhere; }
.dsh-sbp-dialog[role=dialog] {
  padding: var(--sp-24); width: min(440px, 100%); min-width: 0;
}
.dsh-sbp-page {
  display: flex; flex-direction: column; gap: var(--sp-12);
  text-align: start; min-inline-size: 0; font: inherit;
}
.dsh-sbp-page h2 { margin: 0; color: inherit; font-size: 20px; font-weight: 600; line-height: 32px; }
.dsh-sbp-page button, .dsh-sbp-search, .dsh-sbc-chip, .dsh-sbc-caret, .dsh-sbc-rowCopy {
  display: inline-flex; align-items: center; justify-content: center;
  box-sizing: border-box; min-width: 0; height: var(--sz-32); gap: var(--sp-8);
  margin: 0; padding: 0 var(--sp-12); border: 0; border-radius: var(--r-ctl);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 13px; line-height: 20px; text-align: center; cursor: pointer;
}
.dsh-sbp-page button:hover:enabled, .dsh-sbc-chip:hover, .dsh-sbc-caret:hover, .dsh-sbc-rowCopy:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}
.dsh-sbp-page button:active:enabled { background: var(--dsw-alias-interactive-bg-active); }
.dsh-sbp-page button:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }
.dsh-sbp-page :is(button, input):focus-visible, .dsh-sbc-root :focus-visible, .dsh-sbc-rowCopy:focus-visible {
  outline: 2px solid var(--dsw-alias-link); outline-offset: 0;
}
.dsh-sbp-page .dsh-sbp-back { align-self: flex-start; padding: 0; gap: var(--sp-4); }
.dsh-sbp-search { cursor: text; width: 100%; background: var(--dsw-alias-bg-module-platform); color: inherit; }
.dsh-sbp-search::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsh-sbp-group {
  display: flex; flex-direction: column; padding: var(--sp-4);
  background: var(--dsw-alias-bg-module-platform);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-group);
}
.dsh-sbp-page .dsh-sbp-row {
  position: relative; align-items: flex-start; justify-content: flex-start; text-align: start;
  border-radius: var(--r-group-row); height: var(--sz-40); padding: var(--sp-8) var(--sp-12);
  color: var(--dsw-alias-label-primary); font-size: 14px; line-height: var(--lh-label); font-weight: 500;
}
.dsh-sbp-row + .dsh-sbp-row::before {
  content: ""; position: absolute; top: 0; inset-inline: var(--sp-12);
  height: 1px; background: var(--dsw-alias-border-l2);
}
.dsh-sbp-row[aria-current=true] { background: var(--dsw-alias-bg-layer-1); }
.dsh-sbp-row[aria-current=true]::before, .dsh-sbp-row[aria-current=true] + .dsh-sbp-row::before { display: none; }
.dsh-sbp-icon {
  display: inline-flex; flex: none; width: var(--sz-16); height: var(--sz-16);
  margin-block-start: var(--ico-first-label); color: var(--dsw-alias-label-secondary);
}
.dsh-sbp-row:disabled .dsh-sbp-icon, .dsh-sbp-row[aria-current=true] .dsh-sbp-icon { color: inherit; }
.dsh-sbp-label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-sbp-pages {
  display: flex; justify-content: space-between; align-items: center; gap: var(--sp-8);
  color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums;
}
.dsh-sbp-pages button { border: 1px solid var(--dsw-alias-border-l1); }
.dsh-sbp-status, .dsh-sbp-hint, .dsh-sb-deleteHint, .dsh-sbc-rowHint {
  margin: 0; font-size: 12px; line-height: 16px; white-space: normal; overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
}
.dsh-sbp-group .dsh-sbp-status { padding: var(--sp-12); text-align: center; }
@media (max-height: 620px) {
  .dsh-sbp-dialog[role=dialog] { padding: var(--sp-12); }
  .dsh-sbp-page { gap: var(--sp-8); }
  .dsh-sbp-page .dsh-sbp-row { height: var(--sz-32); padding-block: var(--sp-4); }
}

/* Only our own actions inside the Host's shared menu. */
button[role=menuitem]:has(.dsh-sb-actionIcon) {
  min-height: var(--sz-32); padding: var(--sp-4) var(--sp-8); gap: var(--sp-8);
  border-radius: var(--r-ctl); line-height: var(--lh-label);
}
button[role=menuitem] > span:has(.dsh-sb-actionIcon),
button[role=menuitem] svg.dsh-sb-actionIcon {
  width: var(--sz-16); height: var(--sz-16); min-width: var(--sz-16); min-height: var(--sz-16);
}
.dsh-sb-menuSeparator { height: 1px; margin: var(--sp-4) var(--sp-8); background: var(--dsw-alias-border-l2); }
.dsh-sb-deleteHint {
  box-sizing: border-box; max-inline-size: min(280px, 100%); padding: var(--sp-8) var(--sp-12);
}
.dsh-sb-deleteSessionId, .dsh-sbc-rowValue {
  display: block; min-inline-size: 0; color: var(--dsw-alias-label-primary);
  font: 13px/20px ui-monospace, SFMono-Regular, monospace; white-space: normal; overflow-wrap: anywhere;
}
.dsh-sb-deleteSessionId { padding: var(--sp-8) var(--sp-12); border-radius: var(--r-ctl); background: var(--dsw-alias-bg-module-platform); }
.dsh-sb-drop-target { outline: 2px solid var(--dsw-alias-label-primary); outline-offset: -2px; border-radius: var(--r-ctl); }

/* Exported compatibility chip. Key navigation pans only the full ID string. */
.dsh-sbc-root { position: relative; display: inline-flex; align-items: stretch; inline-size: max-content; min-inline-size: 0; flex-shrink: 0; }
.dsh-sbc-chip, .dsh-sbc-caret, .dsh-sbc-rowCopy { border: 1px solid var(--dsw-alias-border-l1); }
.dsh-sbc-chip { border-radius: var(--r-ctl) 0 0 var(--r-ctl); border-right: 0; padding-inline: var(--sp-8); }
.dsh-sbc-caret { border-radius: 0 var(--r-ctl) var(--r-ctl) 0; flex: none; width: var(--sz-32); padding: 0; }
.dsh-sbc-chipId {
  font-family: ui-monospace, SFMono-Regular, monospace; white-space: nowrap; text-align: start;
  flex: 1 1 auto; min-inline-size: 0; overflow: hidden;
}
.dsh-sbc-chipIcon { display: inline-flex; flex: none; }
:is(.dsh-sbc-chip, .dsh-sbc-rowCopy)[data-copy-state=copied] { color: var(--dsw-alias-label-primary); }
:is(.dsh-sbc-chip, .dsh-sbc-rowCopy)[data-copy-state=failed] { color: var(--dsw-alias-state-error-primary); }
.dsh-sbc-caretOpen { transform: rotate(180deg); }
@media (prefers-reduced-motion: no-preference) { .dsh-sbc-caretGlyph { transition: transform .14s ease; } }
.dsh-sbc-panel {
  box-sizing: border-box; z-index: 60; padding: var(--sp-16);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-dialog);
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  display: flex; flex-direction: column; gap: var(--sp-12); white-space: normal; text-align: start;
}
.dsh-sbc-panelTitle { font-size: 14px; line-height: var(--lh-label); font-weight: 600; }
.dsh-sbc-row { display: flex; flex-direction: column; gap: var(--sp-4); min-inline-size: 0; }
.dsh-sbc-rowHead { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); }
.dsh-sbc-rowLabel { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dsh-sbc-rowCopy { width: var(--sz-24); height: var(--sz-24); padding: 0; flex: none; }
`;
function installStyles() {
  const existing = document.getElementById(STYLE_ID);
  if (existing !== null) existing.remove();
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.dataset.plugin = "@missher/dsh-session-bridge";
  style.dataset.pluginCss = STYLE_ID;
  style.textContent = STYLES;
  document.head.appendChild(style);
  return () => {
    style.remove();
  };
}

// src/client/SessionIdChip.tsx
var import_react9 = require("react");

// src/client/chip-geometry.ts
var import_react7 = require("react");
var PANEL_MARGIN = 12;
var PANEL_GAP = 8;
var PANEL_WIDTH = 384;
var PANEL_MAX_HEIGHT = 420;
function contentRight(element) {
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  return rect.right - (Number.parseFloat(style.borderInlineEndWidth) || 0) - (Number.parseFloat(style.paddingInlineEnd) || 0);
}
function budgetAncestors(element) {
  const found = [];
  let ancestor = element?.parentElement ?? null;
  let sawFlexGrow = false;
  while (ancestor !== null) {
    const style = getComputedStyle(ancestor);
    if (!sawFlexGrow && Number.parseFloat(style.flexGrow) > 0) {
      found.push(ancestor);
      sawFlexGrow = true;
    }
    if (style.overflowX === "hidden" || style.overflowX === "clip") found.push(ancestor);
    ancestor = ancestor.parentElement;
  }
  return found;
}
function usableRight(element) {
  const found = budgetAncestors(element).map(contentRight);
  return found.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...found);
}
function measureRoom(element) {
  element.style.maxInlineSize = "none";
  const right = usableRight(element);
  if (!Number.isFinite(right)) return null;
  return Math.max(0, right - element.getBoundingClientRect().left - 1);
}
function useCappedWidth() {
  const ref = (0, import_react7.useRef)(null);
  const [available, setAvailable] = (0, import_react7.useState)(null);
  const last = (0, import_react7.useRef)(null);
  (0, import_react7.useEffect)(() => {
    let cancelled = false;
    let frame;
    const measure = () => {
      const element = ref.current;
      if (cancelled || element === null) return;
      const next = measureRoom(element);
      if (next === null) return;
      element.style.maxInlineSize = `${next}px`;
      if (next === last.current) return;
      last.current = next;
      setAvailable(next);
    };
    const schedule = () => {
      if (cancelled || frame !== void 0) return;
      frame = requestAnimationFrame(() => {
        frame = void 0;
        measure();
      });
    };
    measure();
    schedule();
    const observer = new ResizeObserver(schedule);
    if (ref.current !== null) observer.observe(ref.current);
    for (const ancestor of budgetAncestors(ref.current)) observer.observe(ancestor);
    window.addEventListener("resize", schedule);
    return () => {
      cancelled = true;
      if (frame !== void 0) cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return { ref, available };
}
function anchoredStyle(anchor, panel) {
  const rect = anchor.getBoundingClientRect();
  const width = Math.max(0, Math.min(PANEL_WIDTH, window.innerWidth - PANEL_MARGIN * 2));
  const left = Math.max(PANEL_MARGIN, Math.min(rect.right - width, window.innerWidth - PANEL_MARGIN - width));
  const below = window.innerHeight - rect.bottom - PANEL_GAP - PANEL_MARGIN;
  const maxHeight = Math.min(PANEL_MAX_HEIGHT, Math.max(0, below));
  const top = below >= 0 ? rect.bottom + PANEL_GAP : Math.max(PANEL_MARGIN, rect.top - PANEL_GAP - maxHeight);
  return { position: "fixed", top, left, width, maxHeight, pointerEvents: "auto" };
}
function useAnchoredStyle(anchor, panel, active) {
  const [style, setStyle] = (0, import_react7.useState)(null);
  (0, import_react7.useEffect)(() => {
    if (!active || anchor === null) {
      setStyle(null);
      return;
    }
    const update = () => {
      if (!anchor.isConnected) return;
      const next = anchoredStyle(anchor, panel);
      setStyle((current) => current !== null && current.top === next.top && current.left === next.left && current.width === next.width && current.maxHeight === next.maxHeight ? current : next);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const observer = new ResizeObserver(update);
    observer.observe(anchor);
    if (panel !== null) observer.observe(panel);
    for (const ancestor of budgetAncestors(anchor)) observer.observe(ancestor);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      observer.disconnect();
    };
  }, [anchor, panel, active]);
  return style;
}

// src/client/chip-state.ts
var import_react8 = require("react");
var IDLE = { anchor: null, available: null, sessionId: "", open: false };
function createChipPanelActions() {
  const { getSnapshot, subscribe, publish, dispose, isDisposed } = createActionState(IDLE);
  return {
    getSnapshot,
    subscribe,
    measure(next) {
      if (isDisposed()) return;
      const state = getSnapshot();
      const anchorChanged = next.anchor !== state.anchor;
      const cwd = next.cwd;
      const same = !anchorChanged && next.available === state.available && next.sessionId === state.sessionId && cwd === state.cwd;
      if (same) return;
      publish({
        anchor: next.anchor,
        available: next.available,
        sessionId: next.sessionId,
        ...cwd === void 0 ? {} : { cwd },
        open: state.open
      });
    },
    setOpen(open) {
      publish({ ...getSnapshot(), open });
    },
    release(anchor) {
      const state = getSnapshot();
      if (isDisposed() || state.anchor === null || state.anchor !== anchor) return;
      publish({ ...IDLE });
    },
    dispose
  };
}
function usePanelState(chip) {
  const subscribe = (0, import_react8.useCallback)((listener) => chip?.subscribe(listener) ?? (() => {
  }), [chip]);
  const getSnapshot = (0, import_react8.useCallback)(() => chip?.getSnapshot() ?? null, [chip]);
  return (0, import_react8.useSyncExternalStore)(subscribe, getSnapshot);
}

// src/client/SessionIdChip.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var ACK_MS = 1600;
var ID_SCROLL_STEP = 24;
function CopyIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("rect", { x: "5.75", y: "5.75", width: "8.5", height: "8.5", rx: "2", stroke: "currentColor", strokeWidth: "1.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "path",
      {
        d: "M10.25 3.75A2 2 0 0 0 8.25 1.75h-4.5a2 2 0 0 0-2 2v4.5a2 2 0 0 0 2 2",
        stroke: "currentColor",
        strokeWidth: "1.4",
        strokeLinecap: "round"
      }
    )
  ] });
}
function CheckIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "path",
    {
      d: "M3.5 8.5 6.5 11.5 12.5 5",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }
  ) });
}
function CaretIcon({ open }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "svg",
    {
      width: "16",
      height: "16",
      viewBox: "0 0 16 16",
      fill: "none",
      "aria-hidden": "true",
      className: open ? "dsh-sbc-caretGlyph dsh-sbc-caretOpen" : "dsh-sbc-caretGlyph",
      children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "path",
        {
          d: "M4 6.5 8 10.5 12 6.5",
          stroke: "currentColor",
          strokeWidth: "1.6",
          strokeLinecap: "round",
          strokeLinejoin: "round"
        }
      )
    }
  );
}
function scrollTarget(key, scrollLeft) {
  switch (key) {
    case "ArrowRight":
      return scrollLeft + ID_SCROLL_STEP;
    case "ArrowLeft":
      return scrollLeft - ID_SCROLL_STEP;
    // Absolute bounds rather than deltas: the browser clamps these to the
    // scrollable range, so they land on the true ends from any position.
    case "End":
      return Number.MAX_SAFE_INTEGER;
    case "Home":
      return 0;
    // Enter and Space are deliberately absent: they belong to the enclosing
    // copy button, and the id region must not swallow them.
    default:
      return null;
  }
}
function ChipId({ sessionId, t }) {
  const regionRef = (0, import_react9.useRef)(null);
  const onKeyDown = (event) => {
    const region = regionRef.current;
    if (region === null) return;
    const target = scrollTarget(event.key, region.scrollLeft);
    if (target === null) return;
    event.preventDefault();
    event.stopPropagation();
    region.scrollLeft = target;
  };
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "span",
    {
      ref: regionRef,
      className: "dsh-sbc-chipId",
      role: "group",
      tabIndex: 0,
      "aria-label": translateBridgeText(t, "chip.idRegion", { id: sessionId }),
      title: sessionId,
      onKeyDown,
      children: sessionId
    }
  );
}
function Row({ fieldKey, label, value, hint, payload, state, onCopy, t }) {
  const copyable = payload !== void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dsh-sbc-row", "data-field": fieldKey, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dsh-sbc-rowHead", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "dsh-sbc-rowLabel", children: label }),
      copyable ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "button",
        {
          type: "button",
          className: "dsh-sbc-rowCopy",
          "data-copy-state": state ?? "idle",
          "aria-label": translateBridgeText(t, "panel.copyField", { field: label }),
          title: state === "copied" ? translateBridgeText(t, "chip.copied") : translateBridgeText(t, "panel.copyField", { field: label }),
          onClick: () => {
            onCopy(payload);
          },
          children: state === "copied" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CheckIcon, {}) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CopyIcon, {})
        }
      ) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("code", { className: "dsh-sbc-rowValue", title: value, children: value }),
    hint !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "dsh-sbc-rowHint", children: hint }) : null
  ] });
}
function SessionIdChip({ sessionId, useSessions, chip, t }) {
  const cwd = useSessions === void 0 ? void 0 : useSessions((snapshot) => snapshot?.byId?.[sessionId]?.cwd);
  const [ack, setAck] = (0, import_react9.useState)(void 0);
  const { ref, available } = useCappedWidth();
  const state = usePanelState(chip);
  const open = state?.open ?? false;
  (0, import_react9.useEffect)(() => {
    chip?.measure({
      anchor: ref.current,
      available,
      sessionId,
      ...cwd === void 0 ? {} : { cwd }
    });
  }, [chip, ref, available, sessionId, cwd]);
  (0, import_react9.useEffect)(() => {
    const anchor = ref.current;
    return () => {
      chip?.release(anchor);
    };
  }, [chip, ref]);
  (0, import_react9.useEffect)(() => {
    if (ack === void 0) return;
    const timer = setTimeout(() => {
      setAck(void 0);
    }, ACK_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [ack]);
  const copy = async (payload) => {
    if (payload === void 0) return;
    const outcome = await writeClipboard(payload.text);
    setAck({ key: payload.key, outcome });
  };
  const idPayload = copyPayload("id", sessionId, cwd);
  const chipAck = ack?.key === "id" ? ack.outcome : void 0;
  const chipLabel = chipAck === "copied" ? translateBridgeText(t, "chip.copied") : chipAck === "failed" ? translateBridgeText(t, "chip.failed") : translateBridgeText(t, "chip.copy");
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { ref, className: "dsh-sbc-root", "data-session-id": sessionId, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "button",
      {
        type: "button",
        className: "dsh-sbc-chip",
        "data-copy-state": chipAck ?? "idle",
        "aria-label": chipLabel,
        title: `${translateBridgeText(t, "chip.copy")} \xB7 ${sessionId}`,
        onClick: () => {
          void copy(idPayload);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ChipId, { sessionId, ...t === void 0 ? {} : { t } }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "dsh-sbc-chipIcon", children: chipAck === "copied" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CheckIcon, {}) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CopyIcon, {}) })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "button",
      {
        type: "button",
        className: "dsh-sbc-caret",
        "aria-expanded": open,
        "aria-label": translateBridgeText(t, "chip.open"),
        title: translateBridgeText(t, "chip.open"),
        onClick: () => {
          chip?.setOpen(!open);
        },
        children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CaretIcon, { open })
      }
    )
  ] });
}
function ChipPanelOverlay({ chip, t }) {
  const state = usePanelState(chip);
  const [panel, setPanel] = (0, import_react9.useState)(null);
  const [ack, setAck] = (0, import_react9.useState)(void 0);
  const anchor = state?.anchor ?? null;
  const open = state?.open === true && anchor !== null && anchor.isConnected;
  const style = useAnchoredStyle(anchor, panel, open);
  const dismiss = (0, import_react9.useCallback)(() => {
    chip.setOpen(false);
  }, [chip]);
  useCloseOnOutsidePointer(anchor, panel, open, dismiss);
  (0, import_react9.useEffect)(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      chip.setOpen(false);
      const caret = anchor?.querySelector(".dsh-sbc-caret");
      caret?.focus();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, chip, anchor]);
  (0, import_react9.useEffect)(() => {
    if (ack === void 0) return;
    const timer = setTimeout(() => {
      setAck(void 0);
    }, ACK_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [ack]);
  const copy = async (payload) => {
    if (payload === void 0) return;
    const outcome = await writeClipboard(payload.text);
    setAck({ key: payload.key, outcome });
  };
  if (!open || state === null || style === null) return null;
  const sessionId = state.sessionId;
  const cwd = state.cwd;
  const idPayload = copyPayload("id", sessionId, cwd);
  const cwdPayload = copyPayload("cwd", sessionId, cwd);
  const bridgePayload = copyPayload("bridge", sessionId, cwd);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { ref: setPanel, className: "dsh-sbc-panel", style, role: "dialog", "aria-label": translateBridgeText(t, "panel.title"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "dsh-sbc-panelTitle", children: translateBridgeText(t, "panel.title") }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      Row,
      {
        fieldKey: "id",
        label: translateBridgeText(t, "panel.id"),
        value: sessionId,
        ...idPayload === void 0 ? {} : { payload: idPayload },
        ...ack?.key === "id" ? { state: ack.outcome } : {},
        onCopy: (payload) => {
          void copy(payload);
        },
        ...t === void 0 ? {} : { t }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      Row,
      {
        fieldKey: "cwd",
        label: translateBridgeText(t, "panel.cwd"),
        value: cwd === void 0 || cwd.length === 0 ? translateBridgeText(t, "panel.cwdUnknown") : cwd,
        ...cwdPayload === void 0 ? {} : { payload: cwdPayload },
        ...ack?.key === "cwd" ? { state: ack.outcome } : {},
        onCopy: (payload) => {
          void copy(payload);
        },
        ...t === void 0 ? {} : { t }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      Row,
      {
        fieldKey: "bridge",
        label: translateBridgeText(t, "panel.bridge"),
        value: bridgePayload?.text.trimEnd() ?? "",
        hint: translateBridgeText(t, "panel.bridgeHint"),
        ...bridgePayload === void 0 ? {} : { payload: bridgePayload },
        ...ack?.key === "bridge" ? { state: ack.outcome } : {},
        onCopy: (payload) => {
          void copy(payload);
        },
        ...t === void 0 ? {} : { t }
      }
    )
  ] });
}
function useCloseOnOutsidePointer(root, surface, open, close) {
  (0, import_react9.useEffect)(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (root?.contains(target) === true || surface?.contains(target) === true) return;
      close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [root, surface, open, close]);
}

// src/client/index.tsx
var inject = ["slots", "locale", "uiWorkspace", "workspaces", "sessions"];
var HERO_PICKER_SLOT = "conversation.hero.workspace";
var HERO_PICKER_ID = "session-bridge-picker";
var HERO_PICKER_PRIORITY = -1;
function apply(ctx) {
  const picker = scratchPickerInjected(ctx);
  const registerTrailing = typeof ctx.uiWorkspace.registerTrailingWorkspace === "function" ? ctx.uiWorkspace.registerTrailingWorkspace.bind(ctx.uiWorkspace) : void 0;
  if (registerTrailing !== void 0) {
    ctx.effect(() => trackScratchPlacement(ctx.workspaces.list, picker.findScratchWorkspace, registerTrailing), "session-bridge: trailing workspace placement");
  }
  const sidebar = createSidebarActions(ctx);
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "session-bridge: dictionaries");
  ctx.effect(installStyles, "session-bridge: styles");
  ctx.slots.inject(HERO_PICKER_SLOT, () => ctx.slots.register({
    name: HERO_PICKER_SLOT,
    id: HERO_PICKER_ID,
    priority: HERO_PICKER_PRIORITY,
    locale: NS,
    inject: () => picker
  }, ScratchWorkspacePicker));
  mountSidebar(ctx, sidebar);
}

    return module.exports;
  },
});
