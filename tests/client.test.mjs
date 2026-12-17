import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { it } from 'node:test'

const source = readFileSync(new URL('../lib/client/index.js', import.meta.url), 'utf8')
let client
let request
runInNewContext(source, { AbortController, AbortSignal, fetch: (...args) => request(...args), window: { __ModuleLoader__: { load({ factory }) {
  client = factory(id => {
    if (['react', 'react/jsx-runtime', '@deepseek-ai/dsh-client-ui-primitives'].includes(id)) return {}
    throw new Error(`Unapproved runtime import: ${id}`)
  })
} } } })


/* The chip/panel behaviour lives in tests/chip-panel.test.mjs, which drives the
   real React renderer and jsdom; this file stays dependency-free. */

it('adopts the canonical workspace in the client store before navigation, without any disposable session', async () => {
  const calls = []
  request = async (path, options) => {
    calls.push([path, JSON.parse(options.body).title])
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.method, 'POST')
    return Response.json({ ok: true, value: { workspaceId: 'workspace-one', path: '/private/tmp/dsh-scratch', title: '不在工作区' } })
  }
  const ctx = {
    workspaces: { async create({ path }) { calls.push(['adopt', path]); return { workspaceId: 'workspace-one' } } },
    uiWorkspace: { pickDirectory: async () => null },
  }
  const injected = client.scratchPickerInjected(ctx)
  assert.deepEqual(await injected.startScratchSession('不在工作区'), { workspaceId: 'workspace-one' })
  assert.deepEqual(calls, [
    ['api/session-bridge/ensure-workspace', '不在工作区'], ['adopt', '/private/tmp/dsh-scratch'],
  ])
  assert.equal(await injected.pickDirectory(), null)
  const controller = new AbortController()
  request = async (path, options) => {
    assert.equal(path, 'api/session-bridge/ensure-workspace')
    assert.equal(options.method, undefined)
    assert.equal(options.signal, controller.signal)
    assert.equal(options.cache, 'no-store')
    return Response.json({ ok: true, value: { workspaceId: 'workspace-one', path: '/private/tmp/dsh-scratch', title: 'Renamed scratch' } })
  }
  assert.equal(await injected.findScratchWorkspace(controller.signal), 'workspace-one')
  request = async () => Response.json({ ok: true, value: null })
  assert.equal(await injected.findScratchWorkspace(controller.signal), null)
  assert.equal(calls.length, 2, 'lookup never adopts or creates a workspace')
})

it('keeps Host failures visible and never proceeds to workspace navigation', async () => {
  request = async () => Response.json({ ok: false, error: { message: 'directory denied' } })
  const ctx = {
    workspaces: { create() { assert.fail('failed request must not be adopted') } },
    uiWorkspace: {},
  }
  await assert.rejects(client.scratchPickerInjected(ctx).startScratchSession('Scratch'), /directory denied/)
})

it('uses the client store return type directly for normal directory adoption', async () => {
  const view = { workspaceId: 'ordinary', title: 'Project', path: '/project' }
  const ctx = { workspaces: { create: async () => view }, uiWorkspace: {} }
  assert.equal(await client.scratchPickerInjected(ctx).createWorkspace({ path: '/project' }), view)
})

it('copies the chosen sidebar row ID, cwd and bridge reference without opening that session', async () => {
  const copied = []
  const actions = client.createSessionCopyActions({ list: { getSnapshot: () => ({ byId: {
    archived: { cwd: '/projects/archived' }, current: { cwd: '/projects/current' },
  } }) } }, async value => { copied.push(value); return 'copied' })
  for (const kind of ['id', 'cwd', 'bridge']) await actions.copy(kind, 'archived')
  assert.deepEqual(copied, ['archived', '/projects/archived', '/bridge archived '])
  assert.equal(actions.getSnapshot().success, true)
  actions.dismiss()
  assert.equal(actions.getSnapshot(), null)
  actions.dispose()
})

it('keeps identity actions in the sidebar without a header control or identity overlay', () => {
  const registrations = []
  client.apply({
    effect() {},
    locale: { register: () => () => {} },
    uiWorkspace: {},
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], archivedSessionIds: [] }), subscribe: () => () => {} } },
    slots: {
      inject(_name, register) { register() },
      register(options, component) { registrations.push({ ...options, component }); return () => {} },
    },
  })
  assert.equal(registrations.filter(entry => entry.name === 'conversation.session.header.actions').length, 0)
  assert.equal(registrations.filter(entry => entry.id === 'session-bridge-identity-panel').length, 0)
  const copies = registrations.filter(entry => entry.name === 'sidebar.workspaces.session.menu.item'
    && (entry.id === 'session-id' || entry.id.startsWith('dsh-session-bridge.copy-')))
  assert.deepEqual(copies.map(entry => entry.id), [
    'session-id', 'dsh-session-bridge.copy-cwd', 'dsh-session-bridge.copy-bridge',
  ])
  assert.ok(copies[0].priority > 0, 'the native entry at priority zero wins the shared slot')
  for (const entry of copies) {
    assert.equal(typeof entry.component, 'function')
    assert.equal(typeof entry.inject().copyReference, 'function')
  }
  assert.equal(registrations.filter(entry => entry.id === 'session-bridge-picker').length, 1)
  assert.equal(registrations.filter(entry => entry.id === 'dsh-session-bridge.copy-notice').length, 1)
  assert.equal(registrations.filter(entry => entry.id === 'dsh-session-bridge.delete-dialog').length, 1)
  assert.equal(registrations.filter(entry => entry.id === 'dsh-session-bridge.move').length, 0)
  assert.equal(registrations.filter(entry => entry.id === 'dsh-session-bridge.move-dialog').length, 0)
  assert.equal(registrations.filter(entry => entry.id === 'dsh-session-bridge.move-toast').length, 1)
})

it('copies fresh moved paths, and does not write stale cache when projection lookup fails', async () => {
  const copied = [], reads = []
  let fail = false
  const remote = { async projections({ sessionId }, signal) {
    signal.throwIfAborted()
    reads.push(sessionId)
    return fail ? { ok: false } : { ok: true, value: { kind: 'sequenced', values: { workingDirectory: '/Crodis' } } }
  } }
  const actions = client.createSessionCopyActions({ list: { getSnapshot: () => ({ byId: { moved: { cwd: '/old' } } }) } },
    async value => { copied.push(value); return 'copied' }, () => remote)
  await actions.copy('id', 'moved')
  await actions.copy('cwd', 'moved')
  fail = true
  await actions.copy('cwd', 'moved')
  assert.deepEqual(copied, ['moved', '/Crodis'])
  assert.deepEqual(reads, ['moved', 'moved'])
  assert.equal(actions.getSnapshot().key, 'menu.cwdUnavailable')
})

it('reports a missing cwd or clipboard rejection without inventing a directory', async () => {
  const copied = []
  const actions = client.createSessionCopyActions({ list: { getSnapshot: () => ({ byId: {} }) } },
    async value => { copied.push(value); throw new Error('clipboard denied') })
  await actions.copy('cwd', 'cold')
  assert.equal(actions.getSnapshot().key, 'menu.cwdUnavailable')
  assert.deepEqual(copied, [])
  await actions.copy('id', 'cold')
  assert.deepEqual(copied, ['cold'])
  assert.equal(actions.getSnapshot().key, 'chip.failed')
  actions.dispose()
})

it('suppresses late copy feedback after the plugin is unloaded', async () => {
  let complete
  let notifications = 0
  const actions = client.createSessionCopyActions({ list: { getSnapshot: () => ({ byId: {} }) } },
    () => new Promise(resolve => { complete = resolve }))
  actions.subscribe(() => { notifications++ })
  const pending = actions.copy('id', 'target')
  actions.dispose()
  complete('copied')
  await pending
  assert.equal(notifications, 0)
  assert.equal(actions.getSnapshot(), null)
})

it('owns its stylesheet before insertion and disposes only its own generation', () => {
  const sheets = []
  const document = {
    getElementById: id => sheets.find(sheet => sheet.id === id) ?? null,
    createElement(tag) {
      assert.equal(tag, 'style')
      return { dataset: {}, remove() {
        const index = sheets.indexOf(this)
        if (index !== -1) sheets.splice(index, 1)
      } }
    },
    head: { appendChild(sheet) {
      if (sheet.id === 'dsh-session-bridge-styles') {
        assert.equal(sheet.dataset.plugin, '@missher/dsh-session-bridge')
        assert.equal(sheet.dataset.pluginCss, sheet.id)
      }
      sheets.push(sheet)
    } },
  }
  const peer = document.createElement('style')
  peer.id = 'unrelated-styles'
  peer.dataset.plugin = 'unrelated-plugin'
  document.head.appendChild(peer)
  let exports
  runInNewContext(source, { document, fetch, window: { __ModuleLoader__: { load({ factory }) {
    exports = factory(() => ({}))
  } } } })
  const mount = () => {
    const disposers = []
    exports.apply({
      effect(start) { disposers.push(start()) },
      locale: { register: () => () => {} },
      uiWorkspace: {},
      slots: { inject() {} },
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], archivedSessionIds: [] }), subscribe: () => () => {} } },
    })
    return () => { for (const dispose of disposers.reverse()) dispose() }
  }
  const disposeFirst = mount()
  const first = document.getElementById('dsh-session-bridge-styles')
  const disposeSecond = mount()
  const second = document.getElementById('dsh-session-bridge-styles')
  assert.notEqual(first, second)
  disposeFirst()
  assert.deepEqual(sheets, [peer, second], 'old cleanup must not remove the new sheet or another plugin')
  disposeSecond()
  assert.deepEqual(sheets, [peer])
})


it('requests confirmation for any session; cancel never sends a deletion', async () => {
  let requests = 0
  const actions = client.createSessionDeleteActions(async () => {
    requests++
    return Response.json({ ok: true, value: { sessionId: 'ordinary' } })
  })
  actions.request('ordinary')
  assert.equal(actions.getSnapshot().sessionId, 'ordinary')
  assert.equal(requests, 0)
  actions.dismiss()
  assert.equal(actions.getSnapshot(), null)
  await actions.confirm()
  assert.equal(requests, 0)
})

it('sends the exact confirmed identity once and rejects another deletion while waiting', async () => {
  let finish
  let requests = 0
  const actions = client.createSessionDeleteActions(async (path, options) => {
    requests++
    assert.equal(path, 'api/session-bridge/delete-session')
    assert.deepEqual(JSON.parse(options.body), { sessionId: 'ordinary', confirmed: true })
    assert.equal(options.credentials, 'same-origin')
    return await new Promise(resolve => { finish = resolve })
  })
  actions.request('ordinary')
  const pending = actions.confirm()
  actions.request('other')
  await actions.confirm()
  actions.dismiss()
  assert.equal(actions.getSnapshot().pending, true)
  assert.equal(actions.getSnapshot().sessionId, 'ordinary')
  assert.equal(requests, 1)
  finish(Response.json({ ok: true, value: { sessionId: 'ordinary' } }))
  await pending
  assert.equal(actions.getSnapshot().done, true)
})

it('stops waiting when the deletion reply is late without reporting success or retrying', async t => {
  const deadline = new AbortController()
  t.mock.method(AbortSignal, 'timeout', () => deadline.signal)
  let requests = 0
  let refreshes = 0
  const actions = client.createSessionDeleteActions(async (_path, { signal }) => {
    requests++
    assert.equal(signal, deadline.signal)
    return await new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  }, () => { refreshes++ })
  actions.request('ordinary')
  const pending = actions.confirm()
  deadline.abort()
  await pending
  assert.equal(actions.getSnapshot().pending, false)
  assert.equal(actions.getSnapshot().error, 'delete.unconfirmed')
  await actions.confirm()
  assert.equal(requests, 1)
  assert.equal(refreshes, 0)
  actions.request('other')
  assert.equal(actions.getSnapshot().sessionId, 'other')
  assert.equal(actions.getSnapshot().error, undefined)
})

it('keeps Host failures explicit and suppresses late feedback after unload', async () => {
  let response = Response.json({ ok: false, error: { code: 'session/delete-unsupported' } }, { status: 501 })
  const actions = client.createSessionDeleteActions(async () => response)
  actions.request('ordinary')
  await actions.confirm()
  assert.equal(actions.getSnapshot().error, 'delete.unsupported')
  actions.dismiss()
  actions.request('ordinary')
  response = Response.json({ ok: false, error: { code: 'session/delete-owned' } }, { status: 409 })
  await actions.confirm()
  assert.equal(actions.getSnapshot().error, 'delete.busy')
  actions.dismiss()
  actions.request('ordinary')
  response = Response.json({ ok: true, value: { sessionId: 'ordinary' } })
  const pending = actions.confirm()
  actions.dispose()
  await pending
  assert.equal(actions.getSnapshot(), null)
})

it('turns the archived-only Host refusal into an explicit message', async () => {
  const actions = client.createSessionDeleteActions(async () =>
    Response.json({ ok: false, error: { code: 'session/delete-not-archived' } }, { status: 409 }))
  actions.request('ordinary')
  await actions.confirm()
  assert.equal(actions.getSnapshot().error, 'delete.notArchived')
})

it('distinguishes unsupported deletion from a failed or malformed capability check', async () => {
  const signal = new AbortController().signal
  for (const [body, status, expected] of [
    [{ supported: true }, 200, 'supported'], [{ supported: false }, 200, 'unsupported'],
    [{ supported: 'true' }, 200, 'error'], [{}, 200, 'error'], [null, 200, 'error'],
    [{ supported: true }, 403, 'error'], [{ supported: false }, 500, 'error'],
  ]) {
    const result = await client.readSessionDeleteCapability(signal, async (path, options) => {
      assert.equal(path, 'api/session-bridge/delete-session')
      assert.equal(options.method, undefined, 'a capability probe cannot delete')
      assert.equal(options.signal, signal)
      assert.equal(options.cache, 'no-store')
      return Response.json(body, { status })
    })
    assert.equal(result, expected)
  }
  assert.equal(await client.readSessionDeleteCapability(signal, async () => new Response('Unavailable', { status: 501 })), 'unsupported')
  await assert.rejects(client.readSessionDeleteCapability(signal, async () => new Response('not JSON')))
  await assert.rejects(client.readSessionDeleteCapability(signal, async () => { throw new Error('network unavailable') }))
})

it('reports text-only POST 501 and blocks repeated confirmation until the dialog is reopened', async () => {
  let sends = 0
  const actions = client.createSessionDeleteActions(async () => {
    sends++
    return new Response('Unsupported', { status: 501 })
  })
  actions.request('ordinary')
  await actions.confirm()
  await actions.confirm()
  assert.equal(sends, 1)
  assert.equal(actions.getSnapshot().error, 'delete.unsupported')
  actions.dismiss()
  assert.equal(actions.getSnapshot(), null)
})

it('refreshes Session summaries after a confirmed deletion', async () => {
  let refreshed = 0
  const actions = client.createSessionDeleteActions(
    async () => Response.json({ ok: true, value: { sessionId: 'ordinary' } }),
    () => { refreshed += 1 },
  )
  actions.request('ordinary')
  await actions.confirm()
  assert.equal(refreshed, 1)
})

it('sends only when a drag target calls moveTo and refreshes after success', async () => {
  let requests = 0
  let refreshed = 0
  const actions = client.createSessionMoveActions(async (path, options) => {
    requests += 1
    assert.equal(path, 'api/session-bridge/move-session')
    assert.deepEqual(JSON.parse(options.body), { sessionId: 'ordinary', targetWorkspaceId: 'workspace-two', confirmed: true })
    assert.equal(options.credentials, 'same-origin')
    return Response.json({ ok: true, value: { sessionId: 'ordinary', targetWorkspaceId: 'workspace-two' } })
  }, () => { refreshed += 1 })
  assert.equal(actions.getSnapshot(), null)
  await actions.moveTo('ordinary', 'workspace-two')
  assert.equal(requests, 1)
  assert.equal(actions.getSnapshot().phase, 'done')
  assert.equal(refreshed, 1)
})
it('shows the Host refusal reason and permits a later drag retry', async () => {
  let response = Response.json({ ok: false, error: { code: 'session/move-active' } }, { status: 409 })
  let refreshed = 0
  const actions = client.createSessionMoveActions(async () => response, () => { refreshed += 1 })
  await actions.moveTo('ordinary', 'workspace-two')
  assert.equal(actions.getSnapshot().phase, 'error')
  assert.equal(actions.getSnapshot().error, 'move.active')
  assert.equal(refreshed, 0)
  response = Response.json({ ok: true, value: { sessionId: 'ordinary', targetWorkspaceId: 'workspace-two' } })
  await actions.moveTo('ordinary', 'workspace-two')
  assert.equal(actions.getSnapshot().phase, 'done')
  assert.equal(refreshed, 1)
})

for (const stage of ['response headers', 'response body']) {
  it(`times out a move waiting for ${stage} and accepts the next drag`, async t => {
    const deadline = new AbortController()
    t.mock.method(AbortSignal, 'timeout', () => deadline.signal)
    const stalled = Promise.withResolvers()
    let requests = 0
    let refreshed = 0
    const reply = () => Response.json({ ok: true, value: { sessionId: 'second', targetWorkspaceId: 'workspace-three' } })
    const actions = client.createSessionMoveActions(async (_path, { signal }) => {
      if (++requests > 1) return reply()
      stalled.resolve()
      assert(signal instanceof AbortSignal)
      const waitForAbort = () => new Promise((_resolve, reject) => {
        if (signal.aborted) reject(signal.reason)
        else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
      return stage === 'response headers' ? await waitForAbort() : { ok: true, status: 200, json: waitForAbort }
    }, () => { refreshed++ })
    const pending = actions.moveTo('first', 'workspace-two')
    await stalled.promise
    deadline.abort(new DOMException('Timed out', 'TimeoutError'))
    await pending
    assert.equal(actions.getSnapshot().error, 'move.unconfirmed')
    assert.equal(requests, 1)
    assert.equal(refreshed, 0)
    t.mock.restoreAll()
    await actions.moveTo('second', 'workspace-three')
    assert.equal(requests, 2)
    assert.equal(actions.getSnapshot().phase, 'done')
    assert.equal(refreshed, 1)
  })
}

it('releases a pending move on unload and ignores a late success receipt', async () => {
  const reply = Promise.withResolvers()
  let signal
  let refreshed = 0
  const actions = client.createSessionMoveActions((_path, options) => {
    signal = options.signal
    return reply.promise
  }, () => { refreshed++ })
  const pending = actions.moveTo('first', 'workspace-two')
  actions.dispose()
  assert.equal(signal.aborted, true)
  reply.resolve(Response.json({ ok: true, value: { sessionId: 'first', targetWorkspaceId: 'workspace-two' } }))
  await pending
  assert.equal(actions.getSnapshot(), null)
  assert.equal(refreshed, 0)
})

it('clears only the still-selected deleted conversation on a matching success reply', async () => {
  for (const mode of ['current', 'different', 'switched', 'rejected', 'mismatch', 'unloaded', 'unavailable']) {
    let selected = mode === 'different' ? 'other' : 'victim'
    let clears = 0, refreshes = 0
    const uiWorkspace = {
      get mainReference() { return { sessionId: selected } },
      selection: { getSnapshot: () => ({ sessionId: selected }) },
      clearMain() { clears++ },
    }
    if (mode === 'unavailable') delete uiWorkspace.clearMain
    let actions
    client.apply({
      uiWorkspace, workspaces: { list: {} },
      sessions: { refresh: () => { refreshes++ }, list: {} },
      slots: {
        inject(_slot, bind) { bind() },
        register(options) {
          if (options.name === 'shell.overlay' && options.inject) {
            actions ??= options.inject().deleteActions
          }
          return () => {}
        },
      },
      effect() {},
    })
    const pending = Promise.withResolvers()
    request = () => pending.promise
    actions.request('victim')
    const confirmation = actions.confirm()
    if (mode === 'switched') selected = 'other'
    if (mode === 'unloaded') actions.dispose()
    pending.resolve(Response.json({ ok: mode !== 'rejected', value: { sessionId: mode === 'mismatch' ? 'other' : 'victim' } }))
    await confirmation
    assert.equal(clears, mode === 'current' ? 1 : 0, mode)
    assert.equal(refreshes, ['rejected', 'mismatch', 'unloaded'].includes(mode) ? 0 : 1, mode)
  }
})

it('uses the session cwd when the directory projection is explicitly null', async () => {
  const list = { getSnapshot: () => ({ byId: {
    known: { cwd: '/example', projectionValues: { workingDirectory: null } },
    missing: { projectionValues: { workingDirectory: null } },
  } }) }
  const remote = { projections: async () => ({
    ok: true, value: { kind: 'sequenced', values: { workingDirectory: null } },
  }) }
  for (const reader of [undefined, remote]) {
    const copied = []
    const actions = client.createSessionCopyActions({ list },
      async text => { copied.push(text); return 'copied' }, () => reader)
    await actions.copy('cwd', 'known')
    await actions.copy('cwd', 'missing')
    assert.deepEqual(copied, ['/example'])
    assert.equal(actions.getSnapshot().key, 'menu.cwdUnavailable')
    actions.dispose()
  }
})
