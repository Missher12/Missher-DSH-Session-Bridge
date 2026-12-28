import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, mkdir, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'node:test'
import { ensureScratchWorkspace, findScratchWorkspace, registerScratchRoute } from '../lib/scratch-route.js'
import { service } from '../lib/dsh.js'
import { scratchTitle, scratchWorkspace } from '../lib/scratch-wire.js'

const signal = () => new AbortController().signal

it('still identifies a registered fixed workspace after its temporary directory was removed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bridge-rpc-missing-'))
  try {
    const directory = join(root, 'dsh-scratch')
    await mkdir(directory)
    const path = await realpath(directory)
    const saved = { id: 'saved-scratch', path, title: 'Renamed scratch' }
    const registry = { list: () => [saved], async resolveByPath() { throw new Error('the removed directory cannot be resolved') },
      async create(restoredPath) { assert.equal(restoredPath, path); return saved } }
    await rm(directory, { recursive: true })
    assert.deepEqual(await findScratchWorkspace(registry, root, signal()), { workspaceId: saved.id, path, title: saved.title })
    assert.deepEqual(await ensureScratchWorkspace(registry, root, 'Outside', signal()), { workspaceId: saved.id, path, title: saved.title })
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('optional service lookup never reads an uninjected property or hides a lookup failure', () => {
  const ctx = new Proxy({ get: () => undefined }, { get(target, key) {
    if (key === 'get') return target.get
    throw new Error('cannot get property without inject')
  } })
  assert.equal(service(ctx, 'commands'), undefined)
  assert.throws(() => service({ get() { throw new Error('lookup failed') } }, 'commands'), /lookup failed/)
})

it('creates one canonical titled workspace with no Session creation, including symlinked temp roots', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bridge-rpc-'))
  try {
    const owned = join(root, 'owned')
    const alias = join(root, 'alias')
    await mkdir(owned)
    await symlink(owned, alias)
    const records = new Map()
    const registry = { list: () => [...records.values()], async resolveByPath(path) { return records.get(path) }, async create(path, title) {
      assert.equal(path, await realpath(join(owned, 'dsh-scratch')))
      if (!records.has(path)) records.set(path, { id: 'workspace-shared', path, title })
      return records.get(path)
    } }
    assert.equal(await findScratchWorkspace(registry, alias, signal()), null)
    assert.equal(records.size, 0, 'opening the menu must not create a workspace')
    const first = await ensureScratchWorkspace(registry, alias, '不在工作区', signal())
    assert.deepEqual(await findScratchWorkspace(registry, alias, signal()), first)
    const second = await ensureScratchWorkspace(registry, alias, 'Another locale', signal())
    assert.equal(first.title, '不在工作区')
    assert.deepEqual(second, first)
    assert.equal(records.size, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('refuses a pre-existing scratch symlink and a cancelled request before registration', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bridge-rpc-refuse-'))
  try {
    const target = join(root, 'other-project')
    await mkdir(target)
    await writeFile(join(target, 'keep.txt'), 'keep')
    await symlink(target, join(root, 'dsh-scratch'))
    const registry = { create() { throw new Error('must not register') } }
    await assert.rejects(findScratchWorkspace(registry, root, signal()), /owned directory/)
    await assert.rejects(ensureScratchWorkspace(registry, root, 'Scratch', signal()), /owned directory/)
    const cancelled = new AbortController()
    cancelled.abort()
    await assert.rejects(ensureScratchWorkspace(registry, root, 'Scratch', cancelled.signal), /abort/i)
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('validates the plugin wire request and response without accepting arbitrary paths', () => {
  assert.equal(scratchTitle({ title: ' 不在工作区 ' }), '不在工作区')
  for (const payload of [null, {}, { title: '' }, { title: 'ok', path: '/etc' }, { title: 'x'.repeat(81) }]) {
    assert.throws(() => scratchTitle(payload))
  }
  assert.throws(() => scratchWorkspace({ sessionId: 'wrong-return-type' }))
})

it('registers a scoped Fetch route behind Connection authentication and retries a failed operation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bridge-rpc-dispose-'))
  const cleanups = []
  let route
  let disposed = false
  let attempts = 0
  const values = {
    connection: { fetch: { register(value) {
      assert.equal(value.path, '/api/session-bridge/ensure-workspace')
      assert.deepEqual(value.methods, ['GET', 'POST'])
      assert.equal(value.requestBody, 'buffered')
      route = value
      return async () => { disposed = true }
    } } },
    workspaceRegistry: { list: () => [], async resolveByPath(path) {
      return attempts < 2 ? undefined : { id: 'workspace-shared', path, title: 'Renamed scratch' }
    }, async create(path, title) {
      if (++attempts === 1) throw new Error('disk failure')
      return { id: 'workspace-shared', path, title }
    } },
  }
  const ctx = {
    get: key => values[key],
    inject(names, callback) { assert.deepEqual(names, ['connection', 'workspaceRegistry']); callback(this) },
    effect(start) { cleanups.push(start()) },
  }
  try {
    registerScratchRoute(ctx, root)
    const lookup = async () => (await route.fetch(new Request('http://localhost' + route.path))).json()
    assert.deepEqual(await lookup(), { ok: true, value: null })
    assert.equal(attempts, 0)
    const handler = async (_endpoint, payload, abortSignal) => (await route.fetch(new Request('http://localhost' + route.path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: abortSignal }))).json()
    assert.equal((await handler('ensure-workspace', { title: 'Scratch', path: '/etc' }, signal())).ok, false)
    assert.equal(attempts, 0)
    assert.equal((await handler('ensure-workspace', { title: 'Scratch' }, signal())).ok, false)
    const replies = await Promise.all([handler('ensure-workspace', { title: 'Scratch' }, signal()), handler('ensure-workspace', { title: 'Scratch' }, signal())])
    assert.ok(replies.every(reply => reply.ok && reply.value.workspaceId === 'workspace-shared'))
    assert.equal(attempts, 2)
    const existing = await lookup()
    assert.equal(existing.value.workspaceId, 'workspace-shared')
    assert.equal(existing.value.title, 'Renamed scratch')
    assert.equal(attempts, 2, 'lookup must not create or rename the registered workspace')
    for (const cleanup of cleanups) await cleanup()
    assert.equal(disposed, true)
  } finally { await rm(root, { recursive: true, force: true }) }
})

async function recoveryFixture(t) {
  const { registerScratchRecovery } = await import('../lib/fixed-scratch.js')
  const root = await realpath(await mkdtemp(join(tmpdir(), 'bridge-repair-')))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'dsh-scratch')
  const item = { id: 'only', title: 'untouched', path, sessionIds: ['old'] }
  const registry = { list: () => [item], create: () => assert.fail('must not register') }
  const workingDirectory = { get: () => path }
  const services = { workspaceRegistry: registry, workingDirectory }
  let pending, stop, listener
  const scope = {
    get(name) { return services[name] },
    inject(names, callback) { if (names.every(name => this.get(name))) pending = callback(this) },
    effect(start) { stop = start() },
    on(name, fn) { assert.equal(name, 'working-directory/access'); listener = fn },
  }
  const request = { agent: { id: 'old', session: { header: { id: 'old', cwd: path } } }, path: null, signal: signal() }
  return { root, path, item, registry, workingDirectory,
    start(parent = root) { registerScratchRecovery(scope, parent); return pending },
    stop() { stop() },
    access(overrides = {}, next = async () => 'host') { return listener({ ...request, ...overrides }, next) },
  }
}

it('repairs a registered scratch at activation and before concurrent old session access', async t => {
  const { lstat, rmdir } = await import('node:fs/promises')
  const f = await recoveryFixture(t)
  delete f.item.path
  f.item.defaultEnvironmentId = 'env'
  f.registry.environments = { mainDirectory: id => id === 'env' ? f.path : undefined }
  f.registry.resolveBySession = id => id === 'old' ? f.item : undefined
  await f.start()
  assert.equal((await lstat(f.path)).mode & 0o777, 0o700)
  await rmdir(f.path)
  let calls = 0
  const next = async () => { calls++; assert((await lstat(f.path)).isDirectory()); return 'host' }
  assert.deepEqual(await Promise.all(Array.from({ length: 9 }, () => f.access({}, next))), Array(9).fill('host'))
  assert.equal(calls, 9)
  await rmdir(f.path)
  f.stop()
  assert.equal(await f.access(), 'host')
  await assert.rejects(lstat(f.path), { code: 'ENOENT' })
})

it('leaves new, moved, unrelated, cancelled and unregistered directories to the host', async t => {
  const { lstat } = await import('node:fs/promises')
  const f = await recoveryFixture(t)
  f.registry.list = () => []
  await f.start()
  assert.equal(await f.access(), 'host')
  f.registry.list = () => [f.item]
  f.item.sessionIds = ['unrelated']
  await f.access()
  f.item.sessionIds = ['old']
  await f.access({ path: f.path })
  await f.access({ host: null })
  await f.access({ signal: AbortSignal.abort() })
  f.workingDirectory.get = () => join(f.root, 'moved')
  await assert.rejects(f.access({}, async () => { throw new Error('host rejection') }), /host rejection/)
  await assert.rejects(lstat(f.path), { code: 'ENOENT' })
  f.workingDirectory.get = () => f.path
  await f.access()
  assert((await lstat(f.path)).isDirectory())
})

it('does not follow custom root links, create parents, or repair directories for a different user', async t => {
  const { chmod, lstat } = await import('node:fs/promises')
  const f = await recoveryFixture(t)
  const link = join(f.root, 'alias')
  await symlink(f.root, link)
  await f.start(link)
  await f.access()
  await assert.rejects(lstat(f.path), { code: 'ENOENT' })
  f.stop()
  await chmod(f.root, 0o777)
  await f.start()
  await f.access()
  await assert.rejects(lstat(f.path), { code: 'ENOENT' })
  await chmod(f.root, 0o700)
  if (process.getuid) {
    const mock = t.mock.method(process, 'getuid', () => 12345678)
    try { await f.access() } finally { mock.mock.restore() }
    await assert.rejects(lstat(f.path), { code: 'ENOENT' })
  }
  f.stop()
  const missing = join(f.root, 'missing')
  f.item.path = join(missing, 'dsh-scratch')
  await f.start(missing)
  await assert.rejects(lstat(missing), { code: 'ENOENT' })
})

it('leaves existing scratch files, symlinks and writable directories untouched', async t => {
  const { chmod, lstat, readFile, readlink, unlink } = await import('node:fs/promises')
  const f = await recoveryFixture(t)
  await writeFile(f.path, 'keep')
  await f.start()
  await f.access()
  assert.equal(await readFile(f.path, 'utf8'), 'keep')
  await unlink(f.path)
  const dest = join(f.root, 'other')
  await symlink(dest, f.path)
  await f.access()
  assert.equal(await readlink(f.path), dest)
  await assert.rejects(lstat(dest), { code: 'ENOENT' })
  await unlink(f.path)
  await mkdir(f.path)
  await chmod(f.path, 0o777)
  const before = await lstat(f.path)
  await f.access()
  const after = await lstat(f.path)
  assert.equal(after.ino, before.ino)
  assert.equal(after.mode, before.mode)
})
