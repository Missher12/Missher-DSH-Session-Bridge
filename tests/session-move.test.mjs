import assert from 'node:assert/strict'
import { it } from 'node:test'
import { registerSessionMoveRoute } from '../lib/session-move-route.js'
import { moveSessionRequest } from '../lib/session-move-wire.js'

it('drains an admitted move while the route is being removed', async () => {
  let route
  let dispose
  const controller = { async moveSession() {} }
  const ctx = {
    inject(_names, callback) { callback(this) },
    get: key => key === 'sessionController' ? controller : {
      fetch: { register(value) { route = value; return async () => {} } },
    },
    effect(start) { dispose = start() },
  }
  registerSessionMoveRoute(ctx)
  const request = new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
  })
  const body = Promise.withResolvers()
  request.json = () => body.promise
  const admitted = route.fetch(request)
  let closed = false
  const closing = dispose().then(() => { closed = true })
  await new Promise(resolve => setImmediate(resolve))
  const closedBeforeBody = closed
  body.resolve({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })
  assert.equal((await admitted).status, 200)
  await closing
  assert.equal(closedBeforeBody, false)
})

/** Mirrors the Host's SessionLifecycleError: stable code, natural-language message. */
class HostLifecycleError extends Error {
  constructor(code) {
    super(`host refusal for ${code}`)
    this.name = 'SessionLifecycleError'
    this.code = code
  }
}

it('accepts exactly a confirmed Session and Workspace identity', () => {
  assert.deepEqual(moveSessionRequest({ sessionId: 'session-one', targetWorkspaceId: 'workspace-two', confirmed: true }),
    { sessionId: 'session-one', targetWorkspaceId: 'workspace-two' })
  for (const value of [
    null,
    {},
    { sessionId: 'one', targetWorkspaceId: 'two' },
    { sessionId: 'one', targetWorkspaceId: 'two', confirmed: false },
    { sessionId: '/private/tmp/log', targetWorkspaceId: 'two', confirmed: true },
    { sessionId: 'one', targetWorkspaceId: '../escape', confirmed: true },
    { sessionId: 'one', targetWorkspaceId: 'two', confirmed: true, path: '/tmp' },
  ]) {
    assert.throws(() => moveSessionRequest(value))
  }
})

it('reports an unsupported Host and never moves through a guessed path', async () => {
  let route
  let bundled
  const cleanups = []
  let unregistered = false
  const controller = {}
  const ctx = {
    inject(names, callback) { assert.deepEqual(names, ['connection', 'sessionController']); callback(this) },
    get: key => key === 'sessionController' ? controller : {
      fetch: { register(value) { route = value; return async () => { unregistered = true } } },
    },
    effect(start) { cleanups.push(start()) },
  }
  registerSessionMoveRoute(ctx, () => bundled)
  const capability = () => route.fetch(new Request('http://localhost' + route.path)).then(response => response.json())
  assert.deepEqual(await capability(), { supported: false, reason: 'session/move-unsupported' })
  const send = value => route.fetch(new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
  }))
  assert.equal((await send({ sessionId: 'one', targetWorkspaceId: 'two' })).status, 400)
  const unsupported = await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })
  assert.equal(unsupported.status, 501)
  assert.equal((await unsupported.json()).error.code, 'session/move-unsupported')
  controller.moveSession = true
  assert.deepEqual(await capability(), { supported: false, reason: 'session/move-unsupported' })
  const moves = []
  bundled = { canMove: false, async moveSession() { assert.fail('unready move adapter called') } }
  assert.equal((await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })).status, 501)
  bundled = { canMove: true, async moveSession(...args) { moves.push(['plugin', ...args]) } }
  assert.deepEqual(await capability(), { supported: true, backend: 'bridge-jsonl' })
  assert.equal((await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })).status, 200)
  assert.deepEqual(moves.splice(0), [['plugin', 'one', 'two']])
  controller.moveSession = async (sessionId, targetWorkspaceId) => { moves.push([sessionId, targetWorkspaceId]) }
  assert.deepEqual(await capability(), { supported: true, backend: 'host' })
  assert.deepEqual(moves, [], 'capability lookup must never move a session')
  const response = await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true, value: { sessionId: 'one', targetWorkspaceId: 'two' } })
  assert.deepEqual(moves, [['one', 'two']])
  for (const code of ['session/move-active', 'session/move-busy', 'session/move-same-workspace']) {
    controller.moveSession = async () => { throw new HostLifecycleError(code) }
    const refused = await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })
    assert.equal(refused.status, 409)
    assert.equal((await refused.json()).error.code, code, 'the Host code field must survive the route, not just its message')
  }
  controller.moveSession = async () => { throw new Error('session/move-busy') }
  assert.equal((await (await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })).json()).error.code, 'session/move-busy',
    'older Hosts that only embed the code in the message remain supported')
  for (const code of ['session/move-not-found', 'session/move-target-missing']) {
    controller.moveSession = async () => { throw new HostLifecycleError(code) }
    assert.equal((await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })).status, 404)
  }
  for (const cleanup of cleanups) await cleanup()
  assert.equal(unregistered, true)
  assert.equal((await send({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true })).status, 409)
})

it('moves the working root with the host dialect and completes an interrupted attach without duplicating the change', async t => {
  const { mkdtemp, rm, realpath } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { SessionWorkspaceMoves } = await import('../lib/session-workspace-moves.js')
  const path = await realpath(await mkdtemp(join(tmpdir(), 'bridge-workspace-')))
  t.after(() => rm(path, { recursive: true, force: true }))
  for (const directoryEvent of ['workspace-root/change', 'working-directory/change']) {
    const members = new Set()
    let fail = true
    const target = {
      id: 'target', path,
      async attachSession(id) {
        if (fail) throw new Error('interrupt')
        members.add(id)
      },
    }
    const previous = directoryEvent === 'workspace-root/change' ? 'working-directory/change' : 'workspace-root/change'
    const events = [{ type: previous, data: { cwd: path } }]
    let closed = 0, flushed = 0
    const moves = new SessionWorkspaceMoves({
      directoryEvent,
      workspace: {
        get: id => id === target.id ? target : undefined,
        list: () => [target],
        requireTable: () => ({ get: () => ({ sessionIds: [...members] }) }),
        enqueueOperation: action => action(),
      },
      journal: { writeMove: async () => {} },
      assertIdle: async () => {},
      openWriter: async () => ({
        header: { id: 's', cwd: tmpdir() },
        read: async () => ({ events }),
        append: async batch => events.push(...batch),
        flush: async () => { flushed++ },
        close: async () => { closed++ },
      }),
    })
    await assert.rejects(moves.complete('s', target.id), /move-cleanup-pending/)
    assert.equal(moves.isPending('s'), true)
    fail = false
    await moves.complete('s', target.id)
    assert.equal(moves.completedWorkspace('s'), target)
    assert.equal(events.length, 2)
    assert.equal(events[1].type, directoryEvent)
    assert.equal(events[1].seq, 1)
    assert.equal(events[1].data.cwd, path)
    assert.equal(flushed, 1)
    assert.equal(closed, 2)
  }
})

it('waits for the same lifecycle lock recovery on a move without replaying a request', async () => {
  let route, adapter, checks = 0, moves = 0
  registerSessionMoveRoute({
    inject(_names, callback) { callback(this) },
    get: key => key === 'sessionController' ? {} : {
      fetch: { register(value) { route = value; return async () => {} } },
    },
    effect(start) { start() },
  }, Object.assign(() => adapter, {
    async ready(kind) {
      assert.equal(kind, 'move')
      if (++checks === 1) throw new Error('session/move-busy')
      adapter = { canMove: true, async moveSession() { moves++ } }
    },
  }))
  const post = () => route.fetch(new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'one', targetWorkspaceId: 'two', confirmed: true }),
  }))
  assert.equal((await (await post()).json()).error.code, 'session/move-busy')
  assert.equal(moves, 0)
  assert.equal((await post()).status, 200)
  assert.equal(moves, 1)
})

it('reads the default environment directory and retains the selected execution host', async () => {
  const { SessionWorkspaceMoves } = await import('../lib/session-workspace-moves.js')
  const { workspaceDirectory } = await import('../lib/workspace-directory.js')
  const target = { id: 'target', defaultEnvironmentId: 'env', async attachSession() {} }
  const workspace = {
    get: () => target, list: () => [], enqueueOperation: fn => fn(),
    environments: { mainDirectory(id) { assert.equal(id, 'env'); return process.cwd() } },
  }
  assert.throws(() => workspaceDirectory({}, { ...target, path: '/stale' }))
  const host = { id: 'build', cwd: '/remote' }
  const events = [{ type: 'workspace-root/change', data: { cwd: '/previous', host } }]
  const moves = new SessionWorkspaceMoves({
    explicitMembership: true, directoryEvent: 'workspace-root/change', workspace,
    assertIdle: async () => {}, journal: { writeMove: async () => {} },
    openWriter: async () => ({
      read: async () => ({ events }), append: async batch => events.push(...batch),
      flush: async () => {}, close: async () => {},
    }),
  })
  await moves.complete('single', target.id)
  await moves.complete('single', target.id)
  assert.equal(events.length, 2)
  assert.deepEqual(events[1].data, { cwd: process.cwd(), host })
})
