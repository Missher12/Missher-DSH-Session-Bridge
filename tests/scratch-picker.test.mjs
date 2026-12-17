import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { it } from 'node:test'
import { build } from 'esbuild'

// Reuse a development checkout's DOM toolchain; these never enter the plugin.
const require = createRequire(resolve(process.env.DSH_UI_TEST_DEPS ?? '.', 'package.json'))
let React, JSDOM, createRoot
try {
  React = require('react'); ({ JSDOM } = require('jsdom'))
} catch { /* Bare checkouts retain the existing optional DOM-test convention. */ }
const skip = !React || !JSDOM ? 'set DSH_UI_TEST_DEPS to a checkout with React and jsdom' : false
let Picker
if (!skip) {
  const bootstrap = new JSDOM('<!doctype html><body></body>')
  globalThis.window = bootstrap.window; globalThis.document = bootstrap.window.document
  ;({ createRoot } = require('react-dom/client'))
  bootstrap.window.close(); delete globalThis.window; delete globalThis.document
  const { outputFiles } = await build({ entryPoints: [new URL('../src/client/ScratchWorkspacePicker.tsx', import.meta.url).pathname],
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic',
    external: ['react', 'react/jsx-runtime', '@deepseek-ai/dsh-client-ui-primitives'] })
  const primitives = {
    IconChevronLeftOutlineRegular: () => null, IconCheckOutlineRegular: () => null,
    Modal: ({ open, children, footer }) => open && React.createElement('dialog', { open: true }, children, footer),
    Button: ({ children, ...props }) => React.createElement('button', props, children),
    IconFolderCloseRegular: () => null, IconPlusOutlineRegular: () => null, IconSparkleRegular: () => null,
  }
  const scope = { module: { exports: {} }, AbortController, require: id => id === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(id) }
  vm.runInNewContext(outputFiles[0].text, scope); Picker = scope.module.exports.ScratchWorkspacePicker
}

async function fixture(items) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>')
  globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const root = createRoot(document.getElementById('root')), requests = [], picks = []
  let creations = 0
  const props = { open: true, useWorkspaces: select => select({ phase: 'ready', items }),
    createWorkspace: async () => { throw new Error('unexpected adoption') }, pickDirectory: async () => null,
    findScratchWorkspace: signal => new Promise((resolve, reject) => requests.push({ resolve, reject, signal })),
    startScratchSession: async () => { creations++; return { workspaceId: 'scratch' } },
    onPick: id => picks.push(id), onClose() {} }
  const rows = () => [...document.querySelectorAll('nav button')]
  const ids = () => rows().map(row => row.dataset.id)
  const render = async () => React.act(async () => root.render(React.createElement(Picker, props)))
  await render()
  return { requests, picks, ids, props, render, rows, get creations() { return creations },
    async close() { await React.act(async () => root.unmount()); dom.window.close(); delete globalThis.window; delete globalThis.document } }
}

it('keeps the scratch action directly after Add workspace during lookup and every source order', { skip }, async () => {
  for (const items of [
    [{ workspaceId: 'scratch', title: 'Outside' }, { workspaceId: 'project', title: 'Project' }],
    [{ workspaceId: 'project', title: 'Project' }, { workspaceId: 'scratch', title: 'Renamed scratch' }],
  ]) {
    const f = await fixture(items)
    try {
      assert.deepEqual(f.ids().slice(-2), ['::add-workspace', '::scratch-session'])
      assert.equal(f.ids().includes('scratch'), false, 'unknown identities never flash in the ordinary list')
      await React.act(async () => f.requests[0].resolve('scratch'))
      assert.deepEqual(f.ids(), ['project', '::add-workspace', 'scratch'])
      assert.equal(f.creations, 0, 'opening remains read-only')
      await React.act(async () => f.rows().at(-1).click())
      assert.equal(f.creations, 1, 'the fixed directory is ensured even for a saved registration')
      assert.deepEqual(f.picks, ['scratch'])
    } finally { await f.close() }
  }
})

it('a failed lookup keeps a fixed disabled action and offers a retry without guessing by title', { skip }, async () => {
  const f = await fixture([{ workspaceId: 'scratch', title: 'Outside' }, { workspaceId: 'project', title: 'Project' }])
  try {
    await React.act(async () => f.requests[0].reject(new Error('network failure')))
    assert.deepEqual(f.ids().slice(-2), ['::add-workspace', '::scratch-session'])
    assert.equal(f.rows().at(-1).disabled, true)
    assert.equal(f.ids().includes('scratch'), false)
    const retry = f.rows().find(row => row.dataset.id === '::scratch-retry')
    assert.ok(retry)
    await React.act(async () => document.querySelector('[role=alert]').closest('dialog').querySelector('button').click())
    await React.act(async () => retry.click())
    await React.act(async () => f.requests[1].resolve('scratch'))
    assert.deepEqual(f.ids(), ['project', '::add-workspace', 'scratch'])
    assert.equal(f.creations, 0)
  } finally { await f.close() }
})

it('a refresh failure preserves the known scratch identity and its last-row placement', { skip }, async () => {
  let items = [{ workspaceId: 'scratch', title: 'Outside' }, { workspaceId: 'project', title: 'Project' }]
  const f = await fixture(items)
  try {
    await React.act(async () => f.requests[0].resolve('scratch'))
    items = [...items, { workspaceId: 'other', title: 'Other' }]
    f.props.useWorkspaces = select => select({ phase: 'ready', items })
    await f.render()
    await React.act(async () => f.requests[1].reject(new Error('temporary failure')))
    assert.deepEqual(f.ids().slice(-2), ['::add-workspace', 'scratch'])
    assert.equal(f.ids().filter(id => id === 'scratch').length, 1)
    assert.equal(f.rows().at(-1).disabled, false)
  } finally { await f.close() }
})


it('pages a long list, filters without hiding creation actions, and restores trigger semantics on unload', { skip }, async () => {
  const items = Array.from({ length: 14 }, (_, i) => ({ workspaceId: 'w' + i, title: 'Workspace ' + i }))
  const f = await fixture(items)
  try {
    const anchor = document.createElement('button')
    anchor.setAttribute('aria-haspopup', 'menu')
    document.body.appendChild(anchor)
    f.props.anchorRef = { current: anchor }
    f.props.selectedId = 'w12'
    await f.render()
    await React.act(async () => f.requests[0].resolve(null))
    assert.equal(anchor.getAttribute('aria-haspopup'), 'dialog')
    assert.equal(document.querySelector('[aria-current=true]').dataset.id, 'w12')
    assert.deepEqual(f.ids(), ['w10', 'w11', 'w12', 'w13', '::add-workspace', '::scratch-session'])
    assert.equal(document.querySelector('select, [role=menu], [role=combobox], details'), null)
    const button = name => [...document.querySelectorAll('button')].find(b => b.textContent === name)
    await React.act(async () => button('Previous page').click())
    assert.equal(f.ids()[0], 'w5')
    const input = document.querySelector('input')
    const type = async value => React.act(async () => {
      const { HTMLInputElement, Event } = window
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await type('nothing')
    assert.deepEqual(f.ids(), ['::add-workspace', '::scratch-session'])
    await type('WORKSPACE 11')
    assert.deepEqual(f.ids(), ['w11', '::add-workspace', '::scratch-session'])
    f.rows()[0].focus()
    f.rows()[0].dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    assert.equal(document.activeElement, f.rows().at(-1))
    await React.act(async () => f.rows()[0].click())
    assert.deepEqual(f.picks, ['w11'])
    assert.equal(f.creations, 0)
    f.props.open = false
    await f.render()
    f.props.open = true
    await f.render()
    await React.act(async () => f.requests[1].resolve(null))
    assert.equal(document.querySelector('input').value, '')
    f.props.anchorRef = undefined
    await f.render()
    assert.equal(anchor.getAttribute('aria-haspopup'), 'menu')
  } finally { await f.close() }
})
