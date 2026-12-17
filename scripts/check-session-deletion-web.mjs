/**
 * Run with the official DSH runtime's Node, a local runtime directory and a packed Bridge.
 * Example: node scripts/check-session-deletion-web.mjs /path/to/runtime /path/to/bridge.tgz
 * Boots a disposable Web profile twice. A disabled menu capability must fail this test.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

const [, script, runtime, archive, phase] = process.argv
assert(runtime && archive, 'Expected DSH runtime directory and Bridge tarball')
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const plugin = '@missher/dsh-session-bridge'
if (!phase) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-delete-web-')))
  try {
    for (const dir of ['home', 'dsh', 'agents', 'tmp', 'work']) mkdirSync(join(root, dir))
    const env = {
      PATH: process.env.PATH, HOME: join(root, 'home'), TMPDIR: join(root, 'tmp'),
      DSH_HOME: join(root, 'dsh'), DSH_AGENTS_HOME: join(root, 'agents'),
      DSH_TELEMETRY_DISABLED: '1', npm_config_offline: 'true',
    }
    for (const pass of ['delete', 'restart']) {
      execFileSync(process.execPath, [script, resolve(runtime), resolve(archive), pass], {
        cwd: join(root, 'work'), env, stdio: 'inherit', timeout: 90000,
      })
    }
  } finally { rmSync(root, { recursive: true, force: true }) }
} else {
  const root = resolve('..')
  assert(['delete', 'restart'].includes(phase) && process.cwd() === join(root, 'work'))
  assert.equal(process.env.DSH_HOME, join(root, 'dsh'))
  assert.equal(process.env.HOME, join(root, 'home'))
  const profile = join(root, 'dsh/profiles/web')
  const req = createRequire(join(runtime, 'package.json'))
  const load = name => import(req.resolve('@deepseek-ai/' + name))
  const output = process.stdout.write.bind(process.stdout)
  // Keep the one-time Web login URL entirely inside this temporary process.
  let login
  for (const stream of [process.stdout, process.stderr]) stream.write = (chunk, ...args) => {
    login ??= String(chunk).match(/http:\/\/127\.0\.0\.1:\d+\S+/u)?.[0]
    if (typeof args.at(-1) === 'function') queueMicrotask(args.at(-1))
    return true
  }
  let host
  try {
    const boot = await load('dsh-app-boot')
    const { runProfile } = await load('dsh/profile-boot')
    const { PROFILE_TEMPLATES } = await load('dsh-official-bundles')
    if (phase === 'delete') {
      await boot.initProfile(profile, PROFILE_TEMPLATES.web.bundles)
      const file = join(profile, 'package.json')
      const manifest = read(file)
      manifest.dependencies ??= {}
      manifest.dependencies[plugin] = 'file:' + archive
      manifest.dsh.profile.bundles.push(plugin)
      writeFileSync(file, JSON.stringify(manifest))
      execFileSync('pnpm', ['install', '--offline', '--ignore-scripts'], { cwd: profile })
      writeFileSync(join(profile, 'cordis.patch.yml'), '- id: session-bridge\n')
    }
    host = await runProfile({ environment: boot.loadLayeredEnv('dsh'), profile: 'web',
      patchFiles: [], args: ['--no-open', '--host', '127.0.0.1', '--port', '0'] })
    for (let i = 0; !login && i < 300; i++) await pause(50)
    assert(login, 'no local Web login URL')
    const { origin, hostname } = new URL(login)
    assert.equal(hostname, '127.0.0.1')
    const auth = await fetch(login, { redirect: 'manual' })
    const cookie = auth.headers.get('set-cookie')?.split(';')[0]
    assert(cookie)
    const request = (name, payload) => fetch(origin + '/api/' + name, {
      headers: { cookie, origin, 'content-type': 'application/json' }, redirect: 'error',
      method: payload ? 'POST' : 'GET', body: JSON.stringify(payload), signal: AbortSignal.timeout(20000),
    })
    const rpc = async (method, args) => {
      const res = await request(method, { method, rpcId: randomUUID(), type: 'client-request', payload: { args } })
      const { result } = await res.json()
      assert(result?.ok, method)
      return result.value
    }
    const route = 'session-bridge/delete-session'
    const probe = await (await request(route)).json()
    assert.equal(probe.supported, true, probe.reason)
    const registry = host.ctx.get('workspaceRegistry')
    const persistence = host.ctx.get('sessionPersistence')
    const marker = join(root, 'work/keep.txt')
    const fixture = join(root, 'fixture.json')
    if (phase === 'delete') {
      const workspace = await registry.create(process.cwd(), 'Temporary deletion check')
      const create = async () => (await rpc('session/create', {
        request: { workspaceId: workspace.id, sessionId: randomUUID() },
      })).sessionId
      const keep = await create()
      const target = await create()
      const sessions = host.ctx.get('sessions')
      for (const id of [keep, target]) await sessions.flush(host.ctx.get('agents').get(id).session)
      writeFileSync(marker, 'keep')
      const path = (await persistence.findLog(target)).currentPath
      assert(existsSync(path))
      assert.equal((await request(route, { sessionId: target, confirmed: false })).status, 400)
      assert(existsSync(path))
      await registry.archiveSession(target)
      for (let retry = 0; retry < 2; retry++) {
        const res = await request(route, { sessionId: target, confirmed: true })
        assert.equal(res.status, 200)
        assert.equal((await res.json()).value.sessionId, target)
      }
      writeFileSync(fixture, JSON.stringify({ workspaceId: workspace.id, keep, target, path }))
    }
    const { workspaceId, keep, target, path } = read(fixture)
    const ids = (await rpc('session/list', { _request: {} })).items.map(item => item.sessionId)
    assert(!ids.includes(target) && ids.includes(keep))
    assert(!existsSync(path) && !await persistence.stat(target) && await persistence.stat(keep))
    assert(!registry.archivedSessionIds.includes(target))
    assert(!registry.get(workspaceId).sessionIds.includes(target))
    assert.equal(readFileSync(marker, 'utf8'), 'keep')
    output(JSON.stringify({ phase, host: read(req.resolve('@deepseek-ai/dsh/package.json')).version,
      version: read(join(profile, 'node_modules', plugin, 'package.json')).version, backend: probe.backend }) + '\n')
  } catch (error) {
    output(String(error.stack ?? error).replace(/https?:\/\/\S+/gu, '<url>') + '\n')
    process.exitCode = 1
  } finally {
    await host?.shutdown.shutdown(process.exitCode ?? 0)
  }
}
