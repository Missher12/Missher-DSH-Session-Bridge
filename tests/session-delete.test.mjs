import assert from 'node:assert/strict'
import { it } from 'node:test'
import { registerSessionDeleteRoute } from '../lib/session-delete-route.js'
import { deletionSessionId } from '../lib/session-delete-wire.js'

/** Mirrors the Host's SessionLifecycleError: stable code, natural-language message. */
class HostLifecycleError extends Error {
  constructor(code) {
    super(`host refusal for ${code}`)
    this.name = 'SessionLifecycleError'
    this.code = code
  }
}

it('requires explicit confirmation and never accepts a storage path', () => {
  assert.equal(deletionSessionId({ sessionId: 'session-one', confirmed: true }), 'session-one')
  for (const value of [null, {}, { sessionId: 'one' }, { sessionId: 'one', confirmed: false },
    { sessionId: '/private/tmp/log', confirmed: true }, { sessionId: 'one', confirmed: true, path: '/tmp' }]) {
    assert.throws(() => deletionSessionId(value))
  }
})

it('reports an unsupported Host without inventing a private deletion path', async () => {
  let route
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
  registerSessionDeleteRoute(ctx)
  const capability = () => route.fetch(new Request('http://localhost' + route.path)).then(response => response.json())
  assert.deepEqual(await capability(), { supported: false, reason: 'session/delete-unsupported' })
  const send = value => route.fetch(new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
  }))
  assert.equal((await send({ sessionId: 'one' })).status, 400)
  const unsupported = await send({ sessionId: 'one', confirmed: true })
  assert.equal(unsupported.status, 501)
  assert.equal((await unsupported.json()).error.code, 'session/delete-unsupported')
  controller.deleteArchivedSession = true
  assert.deepEqual(await capability(), { supported: false, reason: 'session/delete-unsupported' })
  assert.equal((await send({ sessionId: 'one', confirmed: true })).status, 501,
    'a non-callable property must not be advertised or attempted as a deletion API')
  const deleted = []
  controller.deleteArchivedSession = async id => { deleted.push(id) }
  assert.deepEqual(await capability(), { supported: true, backend: 'host-archived' })
  assert.deepEqual(deleted, [], 'capability lookup must never delete a session')
  assert.equal((await (await send({ sessionId: 'one', confirmed: true })).json()).ok, true)
  assert.deepEqual(deleted, ['one'])
  for (const code of ['session/delete-active', 'session/delete-owned', 'session/delete-has-children', 'session/delete-not-archived', 'session/delete-cleanup-pending']) {
    controller.deleteArchivedSession = async () => { throw new HostLifecycleError(code) }
    const response = await send({ sessionId: 'one', confirmed: true })
    assert.equal(response.status, 409)
    assert.equal((await response.json()).error.code, code, 'the Host code field must survive the route, not just its message')
  }
  controller.deleteArchivedSession = async () => { throw new Error('session/delete-busy') }
  assert.equal((await (await send({ sessionId: 'one', confirmed: true })).json()).error.code, 'session/delete-busy',
    'older Hosts that only embed the code in the message remain supported')
  controller.deleteArchivedSession = async () => { throw new HostLifecycleError('session/delete-not-found') }
  assert.equal((await send({ sessionId: 'one', confirmed: true })).status, 404)
  for (const cleanup of cleanups) await cleanup()
  assert.equal(unregistered, true)
  assert.equal((await send({ sessionId: 'one', confirmed: true })).status, 409)
})

it('prefers the full-Session deletion method over the archived-only one', async () => {
  let route
  const calls = []
  const controller = {
    deleteArchivedSession: async id => { calls.push(['archived', id]) },
    deleteSession: async id => { calls.push(['session', id]) },
  }
  const ctx = {
    inject(names, callback) { callback(this) },
    get: key => key === 'sessionController' ? controller : {
      fetch: { register(value) { route = value; return async () => {} } },
    },
    effect(start) { start() },
  }
  registerSessionDeleteRoute(ctx)
  const capability = await (await route.fetch(new Request('http://localhost' + route.path))).json()
  assert.deepEqual(capability, { supported: true, backend: 'host-session' })
  const response = await route.fetch(new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-two', confirmed: true }),
  }))
  assert.equal(response.status, 200)
  assert.deepEqual(calls, [['session', 'session-two']], 'the broader Host transaction must win')
})

it('prefers the reviewed companion over an advertised Host deletion method', async () => {
  let route
  let companion
  const calls = []
  const controller = {}
  const ctx = {
    inject(names, callback) { callback(this) },
    get: key => key === 'sessionController' ? controller : {
      fetch: { register(value) { route = value; return async () => {} } },
    },
    effect(start) { start() },
  }
  registerSessionDeleteRoute(ctx, () => companion)
  const capability = () => route.fetch(new Request('http://localhost' + route.path)).then(r => r.json())
  assert.equal((await capability()).supported, false)
  companion = { async deleteSession(id) { calls.push(['companion', id]) } }
  assert.deepEqual(await capability(), { supported: true, backend: 'bridge-jsonl' })
  const remove = () => route.fetch(new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-one', confirmed: true }),
  }))
  assert.equal((await remove()).status, 200)
  controller.deleteSession = async id => { calls.push(['host', id]) }
  assert.equal((await capability()).backend, 'bridge-jsonl')
  assert.equal((await remove()).status, 200)
  assert.deepEqual(calls, [['companion', 'session-one'], ['companion', 'session-one']])
})

it('never falls back to the known unsafe lifecycle 0.1.0 while its companion is unavailable', async () => {
  let route, companion
  let unsafeCalls = 0
  const inLineage = (_id, operation) => operation()
  const lifecycle = { deleteSession: async () => { unsafeCalls++ } }
  // Exact installed 0.1.0 decorator; its closure swallows workspace failures.
  const deleteSession = (sessionId) => inLineage(sessionId, () => lifecycle.deleteSession(sessionId));
  const controller = { deleteSession }
  registerSessionDeleteRoute({
    inject(_names, callback) { callback(this) },
    get: key => key === 'sessionController' ? controller : {
      fetch: { register(value) { route = value; return () => {} } },
    },
    effect(start) { start() },
  }, () => companion)
  const remove = () => route.fetch(new Request('http://localhost' + route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-legacy', confirmed: true }),
  }))
  assert.equal((await (await route.fetch(new Request('http://localhost' + route.path))).json()).supported, false)
  assert.equal((await remove()).status, 501)
  companion = { async deleteSession() { throw new Error('session/delete-cleanup-pending') } }
  const response = await remove()
  assert.equal(response.status, 409)
  assert.equal((await response.json()).error.code, 'session/delete-cleanup-pending')
  companion = undefined
  assert.equal((await remove()).status, 501)
  assert.equal(unsafeCalls, 0)
})

it('waits for deletion recovery on the first menu probe without starting a deletion', async () => {
  let route
  let available
  const init = Promise.withResolvers()
  const ctx = {
    inject(names, callback) { callback(this) },
    get: key => key === 'sessionController' ? {} : {
      fetch: { register(value) { route = value; return async () => {} } },
    },
    effect(start) { start() },
  }
  registerSessionDeleteRoute(ctx, Object.assign(() => available, { ready: () => init.promise }))
  const probe = route.fetch(new Request('http://localhost' + route.path))
  await Promise.resolve()
  available = { deleteSession: () => assert.fail('capability checks must be read-only') }
  init.resolve()
  assert.deepEqual(await (await probe).json(), { supported: true, backend: 'bridge-jsonl' })
})

it('keeps unknown persistence implementations outside the permanent deletion adapter', async () => {
  const { JsonlDeletion } = await import('../lib/session-deletion.js')
  const ctx = { get: () => ({}) }
  assert.throws(() => new JsonlDeletion(ctx), /session\/delete-unsupported/)
})

it('recognizes only the 0.3.0-rc.2 log generations and temporary files in the configured encoding', async () => {
  const { isRc2SessionFile } = await import('../lib/session-lifecycle-host.js')
  for (const [compression, suffix] of [['none', ''], ['zstd', '.zstd']]) {
    for (const generation of ['', '.v1', '.v2', '.v3', '.v4']) {
      assert(isRc2SessionFile('session' + generation + '.jsonl' + suffix, compression))
    }
    assert(isRc2SessionFile('session.migration.0123456789abcdef.jsonl' + suffix + '.tmp', compression))
    assert(isRc2SessionFile('session.v4.jsonl' + suffix + '.0123456789ab.tmp', compression))
    for (const name of ['session.v0', 'session.v04', 'session.v5', 'backup']) {
      assert(!isRc2SessionFile(name + '.jsonl' + suffix, compression))
    }
    assert(!isRc2SessionFile('session.jsonl' + (suffix ? '' : '.zstd'), compression))
    assert(!isRc2SessionFile('session.migration.unknown.jsonl' + suffix + '.tmp', compression))
  }
  assert(!isRc2SessionFile('session.jsonl', undefined))
})

it('admits only the reviewed 0.3 JSONL versions for deletion and refuses moves without the reviewed directory service', async t => {
  const { mkdtemp, rm, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { supportsBundledMovement } = await import('../lib/session-lifecycle-host.js')
  const folder = await mkdtemp(join(tmpdir(), 'bridge-compat-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const installAnchor = join(folder, 'package.json')
  const ctx = { get: key => key === 'profileContext' ? { installAnchor } : undefined }
  for (const version of ['0.3.0-rc.2', '0.3.0-rc.3', '0.3.0-rc.4']) {
    await writeFile(installAnchor, JSON.stringify({ version }))
    assert.equal(await supportsBundledMovement(ctx, true), false)
    await assert.rejects(supportsBundledMovement(ctx, false), /session\/delete-unsupported/)
  }
  for (const version of ['0.3.0-rc.1', '0.3.0-rc.30', '0.3.0-rc.4-dev', '0.3.0-rc.5', '0.3.0', '0.2.2-rc.5']) {
    await writeFile(installAnchor, JSON.stringify({ version }))
    await assert.rejects(supportsBundledMovement(ctx, true), /session\/delete-unsupported/)
  }
})

// Catch a Host upgrade that still typechecks but would disable the menu.
// Full service identity, writer ownership and restart checks run in check-session-deletion-web.
if (process.env.DSH_SDK_CHECKOUT) {
  const { join } = await import('node:path')
  const { existsSync, readFileSync } = await import('node:fs')
  const installAnchor = join(process.env.DSH_SDK_CHECKOUT, 'apps/cli/package.json')
  if (existsSync(installAnchor)) {
    const { name, version } = JSON.parse(readFileSync(installAnchor, 'utf8'))
    if (name === '@deepseek-ai/dsh' && (version.startsWith('0.3.') || version.startsWith('0.4.'))) {
      it(`keeps deletion available for the reviewed JSONL services on the target DSH ${version}`, async () => {
        const { supportsBundledMovement } = await import('../lib/session-lifecycle-host.js')
        const ctx = { get: key => key === 'profileContext' ? { installAnchor } : undefined }
        // Only the version check runs here. No directory service is supplied.
        const family = version.startsWith('0.3.') ? undefined : version.startsWith('0.4.0-') ? '0.4.0' : '0.4.1-alpha.1'
        assert.equal(await supportsBundledMovement(ctx, true, family), false)
      })
    }
  }
}

it('shares a fresh admission check after startup lock contention and never retries an unknown host', async () => {
  const { registerSessionDeletion } = await import('../lib/session-deletion.js')
  let attempts = 0
  let dispose
  const blocker = Object.assign(new Error('locked'), { name: 'SessionAlreadyOwnedError' })
  const scope = {
    get(name) {
      if (name === 'sessionPersistence') {
        if (++attempts === 1) throw blocker
        throw new Error('session/delete-unsupported')
      }
      return {}
    },
    inject(names, callback) { callback(this) },
    effect(start) { dispose = start() },
  }
  const lifecycle = registerSessionDeletion(scope)
  await assert.rejects(lifecycle.ready(), /session\/delete-busy/)
  assert.equal(attempts, 1)
  assert.equal(lifecycle(), undefined)
  await Promise.all(Array.from({ length: 8 }, () => lifecycle.ready()))
  assert.equal(attempts, 2)
  assert.equal(lifecycle(), undefined, 'unrecognized services must still be refused')
  await lifecycle.ready()
  assert.equal(attempts, 2, 'unsupported is permanent for this composition')
  await dispose()
})

it('does not reinitialize a disposed companion when an earlier startup lease was busy', async () => {
  const { registerSessionDeletion } = await import('../lib/session-deletion.js')
  let dispose
  let attempts = 0
  const scope = {
    get(name) {
      if (name === 'sessionPersistence') {
        attempts++
        throw Object.assign(new Error('locked'), { name: 'SessionAlreadyOwnedError' })
      }
      return {}
    },
    inject(names, callback) { callback(this) },
    effect(start) { dispose = start() },
  }
  const lifecycle = registerSessionDeletion(scope)
  await dispose()
  await lifecycle.ready()
  assert.equal(attempts, 1)
  assert.equal(lifecycle(), undefined)
})

it('keeps the 0.4 reservation and 0.3 writer adapters bound to their own exact releases', async t => {
  const { mkdtemp, rm, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { supportsBundledMovement } = await import('../lib/session-lifecycle-host.js')
  const folder = await mkdtemp(join(tmpdir(), 'bridge-reservation-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const installAnchor = join(folder, 'package.json')
  const ctx = { get: key => key === 'profileContext' ? { installAnchor } : undefined }
  for (const version of [
    '0.3.0-rc.4', '0.4.0-rc.10', '0.4.0-rc.1-dev', '0.4.0-rc.20', '0.4.0-rc.3', '0.4.0',
    '0.4.1-alpha.10', '0.4.1-alpha.1-dev', '0.4.1-alpha.2', '0.4.1', '0.5.0',
  ]) {
    await writeFile(installAnchor, JSON.stringify({ version }))
    for (const family of ['0.4.0', '0.4.1-alpha.1']) {
      await assert.rejects(supportsBundledMovement(ctx, true, family), /session\/delete-unsupported/)
    }
  }
  for (const [version, family, mismatch] of [
    ['0.4.0-rc.1', '0.4.0', '0.4.1-alpha.1'],
    ['0.4.0-rc.2', '0.4.0', '0.4.1-alpha.1'],
    ['0.4.1-alpha.1', '0.4.1-alpha.1', '0.4.0'],
  ]) {
    await writeFile(installAnchor, JSON.stringify({ version }))
    await assert.rejects(supportsBundledMovement(ctx, true), /session\/delete-unsupported/)
    await assert.rejects(supportsBundledMovement(ctx, false, family), /session\/delete-unsupported/)
    await assert.rejects(supportsBundledMovement(ctx, true, mismatch), /session\/delete-unsupported/)
    assert.equal(await supportsBundledMovement(ctx, true, family), false, 'no moves without the exact projection')
  }
})

it('rechecks temporary storage failures without caching unsupported or replaying a POST', async () => {
  const { registerSessionDeletion } = await import('../lib/session-deletion.js')
  let route, dispose, attempts = 0
  const scope = {
    inject(_names, callback) { callback(this) },
    effect(start, label) {
      const stop = start()
      if (label.includes('companion')) dispose = stop
    },
    get(name) {
      if (name === 'connection') return { fetch: { register(value) { route = value; return async () => {} } } }
      if (name === 'sessionPersistence') {
        attempts++
        if (attempts <= 3) throw Object.assign(new Error('open lock'), { code: 'EACCES' })
      }
      return {}
    },
  }
  const lifecycle = registerSessionDeletion(scope)
  registerSessionDeleteRoute(scope, lifecycle)
  const request = (body) => route.fetch(new Request('http://localhost' + route.path, body && {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }))
  const blocked = await request({ sessionId: 'temporary', confirmed: true })
  assert.equal(blocked.status, 409)
  assert.equal((await blocked.json()).error.code, 'session/delete-unavailable')
  const probes = await Promise.all(Array.from({ length: 8 }, () => request()))
  assert(probes.every(r => r.status === 409))
  assert.equal(attempts, 2, 'concurrent requests must share one recheck')
  await assert.rejects(lifecycle.ready('move'), /session\/move-unavailable/)
  assert.equal(attempts, 3)
  const result = await request()
  assert.deepEqual(await result.json(), { supported: false, reason: 'session/delete-unsupported' })
  const afterRecheck = attempts
  await request()
  assert.equal(attempts, afterRecheck, 'unrecognized services remain blocked')
  assert.equal(lifecycle(), undefined)
  await dispose()
})

it('keeps a local initialization failure distinct from a missing host capability', async () => {
  const { registerSessionDeletion } = await import('../lib/session-deletion.js')
  let calls = 0, stop
  const lifecycle = registerSessionDeletion({
    inject(_names, callback) { callback(this) },
    effect(start) { stop = start() },
    get(name) {
      if (name === 'sessionPersistence') {
        calls++
        throw new SyntaxError('invalid local metadata')
      }
      return {}
    },
  })
  await assert.rejects(lifecycle.ready(), /session\/delete-failed/)
  await assert.rejects(lifecycle.ready(), /session\/delete-failed/)
  assert.equal(calls, 1)
  assert.equal(lifecycle(), undefined)
  await stop()
})

it('does not classify unrecognized files in one session as an unsupported host', async t => {
  const { JsonlDeletion } = await import('../lib/session-deletion.js')
  const { mkdtemp, readFile, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = await mkdtemp(join(tmpdir(), 'bridge-extra-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'extra.txt')
  await writeFile(file, 'keep')
  await assert.rejects(JsonlDeletion.prototype.artifacts.call({
    rc2: true, persistence: { compression: 'zstd' },
  }, dir), /session\/delete-unsafe/)
  assert.equal(await readFile(file, 'utf8'), 'keep')
})

it('protects input between leaving the queue and appearing in a 0.4.1 conversation', async () => {
  const { JsonlDeletion } = await import('../lib/session-deletion.js')
  let disposed = 0
  const values = { inbox: { 'next-turn': [], 'next-step': [] } }
  const adapter = {
    reservationHost: '0.4.1-alpha.1',
    query: { observeSession: async () => ({
      events: [{ type: 'agent/inbox/spliced' }],
      projections: { values },
      [Symbol.dispose]() { disposed++ },
    }) },
  }
  const check = kind => JsonlDeletion.prototype.assertStoredIdle.call(adapter, 'session', kind)
  for (const kind of ['delete', 'move']) {
    values.admitting = { admitting: [{ id: 1 }], settled: [] }
    await assert.rejects(check(kind), new RegExp('session/' + kind + '-active'))
    values.admitting = { admitting: [], settled: [{ id: 1 }] }
    await check(kind)
    delete values.admitting
    await assert.rejects(check(kind), /session\/(delete-unsafe|move-unsupported)/)
  }
  adapter.reservationHost = '0.4.0'
  await check('delete')
  assert.equal(disposed, 7)
})
