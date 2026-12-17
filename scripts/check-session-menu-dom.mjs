/** Render shipped session menus, confirmation and scratch picker with real React/primitives in JSDOM. */
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import vm from 'node:vm'
import { build } from 'esbuild'

const checkout = resolve(process.argv[2] ?? '')
const requireHost = createRequire(join(checkout, 'package.json'))
const requireUi = createRequire(join(checkout, 'packages/client/ui-primitives/package.json'))
const { JSDOM } = requireHost('jsdom')
const React = requireUi('react')
const { createRoot } = requireUi('react-dom/client')
const { act } = React
const temporary = await mkdtemp(join(tmpdir(), 'bridge-menu-dom-'))
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true })
const keys = ['window', 'document', 'navigator', 'HTMLElement', 'HTMLButtonElement', 'Element', 'Node', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'MutationObserver']
const originals = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
for (const key of keys) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key], writable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const copied = []
Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async text => { copied.push(text) } } })
let root
const cleanup = []
try {
  const source = join(checkout, 'packages/client/ui-primitives/src')
  const primitiveDir = existsSync(join(source, 'client/Menu.tsx')) ? join(source, 'client') : source
  const entry = join(temporary, 'primitives.mjs')
  await writeFile(entry, ['Menu:Menu', 'MenuItemButton:Menu', 'Modal:Modal', 'Button:Button', 'Toast:Toast'].map(item => {
    const [name, file] = item.split(':')
    return `export { ${name} } from ${JSON.stringify(join(primitiveDir, file + '.tsx'))};`
  }).join('\n') + `\nexport { IconCheckOutlineRegular, IconChevronLeftOutlineRegular, IconCopyOutlineRegular, IconFolderCloseRegular, IconLinkOutlineRegular, IconPlusOutlineRegular, IconSparkleRegular, IconTrashOutlineRegular, IconPinOutlineRegular, IconMailUnreadOutlineRegular, IconEditOutlineRegular, IconBranchOutlineRegular, IconArchiveOutlineRegular } from ${JSON.stringify(join(primitiveDir, 'icons/index.tsx'))};\n`)
  const output = await build({ entryPoints: [entry], outfile: join(temporary, 'primitives.cjs'), bundle: true, write: false, format: 'cjs', platform: 'browser', jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime'], loader: { '.css': 'empty' }, logLevel: 'silent' })
  const primitiveModule = { exports: {} }
  vm.runInThisContext(`(function(require,module,exports){${output.outputFiles.find(file => file.path.endsWith('.cjs')).text}\n})`)(requireUi, primitiveModule, primitiveModule.exports)
  const primitives = primitiveModule.exports
  let plugin
  let sends = 0
  let moveSends = 0
  let finish
  let finishMove
  let refreshes = 0
  let probe = async () => Response.json({ supported: true })
  const registrations = new Map()
  const sessionsRow = { archived: { cwd: '/synthetic/workspace', running: false }, 'drag-me': { cwd: '/private/tmp/dsh-scratch', running: false } }
  const workspacesList = {
    getSnapshot() {
      return {
        items: [
          { workspaceId: 'workspace-source', title: 'Outside a workspace', path: '/private/tmp/dsh-scratch', sessionIds: ['archived', 'drag-me'] },
          { workspaceId: 'workspace-target', title: 'Crodis', path: '/Users/missher/Documents/Deepseek-File/Crodis', sessionIds: [] },
        ],
        archivedSessionIds: ['archived'],
      }
    },
    subscribe() { assert.equal(this, workspacesList, 'subscribe keeps the Host store receiver'); return () => {} },
  }
  dom.window.__ModuleLoader__ = { load({ factory }) {
      plugin = factory(id => {
        if (id === 'react') return React
        if (id === 'react/jsx-runtime') return requireUi(id)
        if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives
        throw new Error('Unexpected import ' + id)
      })
    } }
  const sandbox = {
    window: dom.window, document, navigator, console, setTimeout, clearTimeout, AbortController, AbortSignal,
    Node: dom.window.Node, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
    // JSDOM has no layout/ResizeObserver. As in the dedicated chip tests, this
    // observer is inert: this script tests text/copy, never resizing or pixels.
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    fetch: async (path, options) => {
      if (path === 'api/session-bridge/delete-session') {
        if (options.method !== 'POST') return await probe(options)
        sends++
        assert.deepEqual(JSON.parse(options.body), { sessionId: 'archived', confirmed: true })
        return await new Promise(resolve => { finish = resolve })
      }
      if (path === 'api/session-bridge/move-session') {
        moveSends++
        assert.deepEqual(JSON.parse(options.body), { sessionId: 'drag-me', targetWorkspaceId: 'workspace-target', confirmed: true })
        return await new Promise(resolve => { finishMove = resolve })
      }
      throw new Error('Unexpected route ' + path)
    },
  }
  vm.runInNewContext(await readFile(new URL('../lib/client/index.js', import.meta.url), 'utf8'), sandbox)
  plugin.apply({
    effect(start) { const dispose = start(); if (typeof dispose === 'function') cleanup.push(dispose) },
    locale: { register: () => () => {} },
    uiWorkspace: {}, workspaces: { list: workspacesList },
    sessions: { refresh: () => { refreshes++ }, list: { getSnapshot: () => ({ byId: sessionsRow }) } },
    slots: { inject(_slot, register) { register() }, register(options, component) {
      registrations.set(options.id, { options, component }); return () => {}
    } },
  })
  let reopen
  let closeMenu
  function View() {
    const [open, setOpen] = React.useState(true)
    reopen = () => setOpen(true)
    closeMenu = () => setOpen(false)
    const cells = []
    for (const [id, { options, component }] of registrations) {
      if (options.name === 'shell.overlay' || (open && options.name === 'sidebar.workspaces.session.menu.item')) {
        cells.push(React.createElement(component, { key: id, ...options.inject?.(), sessionId: 'archived', useMenuOpenState: () => [open, setOpen] }))
      }
    }
    return React.createElement(React.Fragment, null, ...cells)
  }
  root = createRoot(document.getElementById('root'))
  await act(async () => root.render(React.createElement(View)))
  function button(text) {
    const found = [...document.querySelectorAll('button')].find(node => node.textContent === text)
    assert.ok(found, `missing button: ${text}`)
    return found
  }
  for (const label of ['Copy session ID', 'Copy working directory', 'Copy /bridge reference']) {
    await act(async () => button(label).click())
    assert.equal(document.querySelector('[role=menuitem]'), null, 'copy closes the row menu')
    assert.ok(document.body.textContent.includes('Copied'), 'copy feedback survives menu unmount')
    await act(async () => reopen())
  }
  assert.deepEqual(copied, ['archived', '/synthetic/workspace', '/bridge archived '])
  await act(async () => button('Delete session…').click())
  assert.equal(sends, 0)
  assert.ok(document.querySelector('[role=dialog]').textContent.includes('Files in the workspace are kept.'))
  await act(async () => button('Cancel').click())
  assert.equal(document.querySelector('[role=dialog]'), null)
  assert.equal(sends, 0)
  await act(async () => reopen())
  await act(async () => button('Delete session…').click())
  await act(async () => button('Delete permanently').click())
  assert.equal(sends, 1)
  assert(!document.querySelector('[role=dialog]'), 'a slow deletion must release the modal')
  assert.ok(document.body.textContent.includes('Deleting…'))
  await act(async () => reopen())
  await act(async () => button('Delete session…').click())
  assert(!document.querySelector('[role=dialog]'), 'one deletion at a time')
  await act(async () => reopen())
  const copiesWhileDeleting = copied.length
  await act(async () => button('Copy session ID').click())
  assert.equal(copied.length, copiesWhileDeleting + 1)
  assert.equal(copied.at(-1), 'archived', 'other sidebar actions still work while deletion waits')
  assert.equal(sends, 1)
  await act(async () => {
    finish(Response.json({ ok: true, value: { sessionId: 'archived' } }))
    await Promise.resolve()
  })
  assert.equal(document.querySelector('[role=dialog]'), null)
  assert.ok(document.body.textContent.includes('Chat history deleted'))
  assert.equal(refreshes, 1, 'a committed deletion refreshes the Session summaries')
  const sentBeforeProbes = sends
  for (const [response, reason] of [
    [Response.json({ supported: false }), 'This Host cannot safely delete chat history'],
    [new Response('Unsupported', { status: 501 }), 'This Host cannot safely delete chat history'],
    [new Response('Unavailable', { status: 503 }), 'Could not check this Host'],
    [Response.json({ supported: 'true' }), 'Could not check this Host'],
    [new Response('invalid JSON'), 'Could not check this Host'],
  ]) {
    probe = async () => response
    await act(async () => reopen())
    assert.equal(button('Delete session…').disabled, true)
    assert.ok(document.querySelector('[role=note]').textContent.includes(reason))
    await act(async () => button('Delete session…').click())
    assert.equal(document.querySelector('[role=dialog]'), null)
    assert.equal(sends, sentBeforeProbes, 'unavailable capability cannot submit deletion')
    await act(async () => closeMenu())
  }
  let lateProbe
  let oldSignal
  probe = options => { oldSignal = options.signal; return new Promise(resolve => { lateProbe = resolve }) }
  await act(async () => reopen())
  assert.equal(button('Delete session…').disabled, true)
  assert.ok(document.querySelector('[role=note]').textContent.includes('Checking this Host'))
  await act(async () => closeMenu())
  assert.equal(oldSignal.aborted, true, 'closing the menu aborts the old probe')
  probe = async () => Response.json({ supported: false })
  await act(async () => reopen())
  await act(async () => lateProbe(Response.json({ supported: true })))
  assert.equal(button('Delete session…').disabled, true, 'late success cannot override a newer unsupported result')
  await act(async () => closeMenu())
  probe = async () => Response.json({ supported: true })
  await act(async () => reopen())
  assert.equal(button('Delete session…').disabled, false, 'reopening checks capability again')
  await act(async () => button('Delete session…').click())
  await act(async () => button('Delete permanently').click())
  await act(async () => finish(new Response('Unsupported', { status: 501 })))
  assert.equal(document.querySelector('[role=dialog]'), null)
  assert.ok([...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('This Host cannot safely delete chat history')))
  assert.equal(sends, sentBeforeProbes + 1, '501 never retries deletion')
  const dragSource = document.createElement('div')
  dragSource.dataset.rowKey = 'session:drag-me'
  const sourceWorkspace = document.createElement('div')
  sourceWorkspace.dataset.rowKey = 'workspace:workspace-source'
  const targetWorkspace = document.createElement('div')
  targetWorkspace.dataset.rowKey = 'workspace:workspace-target'
  document.body.append(dragSource, sourceWorkspace, targetWorkspace)
  const fireDrag = (element, type) => {
    const event = new dom.window.Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: { dropEffect: 'none' } })
    element.dispatchEvent(event)
    return event
  }
  await act(async () => {
    fireDrag(dragSource, 'dragstart')
    const over = fireDrag(targetWorkspace, 'dragover')
    assert.equal(over.defaultPrevented, true, 'a different Workspace header accepts the drop')
    fireDrag(targetWorkspace, 'drop')
  })
  assert.equal(moveSends, 1, 'dropping a session on another Workspace sends one move')
  assert.ok(document.body.textContent.includes('Moving…'))
  await act(async () => {
    finishMove(Response.json({ ok: true, value: { sessionId: 'drag-me', targetWorkspaceId: 'workspace-target' } }))
    await Promise.resolve()
  })
  assert.ok(document.body.textContent.includes('Session moved'))
  assert.equal(refreshes, 2, 'a committed drag move refreshes the Session summaries')
  await act(async () => {
    fireDrag(dragSource, 'dragstart')
    const same = fireDrag(sourceWorkspace, 'dragover')
    assert.equal(same.defaultPrevented, false, 'same-Workspace drag keeps the native reorder path')
    fireDrag(sourceWorkspace, 'drop')
  })
  assert.equal(moveSends, 1, 'same-Workspace drop has no side effect')
  await act(async () => {
    fireDrag(dragSource, 'dragstart')
    fireDrag(targetWorkspace, 'drop')
  })
  assert.equal(moveSends, 2)
  await act(async () => {
    finishMove(Response.json({ ok: false, error: { code: 'session/move-active' } }, { status: 409 }))
    await Promise.resolve()
  })
  assert.ok(document.body.textContent.includes('still has active work'))
  const anchor = document.createElement('button')
  document.body.appendChild(anchor)
  const picks = []
  const scratchTitles = []
  let creations = 0
  let pickerLookups = 0
  const scratchLabel = 'Outside a workspace'
  const rowLabels = () => [...document.querySelectorAll('.dsh-sbp-group button')].map(node => node.textContent)
  async function picker(key, items, scratchId, selectedId, failure) {
    let nextFailure = failure
    const props = {
      key, open: true, anchorRef: { current: anchor }, selectedId,
      onPick: id => picks.push(id), onClose() {},
      useWorkspaces: select => select({ phase: 'ready', items }),
      createWorkspace: async () => { throw new Error('normal adoption was not requested') },
      pickDirectory: async () => null,
      findScratchWorkspace: async () => { pickerLookups++; if (nextFailure) { const error = nextFailure; nextFailure = null; throw error }; return scratchId },
      startScratchSession: async title => {
        scratchTitles.push(title)
        creations++
        return { workspaceId: scratchId ?? 'new-scratch' }
      },
    }
    await act(async () => root.render(React.createElement(plugin.ScratchWorkspacePicker, props)))
  }
  await picker('existing', [{ workspaceId: 'scratch-existing', title: '不在工作区' }], 'scratch-existing', 'scratch-existing')
  assert.deepEqual(rowLabels(), ['Add workspace…', '不在工作区'], 'existing identity is the last choice, without a duplicate')
  const group = button('不在工作区').closest('nav')
  assert.ok(group)
  assert.equal(button('Add workspace…').closest('nav'), group, 'creation actions stay together')
  assert.equal(group.closest('[role=dialog]').querySelectorAll('nav').length, 1, 'there is no separate footer')
  assert.equal(group.querySelector('[aria-current=true]'), button('不在工作区'))
  assert.equal(creations, 0, 'opening the picker is read-only')
  await act(async () => button('不在工作区').click())
  assert.equal(picks.at(-1), 'scratch-existing', 'selection uses the existing identity')
  await picker('renamed', [{ workspaceId: 'scratch-existing', title: '我的临时目录' }], 'scratch-existing')
  assert.deepEqual(rowLabels(), ['Add workspace…', '我的临时目录'], 'renaming preserves the fixed last choice')
  await picker('same-title', [{ workspaceId: 'ordinary', title: '不在工作区' }], null)
  assert.deepEqual(rowLabels(), ['不在工作区', 'Add workspace…', scratchLabel], 'a same-named unrelated workspace must not hide scratch creation')
  const beforeFirstUse = creations
  await picker('first-use', [], null)
  assert.deepEqual(rowLabels(), ['Add workspace…', scratchLabel])
  assert.equal(creations, beforeFirstUse)
  await act(async () => button(scratchLabel).click())
  assert.equal(creations, beforeFirstUse + 1)
  assert.equal(picks.at(-1), 'new-scratch')
  assert.equal(scratchTitles.at(-1), scratchLabel, 'the scratch action and the selected workspace use the same name')
  await picker('lookup-error', [{ workspaceId: 'ordinary', title: 'Real project' }], null, undefined, new Error('Scratch lookup unavailable'))
  assert.ok(document.querySelector('[role=alert]').textContent.includes('Scratch lookup unavailable'))
  await act(async () => button('Cancel').click())
  assert.deepEqual(rowLabels(), ['Reload workspaces', 'Add workspace…', scratchLabel])
  assert.equal(button(scratchLabel).disabled, true)
  await act(async () => button('Reload workspaces').click())
  await act(async () => button('Real project').click())
  assert.equal(picks.at(-1), 'ordinary', 'retry restores ordinary workspace selection after a failed lookup')
  assert.equal(pickerLookups, 6, 'only an explicit retry adds a lookup')
  anchor.remove()
  const fullSessionId = 'session-12345678-1234-5678-90ab-1234567890ab'
  await act(async () => root.render(React.createElement(plugin.SessionIdChip, {
    sessionId: fullSessionId,
    useSessions: select => select({ byId: { [fullSessionId]: { cwd: '/synthetic/workspace' } } }),
  })))
  assert.equal(document.querySelector('.dsh-sbc-chipId').textContent, fullSessionId, 'visible ID includes every character and the prefix')
  await act(async () => document.querySelector('.dsh-sbc-chip').click())
  assert.equal(copied.at(-1), fullSessionId, 'copy matches the full visible identity')
  // Exercise the current Host's real registry and renderer as well as its legacy seam.
  const nativeEntry = join(temporary, 'native-menu.mjs')
  await writeFile(nativeEntry, [
    ['MenuRegistry', 'packages/client/ui-context-menu/src/client/registry.ts'],
    ['menuEntries', 'packages/client/ui-context-menu/src/client/View.tsx'],
    ['registerSessionMenus', 'packages/client/ui-workspace/src/client/session-actions/context-menus.tsx'],
  ].map(([name, file]) => `export { ${name} } from ${JSON.stringify(join(checkout, file))};`).join('\n'))
  const nativeBuild = await build({ entryPoints: [nativeEntry], bundle: true, write: false, format: 'cjs', platform: 'browser', jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime', '@deepseek-ai/dsh-client-ui-primitives'], logLevel: 'silent' })
  const nativeModule = { exports: {} }
  vm.runInThisContext(`(function(require,module,exports){${nativeBuild.outputFiles[0].text}\n})`)(
    id => ['@deepseek-ai/dsh-client-ui-primitives', '@deepseek-ai/dsh-client-ui-primitives/client'].includes(id) ? primitives : requireUi(id), nativeModule, nativeModule.exports)
  const { MenuRegistry, menuEntries, registerSessionMenus } = nativeModule.exports
  const registry = new MenuRegistry(message => assert.fail(message ?? 'native menu failed'), 1000)
  cleanup.push(() => registry.dispose())
  const nativeSlots = [], icons = new Map(Object.entries({
    'workspace.markUnread': primitives.IconMailUnreadOutlineRegular,
    'workspace.pin': primitives.IconPinOutlineRegular, 'workspace.rename': primitives.IconEditOutlineRegular,
    'workspace.fork': primitives.IconBranchOutlineRegular, 'workspace.copy': primitives.IconCopyOutlineRegular,
    'workspace.archive': primitives.IconArchiveOutlineRegular,
  }))
  const observable = value => ({ getSnapshot: () => value, subscribe: () => () => {} })
  let dictionaries
  const nativeContext = {
    effect(start) { const dispose = start(); if (typeof dispose === 'function') cleanup.push(dispose) },
    locale: { ...observable('en'), register(_namespace, value) { dictionaries = value; return () => {} },
      bind: namespace => key => namespace === 'sessionBridge' ? dictionaries.en[key] : key },
    contextMenus: registry, get: name => name === 'contextMenus' ? registry : undefined,
    uiWorkspace: {}, sessions: { list: observable({ byId: sessionsRow }) },
    workspaces: { list: observable({ ...workspacesList.getSnapshot(), pinnedSessionIds: [], archivedSessionIds: [] }) },
    uiSession: { sessionStatus: { ...observable(new Map()), readingReady: observable(true) } },
    remoteAccess: { source: () => observable(true) },
    slots: { inject(_slot, register) { register() }, register(options, component) {
      nativeSlots.push({ options, component }); if (options.name === 'contextMenu.icon') icons.set(options.key, component)
      return () => {}
    } },
  }
  registerSessionMenus(nativeContext, { copySessionId: id => copied.push(id) })
  plugin.apply(nativeContext)
  assert(!nativeSlots.some(row => row.options.name === 'sidebar.workspaces.session.menu.item'), 'native mode adds no duplicate legacy entries')
  probe = async () => Response.json({ supported: true })
  const occurrence = registry.resolve({ kind: 'session', value: { sessionId: 'archived', displayTitle: 'Synthetic' } })
  cleanup.push(() => occurrence.dispose())
  const icon = (_slot, _props, { entryKey }) => {
    assert(icons.has(entryKey), `unregistered icon ${entryKey}`)
    return React.createElement(icons.get(entryKey))
  }
  function NativeView() {
    const [open, setOpen] = React.useState(true)
    const actions = React.useSyncExternalStore(occurrence.source.subscribe, occurrence.source.getSnapshot)
    return React.createElement(React.Fragment, null,
      React.createElement(primitives.Menu, { open, anchor: null, onClose: () => setOpen(false),
        items: menuEntries(actions.filter(action => !action.afterContent), [], icon),
        footer: menuEntries(actions.filter(action => action.afterContent), [], icon),
        onSelect: id => { occurrence.select(id); setOpen(false) } }),
      ...nativeSlots.filter(row => row.options.name === 'shell.overlay').map(({ options, component }) =>
        React.createElement(component, { key: options.id, ...options.inject?.() })))
  }
  await act(async () => { await occurrence.ready; root.render(React.createElement(NativeView)) })
  const nativeRows = [...document.querySelectorAll('[role=menuitem]')]
  assert.deepEqual(nativeRows.map(row => row.textContent), ['menu.pinSession', 'rename', ...(existsSync(join(source, 'client/Menu.tsx')) ? ['menu.markUnread'] : []), 'menu.fork', 'menu.sessionId',
    'Copy working directory', 'Copy /bridge reference', 'menu.archiveSession', 'Delete session…'])
  assert(nativeRows.every(row => row.querySelector('svg')), 'all native and plugin actions render an icon')
  assert.equal(document.querySelectorAll('[role=separator]').length, 3, 'common, information, archive and deletion are separated')
  const beforeNativeDelete = sends
  await act(async () => button('Delete session…').click())
  assert(document.querySelector('[role=dialog]'), 'native selection opens the existing confirmation')
  assert.equal(sends, beforeNativeDelete, 'native selection does not delete without confirmation')
  await act(async () => button('Cancel').click())
  const result = { status: 'passed', realReactAndPrimitives: true, builtPlugin: true, copiedSelectedRow: true,
    nativeRegistryAndRenderer: true, nativeGroupsAndIcons: true, nativeIdNotDuplicated: true,
    fullSessionIdVisible: true, fullSessionIdCopied: true, archiveReceiverPreserved: true,
    confirmationBeforeSend: true, cancelDoesNotDelete: true, pendingBlocksRepeat: true, sidebarUsableDuringDelete: true, feedbackAfterMenuClose: true,
    unsupportedVisibleAndDisabled: true, failedProbeDistinct: true, staleProbeIgnored: true,
    reopenChecksCapability: true, text501VisibleAndBlocksRepeat: true,
    scratchPickerSingleEntry: true, scratchIdentitySurvivesRename: true, sameTitleProjectPreserved: true,
    pickerOpenDoesNotCreate: true, firstScratchClickCreatesOnce: true, lookupFailureKeepsOrdinarySelection: true,
    dragAcrossWorkspace: true, dragSameWorkspaceNoop: true, dragRefusalShown: true,
        nativeElectronClicks: false, clipboardMock: true, resizeObserverMock: true, cssLayoutVerified: false }
  if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify(result, null, 2))
} finally {
  if (root) await act(async () => root.unmount())
  for (const dispose of cleanup.reverse()) await dispose()
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else delete globalThis[key]
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
  dom.window.close()
  await rm(temporary, { recursive: true, force: true })
}
