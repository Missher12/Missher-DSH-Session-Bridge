/**
 * Offline behaviour tests for the session bridge.
 *
 * These drive the built plugin against a fake Cordis Host that implements the
 * exact structural surface `src/dsh.ts` declares. That matters for two
 * reasons: the tools' real logic — reference resolution, transcript
 * projection, delivery mode, scratch minting — is exercised without a live
 * Harness, and the fake Host doubles as an executable specification of what
 * the plugin is allowed to assume about the services it borrows.
 *
 * Run: node --test tests/
 */

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { mkdtempSync, realpathSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { setImmediate } from 'node:timers/promises'

import { apply, name } from '../lib/index.js'

/* ------------------------------------------------------------------ fake Host */

/** One recorded inbound delivery. */
const deliveries = []

/** A fake live Agent that records what was pushed into its inbox. */
function fakeAgent(id, cwd) {
  return {
    id,
    session: { header: { id, cwd, createdAt: Date.now() } },
    followup(message) { deliveries.push({ id, mode: 'followup', message }) },
    steer(message) { deliveries.push({ id, mode: 'steer', message }) },
    inject(message) { deliveries.push({ id, mode: 'inject', message }) },
  }
}

/** A fake surface snapshot for one session. */
function surface(id, cwd, turns) {
  return {
    session: { id, cwd, createdAt: Date.now() },
    events: turns.flatMap(turn => turn.role === 'assistant'
      ? [{ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: turn.text }] } } }]
      : [{ type: 'user/message', data: { content: [{ type: 'text', text: turn.text }], source: { kind: turn.source ?? 'user' } } }]),
  }
}

/** Build a Host context with the exact services the plugin looks up. */
function fakeHost({ summaries, surfacesById, agents, scratchRoot, wait }) {
  /** Workspace registrations the fake registry holds, for the cleanup command to walk. */
  const registered = []
  const registeredTools = new Map()
  const registeredCommands = new Map()
  const sections = new Map()
  const events = new Map()
  const host = {
    tools: { register(definition) { registeredTools.set(definition.name, definition); return () => {} } },
    commands: { register(definition) { registeredCommands.set(definition.name, definition); return () => {} } },
    agents: {
      get: id => agents.get(id),
      list: () => [...agents.values()],
      resume: async ({ resumeSessionId }) => {
        const agent = fakeAgent(resumeSessionId, surfacesById.get(resumeSessionId)?.session.cwd)
        agents.set(resumeSessionId, agent)
        return { agent }
      },
      create: async ({ sessionId, meta }) => {
        const agent = fakeAgent(sessionId, meta?.cwd)
        agents.set(sessionId, agent)
        return { agent }
      },
    },
    sessions: {
      get: id => {
        const snapshot = surfacesById.get(id)
        return snapshot === undefined ? undefined : { header: snapshot.session }
      },
      list: () => [],
    },
    sessionController: {
      list: async () => ({ items: summaries }),
      ...(wait === undefined ? {} : { wait }),
      create: async (request) => {
        const sessionId = request.sessionId ?? `session-created-${summaries.length + 1}`
        agents.set(sessionId, fakeAgent(sessionId, request.cwd ?? '/tmp/from-workspace'))
        return { sessionId }
      },
    },
    sessionQuery: {
      readSurface: async (id) => {
        const snapshot = surfacesById.get(id)
        if (snapshot === undefined) throw new Error(`SESSION_QUERY_SESSION_NOT_FOUND: ${id}`)
        return snapshot
      },
      listSessions: async () => [...surfacesById.values()].map(s => ({ header: s.session, live: true, persisted: true })),
    },
    workspaceRegistry: {
      create: async (path, title) => {
        const workspace = { id: `workspace-${path}`, path, title: title ?? path, sessionIds: [], attachSession: async () => {} }
        registered.push(workspace)
        return workspace
      },
      get: id => registered.find(workspace => workspace.id === id),
      list: () => [...registered],
      enqueueOperation: job => job(),
      delete: id => host.workspaceRegistry.enqueueOperation(() => host.workspaceRegistry.deleteKnown(id)),
      deleteKnown(id) { return this.requireTable().delete(id) },
      setState: async () => {},
      requireTable: () => table,
      resolveByPath: async () => undefined,
    },
    logger: { info() {}, warn() {} },
    get(key) {
      return this[key]
    },
    inject(names, callback) { if (names.every(key => this.get(key) !== undefined)) callback(this) },
    effect() {},
    on(event, listener) {
      const list = events.get(event) ?? []
      list.push(listener)
      events.set(event, list)
      return () => {}
    },
  }
  // The registry queue and the durable membership queue admit work independently.
  const table = {
    host: { enqueue: job => job() },
    get: id => host.workspaceRegistry.get(id),
    delete(id) {
      return this.host.enqueue(async () => {
        const at = registered.findIndex(workspace => workspace.id === id)
        if (at < 0) return false
        registered.splice(at, 1)
        return true
      })
    },
  }
  return { host, registeredTools, registeredCommands, sections, scratchRoot, registered }
}

/** Resolve one registered tool's execute with decoded arguments. */
async function callTool(registeredTools, toolName, args, agent, signal = new AbortController().signal) {
  const tool = registeredTools.get(toolName)
  assert.ok(tool, `tool ${toolName} was registered`)
  // Mirror the registry's decode: JSON round-trip through the declared schema.
  const decoded = JSON.parse(JSON.stringify(args))
  return await tool.execute(decoded, { agent, signal })
}

/* ------------------------------------------------------------------ fixtures */

const SELF = 'session-self-1111-2222'
const PEER = 'session-peer-3333-4444'
const COLD = 'session-cold-5555-6666'

const created = []
after(() => {
  for (const dir of created) rmSync(dir, { recursive: true, force: true })
})

function hostFixture(overrides = {}) {
  const agents = new Map()
  agents.set(SELF, fakeAgent(SELF, '/Users/someone/project'))
  const summaries = [
    { sessionId: SELF, agentAvailable: true, updatedAt: 3_000, running: true, blank: false, cwd: '/Users/someone/project', projections: { values: { title: 'Primary work' } } },
    { sessionId: PEER, agentAvailable: true, updatedAt: 2_000, running: false, blank: false, cwd: '/Users/someone/other', projections: { values: { title: 'Peer session' } } },
    { sessionId: COLD, agentAvailable: false, updatedAt: 1_000, running: false, blank: false, cwd: '/tmp/dsh-session-cold', projections: { values: { title: 'Cold session' } } },
    { sessionId: 'session-sub-7777', agentAvailable: false, updatedAt: 500, running: false, blank: false, cwd: '/Users/someone/project', origin: 'subagent', parentSessionId: SELF, projections: { values: { title: 'Child worker' } } },
    { sessionId: 'session-blank', agentAvailable: true, updatedAt: 100, running: false, blank: true, cwd: '/tmp/dsh-session-cccccc' },
    { sessionId: 'session-real', agentAvailable: true, updatedAt: 100, running: false, blank: false, cwd: '/tmp/dsh-session-bbbbbb' },
  ]
  const surfacesById = new Map([
    [PEER, surface(PEER, '/Users/someone/other', [
      { role: 'user', text: 'please check the parser' },
      { role: 'assistant', text: 'the parser has an off-by-one' },
    ])],
    [COLD, surface(COLD, '/tmp/dsh-session-cold', [
      { role: 'user', text: 'old question' },
      { role: 'assistant', text: 'old answer' },
    ])],
    [SELF, surface(SELF, '/Users/someone/project', [{ role: 'user', text: 'hello' }])],
  ])
  agents.set(PEER, fakeAgent(PEER, '/Users/someone/other'))
  const fixture = fakeHost({ summaries, surfacesById, agents, ...overrides })
  apply(fixture.host, { scratchRoot: overrides.scratchRoot ?? '/tmp', scratchPrefix: 'dsh-test-' })
  return { ...fixture, agents, surfacesById }
}

async function largeHostFixture() {
  const fixture = hostFixture()
  const { items } = await fixture.host.sessionController.list({})
  const peer = items.find(row => row.sessionId === PEER)
  items.push(...Array.from({ length: 501 }, (_, index) => ({
    ...peer,
    sessionId: `session-extra-${index}`,
    updatedAt: 1_500,
    projections: { values: { title: `Extra ${index}` } },
  })))
  return { ...fixture, items }
}

/* ------------------------------------------------------------------ tests */

describe('session bridge host half', () => {
  it('activates without any optional service being injected', () => {
    assert.equal(name, 'session-bridge')
    const { registeredTools, registeredCommands } = hostFixture()
    assert.deepEqual([...registeredTools.keys()].sort(), ['session_list', 'session_read', 'session_scratch', 'session_send'])
    assert.deepEqual([...registeredCommands.keys()].sort(), ['bridge', 'scratch', 'scratch-clean', 'sessions'])
  })

  it('publishes only activity status for list, read, and admitted or refused sends', async () => {
    const { registeredTools, agents, host } = hostFixture()
    const caller = agents.get(SELF)
    const check = async (op, args, status) => {
      const name = `session_${op}`
      const value = await callTool(registeredTools, name, args, caller)
      assert.deepEqual(registeredTools.get(name).output.presentationMeta(args, value), {
        sessionBridge: { v: 1, op, status },
      })
    }
    await check('list', {}, 'listed')
    await check('read', { session_id: PEER }, 'read')
    for (const accepted of [true, false]) {
      host.sessionController.commands = { prompt: async () => ({ accepted }) }
      await check('send', { session_id: PEER, message: 'Private test message' }, accepted ? 'accepted' : 'not-accepted')
    }
  })

  it('uses native wait outcomes without copying the reply or claiming the task completed', async () => {
    const abort = new AbortController()
    let outcome
    const { registeredTools, agents, host } = hostFixture({
      async wait(request, signal) {
        assert.equal(this, host.sessionController)
        assert.equal(request.sessionId, PEER)
        assert.equal(request.timeoutMs, 1200)
        assert.equal(request.afterSeq, Number.MAX_SAFE_INTEGER)
        assert.equal(signal, abort.signal)
        if (outcome instanceof Error) throw outcome
        return { reason: outcome, state: { running: true }, output: { records: ['Private reply'] } }
      },
    })
    const args = { session_id: 'Peer session', timeout_ms: 1200 }
    const tool = registeredTools.get('session_wait')
    assert.ok(tool)
    for (const reason of ['idle', 'input-required', 'timeout']) {
      outcome = reason
      const result = await callTool(registeredTools, 'session_wait', args, agents.get(SELF), abort.signal)
      assert.deepEqual(result, { session_id: PEER, reason })
      assert.deepEqual(tool.output.presentationMeta(args, result), {
        sessionBridge: { v: 1, op: 'wait', status: reason },
      })
    }
    outcome = Object.assign(new Error('No state before deadline'), { isDSHRemoteError: true, code: 'session/wait-timeout' })
    assert.deepEqual(await callTool(registeredTools, 'session_wait', args, agents.get(SELF), abort.signal),
      { session_id: PEER, reason: 'timeout' })
    outcome = Object.assign(new Error('Target vanished'), { isDSHRemoteError: true, code: 'session/not-found' })
    await assert.rejects(callTool(registeredTools, 'session_wait', args, agents.get(SELF), abort.signal), outcome)
  })

  it('does not wait on self or invalid targets, and propagates caller cancellation', async () => {
    const abort = new AbortController()
    const cancelled = new Error('caller cancelled')
    let waits = 0
    const { registeredTools, agents } = hostFixture({
      async wait(request, signal) {
        waits++
        assert.equal(request.timeoutMs, undefined)
        assert.equal(signal, abort.signal)
        abort.abort(cancelled)
        return { reason: 'timeout' }
      },
    })
    const caller = agents.get(SELF)
    for (const [args, pattern] of [
      [{ session_id: 'Primary work' }, /own session/],
      [{ session_id: 'does-not-exist' }, /no session/i],
      [{ session_id: PEER, timeout_ms: 0.5 }, /positive integer/],
    ]) {
      await assert.rejects(callTool(registeredTools, 'session_wait', args, caller), pattern)
    }
    assert.equal(waits, 0)
    await assert.rejects(callTool(registeredTools, 'session_wait', { session_id: PEER }, caller, abort.signal), cancelled)
    assert.equal(waits, 1)
  })

  it('tolerates a Host that mounts none of the optional services', () => {
    const bare = {
      tools: { register: () => () => {} },
      agents: { get: () => undefined, list: () => [], resume: async () => { throw new Error('no') }, create: async () => { throw new Error('no') } },
      get: () => undefined,
      inject: () => {},
      effect: () => {},
      on: () => () => {},
    }
    assert.doesNotThrow(() => apply(bare, {}))
  })

  it('session_list reports every session and marks the caller', async () => {
    const { registeredTools, agents } = hostFixture()
    const value = await callTool(registeredTools, 'session_list', {}, agents.get(SELF))
    assert.equal(value.self, SELF)
    assert.equal(value.cwd, '/Users/someone/project')
    const self = value.sessions.find(row => row.session_id === SELF)
    assert.equal(self.self, true)
    assert.equal(self.title, 'Primary work')
    // Subagent sessions are hidden by default.
    assert.ok(!value.sessions.some(row => row.session_id === 'session-sub-7777'))
    const withChildren = await callTool(registeredTools, 'session_list', { include_subagents: true }, agents.get(SELF))
    assert.ok(withChildren.sessions.some(row => row.session_id === 'session-sub-7777'))
  })

  it('session_list filters children before applying the requested limit', async () => {
    const { host, registeredTools, agents } = hostFixture()
    const { items } = await host.sessionController.list({})
    items.find(row => row.origin === 'subagent').updatedAt = 10_000
    const result = await callTool(registeredTools, 'session_list', { limit: 2 }, agents.get(SELF))
    assert.deepEqual(result.sessions.map(row => row.session_id), [SELF, PEER])
    assert.equal(result.truncated, true)
  })

  it('session_list prefers a projected directory over the original header directory', async () => {
    const { host, registeredTools, agents } = hostFixture()
    const { items } = await host.sessionController.list({})
    items.find(row => row.sessionId === PEER).projections.values.workingDirectory = '/tmp/moved-workspace'
    const result = await callTool(registeredTools, 'session_list', {}, agents.get(SELF))
    assert.equal(result.sessions.find(row => row.session_id === PEER).cwd, '/tmp/moved-workspace')
  })

  it('session_list reports truncation only when matching sessions were omitted', async () => {
    const { registeredTools, agents } = hostFixture()
    for (const [args, count, truncated] of [
      [{}, 5, false],
      [{ limit: 5 }, 5, false],
      [{ limit: 6, include_subagents: true }, 6, false],
      [{ limit: 2, include_subagents: true }, 2, true],
    ]) {
      const result = await callTool(registeredTools, 'session_list', args, agents.get(SELF))
      assert.equal(result.sessions.length, count)
      assert.equal(result.truncated, truncated)
    }
  })

  it('session_read projects user and assistant turns by exact id', async () => {
    const { registeredTools, agents } = hostFixture()
    const value = await callTool(registeredTools, 'session_read', { session_id: PEER }, agents.get(SELF))
    assert.equal(value.session_id, PEER)
    assert.equal(value.title, 'Peer session')
    assert.equal(value.total_turns, 2)
    assert.deepEqual(value.turns.map(turn => turn.role), ['user', 'assistant'])
    assert.match(value.turns[0].text, /parser/)
  })

  for (const surface of ['inspectSession', 'readSurface']) {
    it('session_read excludes host context before counting or truncating on ' + surface, async () => {
      const { host, agents, registeredTools } = hostFixture()
      const user = (source, text = 'internal') => ({ role: 'user', source, content: [{ type: 'text', text }] })
      const messages = [
        user({ kind: 'runtime-context' }), user({ kind: 'skill-catalog' }),
        user({ kind: 'user' }, '<system-reminder>quoted</system-reminder>'),
        user({ kind: 'plugin', plugin: '@deepseek-ai/dsh-system-prompt' }),
        user({ kind: 'session-bridge' }, 'relay'), user({ kind: 'time-context' }),
        user({ kind: 'another-provider', form: 'snapshot' }),
        user({ kind: 'session-reference', form: 'recall' }),
        user({ kind: 'agent-message', form: 'relay' }, 'native relay'),
        { role: 'assistant', content: [{ type: 'text', text: 'reply' }] },
        user({ kind: 'agent-instructions' }), user({ kind: 'new-context', form: 'notice' }),
        user({ kind: 'working-directory' }), user({ kind: 'session-auto-resume' }),
        user({ kind: 'goal', round: 2 }), user({ kind: 'schedule' }),
        user({ kind: 'cordis-host-runner' }), user({ kind: 'plugin', plugin: 'tools-ptc' }),
        user({ kind: 'plugin', plugin: '@deepseek-ai/dsh-working-directory' }),
        user({ kind: 'hooks-codex' }), user({ kind: 'hooks-claude-code' }),
        user({ kind: 'tool-jobs' }), user({ kind: 'tool-goal' }), user({ kind: 'subagent-settled' }),
        user({ kind: 'tool-registry' }), user({ kind: 'another-provider', form: 'instructions' }),
        user({ kind: 'another-provider', form: 'catalog' }),
      ]
      if (surface === 'inspectSession') {
        host.sessionQuery.inspectSession = async (id, fn) => fn({ header: { id }, deriveMessages: () => messages })
      } else {
        host.sessionQuery.readSurface = async id => ({ session: { id }, events: messages.map(message =>
          message.role === 'assistant' ? { type: 'assistant/message', data: { message } } : { type: 'user/message', data: message }) })
      }
      const read = max_turns => callTool(registeredTools, 'session_read', { session_id: COLD, max_turns }, agents.get(SELF))
      const all = await read(4)
      assert.equal(all.total_turns, 4)
      assert.equal(all.truncated, false)
      assert.deepEqual(all.turns.map(t => t.text), ['<system-reminder>quoted</system-reminder>', 'relay', 'native relay', 'reply'])
      const tail = await read(2)
      assert.equal(tail.total_turns, 4)
      assert.equal(tail.truncated, true)
      assert.deepEqual(tail.turns.map(t => t.text), ['native relay', 'reply'])
    })
  }

  it('session_read uses the current directory after a workspace move', async () => {
    const { host, registeredTools, agents } = hostFixture()
    // The real Host keeps the original cwd in the header and may cache an old
    // listing projection after a move. Its targeted projection reads the log.
    host.sessionController.projections = async ({ sessionId }, signal) => {
      signal.throwIfAborted()
      assert.equal(sessionId, COLD)
      return { kind: 'sequenced', asOfSeq: 30, values: { workingDirectory: '/tmp/moved-workspace' } }
    }
    const value = await callTool(registeredTools, 'session_read', { session_id: COLD }, agents.get(SELF))
    assert.equal(value.cwd, '/tmp/moved-workspace')
    assert.equal(value.turns[0].text, 'old question')
  })

  it('session_read retains only the newest turns when capped', async () => {
    const { registeredTools, agents } = hostFixture()
    const value = await callTool(registeredTools, 'session_read', { session_id: PEER, max_turns: 1 }, agents.get(SELF))
    assert.equal(value.total_turns, 2)
    assert.equal(value.truncated, true)
    assert.deepEqual(value.turns.map(turn => turn.role), ['assistant'])
  })

  it('session_read uses the Host model surface and counts all visible text before applying its limit', async () => {
    const { host, registeredTools, agents } = hostFixture()
    const messages = [
      { role: 'user', source: { kind: 'compact-checkpoint' }, content: [{ type: 'text', text: 'Compacted summary' }] },
      { role: 'system', content: [{ type: 'text', text: 'System context' }] },
      { role: 'assistant', content: [{ type: 'reasoning', text: 'Private reasoning' }] },
      { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '  First line  ' }, { type: 'text', text: 'Second line' }] },
      { role: 'tool', content: [{ type: 'text', text: 'Private tool result' }] },
      { role: 'user', content: [{ type: 'text', text: '\n\t' }] },
      { role: 'assistant', content: [{ type: 'reasoning', text: 'Private reasoning' }, { type: 'text', text: 'Answer' }] },
    ]
    host.sessionQuery.inspectSession = async (id, read) => {
      assert.equal(id, COLD)
      return read({ header: { id, cwd: '/tmp/dsh-session-cold' }, deriveMessages: () => messages })
    }
    host.sessionQuery.readSurface = async () => assert.fail('the full surface should not be copied')
    const recent = await callTool(registeredTools, 'session_read', { session_id: COLD, max_turns: 2 }, agents.get(SELF))
    assert.equal(recent.total_turns, 3)
    assert.equal(recent.truncated, true)
    assert.equal(recent.live, false)
    assert.deepEqual(recent.turns, [
      { role: 'user', text: '  First line  \nSecond line', source: 'user' },
      { role: 'assistant', text: 'Answer' },
    ])
    const all = await callTool(registeredTools, 'session_read', { session_id: COLD }, agents.get(SELF))
    assert.equal(all.truncated, false)
    assert.deepEqual(all.turns, [
      { role: 'user', text: 'Compacted summary', source: 'compact-checkpoint' },
      ...recent.turns,
    ])
    assert.equal(agents.get(COLD), undefined)
  })

  it('session_read retains legacy checkpoint markers when the Host offers only the event surface', async () => {
    const { host, registeredTools, agents } = hostFixture()
    const legacy = host.sessionQuery.readSurface
    host.sessionQuery.readSurface = async id => {
      const snapshot = await legacy(id)
      return { ...snapshot, events: [{ type: 'session/checkpoint' }, ...snapshot.events] }
    }
    const result = await callTool(registeredTools, 'session_read', { session_id: COLD }, agents.get(SELF))
    assert.equal(result.total_turns, 3)
    assert.deepEqual(result.turns[0], { role: 'context', text: '[compaction checkpoint]' })
  })

  it('session_read takes the directory and transcript from the same passive inspection', async () => {
    const { host, registeredTools, agents } = hostFixture()
    const session = {
      header: { id: COLD, cwd: '/tmp/original' },
      deriveMessages: () => [{ role: 'user', content: [{ type: 'text', text: 'Question after moving' }] }],
    }
    const requested = []
    host.sessionQuery.inspectSession = async (id, read) => {
      assert.equal(id, COLD)
      return read(session)
    }
    host.sessionController.projections = async () => {
      requested.push('all')
      return { values: { workingDirectory: '/tmp/moved' } }
    }
    host.sessionProjections = {
      snapshot(inspected, keys) {
        assert.equal(inspected, session)
        requested.push(...keys)
        return { values: { workingDirectory: '/tmp/moved' } }
      },
    }
    const result = await callTool(registeredTools, 'session_read', { session_id: COLD }, agents.get(SELF))
    assert.equal(result.cwd, '/tmp/moved')
    assert.deepEqual(result.turns, [{ role: 'user', text: 'Question after moving' }])
    assert.deepEqual(requested, ['workingDirectory'])
    assert.equal(agents.get(COLD), undefined)
  })

  it('session_read honors the configured default and retains order after wrapping the explicit cap', async () => {
    const { host, registeredTools, agents } = hostFixture()
    apply(host, { maxTranscriptTurns: 240 })
    const messages = Array.from({ length: 245 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: [{ type: 'text', text: `Turn ${i}` }],
    }))
    host.sessionQuery.inspectSession = async (id, read) => read({
      header: { id },
      deriveMessages: () => messages,
    })
    const run = limit => callTool(registeredTools, 'session_read',
      { session_id: COLD, ...(limit === undefined ? {} : { max_turns: limit }) }, agents.get(SELF))
    const defaults = await run()
    const capped = await run(999)
    const newest = await run(1)
    assert.equal(defaults.total_turns, 245)
    assert.equal(capped.total_turns, 245)
    assert.equal(defaults.truncated, true)
    assert.deepEqual(defaults.turns.map(turn => turn.text), messages.slice(5).map(message => message.content[0].text))
    assert.deepEqual(capped.turns, defaults.turns.slice(40))
    assert.deepEqual(newest.turns, capped.turns.slice(-1))
  })

  it('resolves a session by exact title and by unique id prefix', async () => {
    const { registeredTools, agents } = hostFixture()
    const byTitle = await callTool(registeredTools, 'session_read', { session_id: 'Peer session' }, agents.get(SELF))
    assert.equal(byTitle.session_id, PEER)
    const byPrefix = await callTool(registeredTools, 'session_read', { session_id: 'session-cold' }, agents.get(SELF))
    assert.equal(byPrefix.session_id, COLD)
  })

  it('resolves older sessions beyond the first 500 rows', async () => {
    const { registeredTools, agents } = await largeHostFixture()
    for (const reference of [COLD, 'Cold session', 'session-cold']) {
      const value = await callTool(registeredTools, 'session_read', { session_id: reference }, agents.get(SELF))
      assert.equal(value.session_id, COLD)
      assert.equal(value.turns[0].text, 'old question')
    }
  })

  it('refuses delivery when a title or prefix has an older duplicate beyond 500 rows', async () => {
    deliveries.length = 0
    const { registeredTools, agents, items } = await largeHostFixture()
    items.push({ ...items.find(row => row.sessionId === PEER), sessionId: 'session-peer-duplicate', updatedAt: 0 })
    for (const reference of ['Peer session', 'session-peer']) {
      const result = await callTool(registeredTools, 'session_send', { session_id: reference, message: 'hello' }, agents.get(SELF))
      assert.equal(result.delivered, false)
      assert.match(result.reason, /names 2 sessions|ambiguous id prefix matching 2 sessions/)
    }
    assert.equal(deliveries.length, 0)
  })

  it('refuses an unresolvable or ambiguous reference instead of guessing', async () => {
    const { registeredTools, agents } = hostFixture()
    await assert.rejects(
      callTool(registeredTools, 'session_read', { session_id: 'session-' }, agents.get(SELF)),
      /ambiguous id prefix matching 6 sessions/,
    )
    await assert.rejects(
      callTool(registeredTools, 'session_read', { session_id: 'nope' }, agents.get(SELF)),
      /no session id, title, or id prefix matches "nope"/,
    )
  })

  it('session_send steers a live peer and frames the message for it', async () => {
    deliveries.length = 0
    const { host, registeredTools, agents } = hostFixture()
    const list = host.sessionController.list
    let listCalls = 0
    host.sessionController.list = async () => { listCalls += 1; return list() }
    const value = await callTool(registeredTools, 'session_send', { session_id: 'Peer session', message: 'status?' }, agents.get(SELF))
    assert.equal(value.delivered, true)
    assert.equal(value.session_id, PEER)
    assert.equal(value.mode, 'steer')
    assert.equal(value.woke, false)
    const [delivery] = deliveries
    assert.equal(delivery.id, PEER)
    assert.equal(delivery.mode, 'steer')
    assert.equal(delivery.message.role, 'user')
    assert.equal(delivery.message.source.kind, 'session-bridge')
    assert.equal(delivery.message.source.senderSessionId, SELF)
    assert.equal(delivery.message.source.senderTitle, 'Primary work')
    assert.match(delivery.message.content[0].text, /relayed from another DeepSeek Harness session/)
    assert.match(delivery.message.content[0].text, /status\?/)
    assert.equal(listCalls, 1, 'one catalog query serves target resolution and sender attribution')
  })

  it('session_send queues a distinct turn in turn mode', async () => {
    deliveries.length = 0
    const { registeredTools, agents } = hostFixture()
    await callTool(registeredTools, 'session_send', { session_id: PEER, message: 'later', mode: 'turn' }, agents.get(SELF))
    assert.equal(deliveries[0].mode, 'followup')
  })

  it('session_send wakes a cold session through the Host resume path', async () => {
    deliveries.length = 0
    const { registeredTools, agents } = hostFixture()
    const value = await callTool(registeredTools, 'session_send', { session_id: COLD, message: 'wake up' }, agents.get(SELF))
    assert.equal(value.delivered, true)
    assert.equal(value.woke, true)
    assert.equal(deliveries[0].id, COLD)
  })

  it('session_send resumes a moved session in its current workspace', async () => {
    deliveries.length = 0
    const { host, registeredTools, agents } = hostFixture()
    const originalCount = agents.size
    host.sessionController.create = async () => { throw new Error('create is not a resume operation') }
    host.agents.resume = async () => { throw new Error('native prompt must own resume/preset setup') }
    host.sessionController.commands = { prompt: async (request, source) => {
      assert.equal(request.sessionId, COLD)
      assert.equal(request.mode, 'queue')
      assert.equal(typeof request.requestId, 'string')
      assert.equal(source.kind, 'session-bridge')
      assert.equal(source.senderSessionId, SELF)
      assert.match(request.content[0].text, /continue/)
      const agent = fakeAgent(COLD, '/tmp/moved-workspace')
      agents.set(COLD, agent)
      agent.followup({ role: 'user', content: request.content, source })
      return { accepted: true }
    } }
    const value = await callTool(registeredTools, 'session_send', { session_id: COLD, message: 'continue', mode: 'turn' }, agents.get(SELF))
    assert.equal(value.delivered, true)
    assert.equal(value.woke, true)
    assert.equal(agents.get(COLD).session.header.cwd, '/tmp/moved-workspace')
    assert.equal(deliveries[0].id, COLD)
    assert.equal(agents.size, originalCount + 1, 'only the original cold identity is resumed')
  })

  it('session_send preserves a native prompt refusal without falling back or retrying', async () => {
    deliveries.length = 0
    const { host, registeredTools, agents } = hostFixture()
    host.sessionController.commands = { prompt: async (request, source) => {
      assert.equal(request.mode, 'steer')
      assert.equal(source.senderSessionId, SELF)
      throw new Error('session/writer-held')
    } }
    const value = await callTool(registeredTools, 'session_send', { session_id: PEER, message: 'status?' }, agents.get(SELF))
    assert.equal(value.delivered, false)
    assert.match(value.reason, /session\/writer-held/)
    assert.equal(deliveries.length, 0)
  })

  for (const entry of ['session_send', '/bridge']) {
    it(`${entry} stops before delivery when canceled during destination lookup`, async () => {
      const { host, agents, registeredTools, registeredCommands } = hostFixture()
      const cancellation = new AbortController()
      const list = host.sessionController.list
      const lookup = Promise.withResolvers()
      const resume = Promise.withResolvers()
      let received = 0
      host.sessionController.list = async () => {
        lookup.resolve()
        await resume.promise
        return list()
      }
      host.sessionController.commands = { prompt: async () => { received++; return { accepted: true } } }
      const agent = agents.get(SELF)
      const work = entry === 'session_send'
        ? callTool(registeredTools, entry, { session_id: PEER, message: 'fixture message' }, agent, cancellation.signal)
        : registeredCommands.get('bridge').handler({ agent, rawInput: PEER + ' fixture message', signal: cancellation.signal })
      const canceled = assert.rejects(work, { name: 'AbortError' })
      await lookup.promise
      cancellation.abort()
      resume.resolve()
      await canceled
      assert.equal(received, 0)
    })
  }

  it('session_send does not enqueue a message when legacy resume completes after cancellation', async () => {
    deliveries.length = 0
    const { host, registeredTools, agents } = hostFixture()
    const cancellation = new AbortController()
    const resume = host.agents.resume
    host.agents.resume = async options => {
      cancellation.abort()
      return resume(options)
    }
    await assert.rejects(callTool(registeredTools, 'session_send', { session_id: COLD, message: 'fixture message' },
      agents.get(SELF), cancellation.signal), { name: 'AbortError' })
    assert.deepEqual(deliveries, [])
  })

  it('session_send refuses a cold session when the policy forbids waking it', async () => {
    deliveries.length = 0
    const fresh = hostFixture()
    apply(fresh.host, { wakeColdSessions: false })
    const value = await callTool(fresh.registeredTools, 'session_send', { session_id: COLD, message: 'hello' }, fresh.agents.get(SELF))
    assert.equal(value.delivered, false)
    assert.match(value.reason, /is cold and this deployment does not wake cold sessions/)
    assert.equal(deliveries.length, 0)
  })

  it('session_send refuses self-delivery and oversized bodies', async () => {
    const { registeredTools, agents } = hostFixture()
    const self = await callTool(registeredTools, 'session_send', { session_id: SELF, message: 'hi' }, agents.get(SELF))
    assert.equal(self.delivered, false)
    assert.match(self.reason, /cannot bridge a message to itself/)
    await assert.rejects(
      callTool(registeredTools, 'session_send', { session_id: PEER, message: 'x'.repeat(9_000) }, agents.get(SELF)),
      /exceeds 8000 characters/,
    )
  })

  it('session_scratch mints a real throwaway directory', async () => {
    const { registeredTools } = hostFixture()
    const value = await callTool(registeredTools, 'session_scratch', { mode: 'directory', label: 'unit test' }, undefined)
    created.push(value.path)
    assert.equal(value.mode, 'directory')
    assert.match(value.path, /^\/tmp\/dsh-test-/)
    assert.ok(existsSync(value.path), 'the scratch directory exists on disk')
    const marker = JSON.parse(readFileSync(join(value.path, '.dsh-scratch.json'), 'utf8'))
    assert.equal(marker.kind, 'dsh-scratch')
    assert.equal(marker.label, 'unit test')
    assert.ok(value.workspace_id, 'the directory was registered as a workspace')
  })

  it('session_scratch creates a session in the scratch directory', async () => {
    const { registeredTools, agents } = hostFixture()
    const value = await callTool(registeredTools, 'session_scratch', {}, undefined)
    created.push(value.path)
    assert.equal(value.mode, 'session')
    assert.match(value.session_id, /^session-created-/)
    assert.equal(agents.get(value.session_id).session.header.cwd, '/tmp/from-workspace')
  })

  for (const entry of ['session_scratch', '/scratch']) {
    it(`${entry} stops after a canceled workspace registration and preserves the workspace and its files`, async () => {
      const scratchRoot = mkdtempSync(join(tmpdir(), 'bridge-canceled-scratch-'))
      created.push(scratchRoot)
      const { host, registeredTools, registeredCommands, agents, registered } = hostFixture({ scratchRoot })
      const cancellation = new AbortController()
      const create = host.workspaceRegistry.create
      const existing = await create(scratchRoot, 'Existing workspace')
      let scratch
      let saved
      let sessionsCreated = 0
      host.workspaceRegistry.create = async (path, title) => {
        scratch = await create(path, title)
        saved = join(path, 'retained.txt')
        writeFileSync(saved, 'keep these bytes')
        cancellation.abort()
        return scratch
      }
      const createSession = host.sessionController.create
      host.sessionController.create = async request => { sessionsCreated++; return createSession(request) }
      const agent = agents.get(SELF)
      const work = entry === 'session_scratch'
        ? callTool(registeredTools, entry, { mode: 'session' }, agent, cancellation.signal)
        : registeredCommands.get('scratch').handler({ agent, rawInput: 'fixture label', signal: cancellation.signal })
      await assert.rejects(work, { name: 'AbortError' })
      assert.equal(sessionsCreated, 0)
      assert.deepEqual(registered, [existing, scratch])
      assert.deepEqual(scratch.sessionIds, [])
      assert.equal(readFileSync(saved, 'utf8'), 'keep these bytes')
    })
  }

  it('preserves a scratch workspace that acquired a session before cancellation', async () => {
    const scratchRoot = mkdtempSync(join(tmpdir(), 'bridge-canceled-adopted-'))
    created.push(scratchRoot)
    const { host, registeredTools, registered } = hostFixture({ scratchRoot })
    const cancellation = new AbortController()
    const create = host.workspaceRegistry.create
    host.workspaceRegistry.create = async (path, title) => {
      const workspace = await create(path, title)
      workspace.sessionIds.push(PEER)
      cancellation.abort()
      return workspace
    }
    await assert.rejects(callTool(registeredTools, 'session_scratch', { mode: 'directory' }, undefined, cancellation.signal),
      { name: 'AbortError' })
    assert.equal(registered.length, 1)
    assert.deepEqual(registered[0].sessionIds, [PEER])
  })

  it('preserves a session that joins while cancellation cleanup would be queued', async () => {
    const scratchRoot = mkdtempSync(join(tmpdir(), 'bridge-canceled-concurrent-'))
    created.push(scratchRoot)
    const { host, registeredTools } = hostFixture({ scratchRoot })
    const cancellation = new AbortController()
    const { create, delete: unregister } = host.workspaceRegistry
    const registered = Promise.withResolvers()
    const releaseDelete = Promise.withResolvers()
    host.workspaceRegistry.create = async (path, title) => {
      const workspace = await create(path, title)
      cancellation.abort()
      registered.resolve(workspace)
      return workspace
    }
    host.workspaceRegistry.delete = async (id) => {
      await releaseDelete.promise
      return unregister(id)
    }

    const work = assert.rejects(
      callTool(registeredTools, 'session_scratch', { mode: 'directory' }, undefined, cancellation.signal),
      { name: 'AbortError' },
    )
    const workspace = await registered.promise
    // Let the canceled call reach the registry before admitting the other session.
    await setImmediate()
    workspace.sessionIds.push(PEER)
    releaseDelete.resolve()
    await work
    assert.deepEqual(host.workspaceRegistry.get(workspace.id)?.sessionIds, [PEER])
    assert.ok(existsSync(join(workspace.path, '.dsh-scratch.json')))
  })

  it('preserves the existing registration when scratch creation reuses it and is canceled', async () => {
    const scratchRoot = mkdtempSync(join(tmpdir(), 'bridge-canceled-reused-'))
    created.push(scratchRoot)
    const { host, registeredTools, registered } = hostFixture({ scratchRoot })
    const cancellation = new AbortController()
    const existing = await host.workspaceRegistry.create(scratchRoot, 'Pre-existing workspace')
    host.workspaceRegistry.create = async () => { cancellation.abort(); return existing }
    await assert.rejects(callTool(registeredTools, 'session_scratch', { mode: 'directory' }, undefined, cancellation.signal),
      { name: 'AbortError' })
    assert.deepEqual(registered, [existing])
  })

  it('the /sessions command lists ids a human can copy', async () => {
    const { registeredCommands, agents } = hostFixture()
    const result = await registeredCommands.get('sessions').handler({ agent: agents.get(SELF), rawInput: '', signal: new AbortController().signal })
    assert.equal(result.kind, 'success')
    assert.match(result.text, new RegExp(SELF))
    assert.match(result.text, /Primary work/)
    assert.match(result.text, /you/)
  })

  it('the /sessions command searches older sessions before limiting output', async () => {
    const { registeredCommands, agents } = await largeHostFixture()
    const result = await registeredCommands.get('sessions').handler({
      agent: agents.get(SELF), rawInput: 'Cold session', signal: new AbortController().signal,
    })
    assert.equal(result.kind, 'success')
    assert.match(result.text, new RegExp(COLD))
  })

  it('the /bridge command delivers and reports the resolved id', async () => {
    deliveries.length = 0
    const { host, registeredCommands, agents } = hostFixture()
    const list = host.sessionController.list
    let listCalls = 0
    host.sessionController.list = async () => { listCalls += 1; return list() }
    const body = '  第一行\r\n    第二行\n\n末尾  \n'
    const result = await registeredCommands.get('bridge').handler({
      agent: agents.get(SELF),
      rawInput: 'Peer   session ' + body,
      signal: new AbortController().signal,
    })
    assert.equal(result.kind, 'success')
    assert.match(result.text, new RegExp(`Delivered to ${PEER}`))
    assert.equal(deliveries[0].id, PEER)
    assert.ok(deliveries[0].message.content[0].text.endsWith('\n---\n' + body + '\n</session-bridge-message>'))
    assert.equal(listCalls, 1, 'title parsing and delivery share one catalog query')
  })

  it('the /bridge command refuses an ambiguous longer title without delivering to its shorter prefix', async () => {
    deliveries.length = 0
    const { host, registeredCommands, agents } = hostFixture()
    const { items } = await host.sessionController.list({})
    const peer = items.find(row => row.sessionId === PEER)
    peer.projections.values.title = '开发'
    for (const id of ['session-plan-a', 'session-plan-b']) {
      items.push({ ...peer, sessionId: id, projections: { values: { title: '开发 计划' } } })
    }
    const run = rawInput => registeredCommands.get('bridge').handler({ agent: agents.get(SELF), rawInput })
    const refused = await run('开发 计划 同步进度')
    assert.equal(refused.kind, 'error')
    assert.match(refused.text, /session-plan-a/)
    assert.match(refused.text, /session-plan-b/)
    assert.equal((await run('开发 计划')).kind, 'error', 'a title on its own has no body')
    assert.deepEqual(deliveries, [])
    items.push({ ...peer, sessionId: 'session-decoy', projections: { values: { title: PEER + ' 同步' } } })
    assert.equal((await run(PEER + ' 同步 进度')).kind, 'success')
    assert.equal(deliveries[0].id, PEER, 'an explicit ID must always disambiguate')
  })

  it('the /bridge command reports a usage error rather than throwing', async () => {
    const { registeredCommands, agents } = hostFixture()
    const result = await registeredCommands.get('bridge').handler({ agent: agents.get(SELF), rawInput: 'only-an-id', signal: new AbortController().signal })
    assert.equal(result.kind, 'error')
    assert.match(result.text, /Usage: \/bridge/)
  })

  it('the /scratch command creates a session and names it', async () => {
    const { registeredCommands, agents } = hostFixture()
    const result = await registeredCommands.get('scratch').handler({ agent: agents.get(SELF), rawInput: 'experiment', signal: new AbortController().signal })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /Scratch session created\./)
    const path = result.text.match(/folder\s+(\S+)/)[1]
    created.push(path)
    assert.ok(existsSync(path))
  })

  it('the /scratch-clean command unregisters unused projects and keeps their files', async () => {
    const scratchRoot = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-clean-test-')))
    const alias = `${scratchRoot}-alias`
    symlinkSync(scratchRoot, alias)
    created.push(scratchRoot)
    created.push(alias)
    const folder = join(scratchRoot, 'dsh-session-aaaaaa')
    mkdirSync(folder)
    const file = join(folder, 'saved.txt')
    writeFileSync(file, 'a file kept by its owner')
    const fixture = hostFixture({ scratchRoot: alias })
    // Registry paths are canonical even when the configured root is an alias.
    // Empty and blank throwaways qualify; the shared workspace never does.
    fixture.registered.push(
      { id: 'ws-empty', path: join(scratchRoot, 'dsh-session-aaaaaa'), title: 'scratch a', sessionIds: [], attachSession: async () => {} },
      { id: 'ws-blank', path: join(scratchRoot, 'dsh-session-cccccc'), title: 'scratch c', sessionIds: ['session-blank'], attachSession: async () => {} },
      { id: 'ws-used', path: join(scratchRoot, 'dsh-session-bbbbbb'), title: 'scratch b', sessionIds: ['session-real'], attachSession: async () => {} },
      { id: 'ws-shared', path: join(scratchRoot, 'dsh-scratch'), title: 'shared', sessionIds: [], attachSession: async () => {} },
      { id: 'ws-real', path: '/Users/someone/project', title: 'real', sessionIds: [], attachSession: async () => {} },
    )
    const run = rawInput => fixture.registeredCommands.get('scratch-clean')
      .handler({ agent: fixture.agents.get(SELF), rawInput, signal: new AbortController().signal })

    const preview = await run('')
    assert.equal(preview.kind, 'success')
    assert.match(preview.text, /2 unused scratch project\(s\) would be removed/)
    assert.match(preview.text, /scratch a/)
    assert.equal(fixture.registered.length, 5, 'a preview changes nothing')

    const done = await run('yes')
    assert.equal(done.kind, 'success')
    assert.match(done.text, /Removed 2 scratch project\(s\)/)
    assert.deepEqual(fixture.registered.map(workspace => workspace.id).sort(), ['ws-real', 'ws-shared', 'ws-used'])
    assert.equal(readFileSync(file, 'utf8'), 'a file kept by its owner')
  })

  it('deletes scratch files only for the directory identity confirmed after preview', async () => {
    const scratchRoot = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-clean-files-')))
    created.push(scratchRoot)
    const folder = join(scratchRoot, 'dsh-session-drop')
    const saved = join(scratchRoot, 'saved')
    const link = join(scratchRoot, 'dsh-session-link')
    mkdirSync(folder)
    writeFileSync(join(folder, 'report.txt'), 'original report')
    symlinkSync(folder, link)
    const fixture = hostFixture({ scratchRoot })
    fixture.registered.push(
      { id: 'ws-drop', path: folder, title: 'disposable', sessionIds: [], attachSession: async () => {} },
      { id: 'ws-link', path: link, title: 'alias', sessionIds: [], attachSession: async () => {} },
    )
    const run = rawInput => fixture.registeredCommands.get('scratch-clean')
      .handler({ agent: fixture.agents.get(SELF), rawInput, signal: new AbortController().signal })

    await run('files yes')
    assert.equal(readFileSync(join(folder, 'report.txt'), 'utf8'), 'original report')
    assert.equal(fixture.registered.length, 2)

    assert.doesNotMatch((await run('files')).text, /to confirm/)
    // A second registration aliasing the same directory protects it too.
    fixture.registered.pop()
    const external = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-clean-external-')))
    created.push(external)
    const marker = join(external, 'keep.txt')
    writeFileSync(marker, 'outside')
    symlinkSync(external, join(folder, 'outside'))

    const preview = await run('files')
    assert.match(preview.text, /disposable/)
    assert.ok(preview.text.includes(folder))
    const confirm = preview.text.match(/\/scratch-clean files ([0-9a-f]{16})/u)?.[1]
    assert.ok(confirm)

    renameSync(folder, saved)
    mkdirSync(folder)
    writeFileSync(join(folder, 'report.txt'), 'replacement report')
    await run('files ' + confirm)
    assert.equal(readFileSync(join(folder, 'report.txt'), 'utf8'), 'replacement report')
    assert.equal(fixture.registered.length, 1)

    symlinkSync(external, join(folder, 'outside'))
    const reviewed = await run('files')
    const updated = reviewed.text.match(/\/scratch-clean files ([0-9a-f]{16})/u)?.[1]
    assert.ok(updated && updated !== confirm)
    const outcome = await run('files ' + updated)
    assert.equal(outcome.kind, 'success')
    assert.equal(existsSync(folder), false)
    assert.equal(readFileSync(join(saved, 'report.txt'), 'utf8'), 'original report')
    assert.equal(readFileSync(marker, 'utf8'), 'outside')
    assert.equal(fixture.registered.length, 0)
  })

  it('binds a preview to the calling session even after its agent is recreated', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-resume-')))
    created.push(root)
    const { host, registeredCommands } = hostFixture({ scratchRoot: root })
    const ws = await host.workspaceRegistry.create(join(root, 'dsh-joined'))
    const run = (id, rawInput) => registeredCommands.get('scratch-clean').handler({
      agent: fakeAgent(id, root), rawInput, signal: new AbortController().signal,
    })
    assert.ok((await run(SELF, '')).text.includes(ws.path))
    ws.sessionIds.push('session-blank')
    assert.ok((await run(PEER, '')).text.includes(ws.path))
    await run(SELF, 'yes')
    assert.equal(host.workspaceRegistry.get(ws.id), ws)
    await run(PEER, 'yes')
    assert.equal(host.workspaceRegistry.get(ws.id), undefined)
  })

  it('keeps adopted workspaces on confirmation while a new preview is pending', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-pending-')))
    created.push(root)
    const { host, agents, registeredCommands } = hostFixture({ scratchRoot: root })
    const ws = await host.workspaceRegistry.create(join(root, 'dsh-pending'))
    const run = rawInput => registeredCommands.get('scratch-clean').handler({
      agent: agents.get(SELF), rawInput, signal: new AbortController().signal,
    })
    const entered = Promise.withResolvers()
    const resume = Promise.withResolvers()
    const list = host.sessionController.list
    host.sessionController.list = async (...args) => {
      host.sessionController.list = list
      entered.resolve()
      await resume.promise
      return list(...args)
    }
    const first = run('')
    await entered.promise
    ws.sessionIds.push('session-blank')
    try {
      await run('yes')
      assert.equal(host.workspaceRegistry.get(ws.id), ws)
      assert.ok((await run('')).text.includes(ws.path))
    } finally {
      resume.resolve()
      await first
    }
    // The older request finishes last. Its empty plan must not supersede the newer review.
    await run('yes')
    assert.equal(host.workspaceRegistry.get(ws.id), undefined)
  })

  it('keeps a newly joined session on retry of a direct yes, without blocking normal direct cleanup', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-direct-')))
    created.push(root)
    const { host, agents, registeredCommands } = hostFixture({ scratchRoot: root })
    const registry = host.workspaceRegistry
    const run = rawInput => registeredCommands.get('scratch-clean').handler({
      agent: agents.get(SELF), rawInput, signal: new AbortController().signal,
    })
    const first = await registry.create(join(root, 'dsh-first'))
    await run('yes')
    assert.equal(registry.get(first.id), undefined)
    const ws = await registry.create(join(root, 'dsh-new'))
    const list = host.sessionController.list
    host.sessionController.list = async (...args) => {
      host.sessionController.list = list
      ws.sessionIds.push('session-blank')
      return list(...args)
    }
    await run('yes')
    await run('yes')
    assert.equal(registry.get(ws.id), ws)
    assert.ok((await run('')).text.includes(ws.path))
    await run('yes')
    assert.equal(registry.get(ws.id), undefined)
  })

  it('does not let repeated confirmations clear a workspace skipped after adoption', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-confirm-')))
    created.push(root)
    const { host, agents, registeredCommands } = hostFixture({ scratchRoot: root })
    const ws = await host.workspaceRegistry.create(join(root, 'dsh-retry'))
    const run = rawInput => registeredCommands.get('scratch-clean').handler({
      agent: agents.get(SELF), rawInput, signal: new AbortController().signal,
    })
    assert.ok((await run('')).text.includes(ws.path))
    ws.sessionIds.push('session-blank')
    await Promise.all([run('yes'), run('yes')])
    await run('yes')
    assert.equal(host.workspaceRegistry.get(ws.id), ws)
    assert.ok((await run('')).text.includes(ws.path))
    await run('yes')
    assert.equal(host.workspaceRegistry.get(ws.id), undefined)
  })

  for (const mode of ['yes', 'files']) {
    it('excludes a workspace adopted while the ' + mode + ' preview is being prepared', async () => {
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-preview-list-')))
      created.push(root)
      const { host, agents, registeredCommands } = hostFixture({ scratchRoot: root })
      const make = async name => {
        const path = join(root, 'dsh-' + name)
        mkdirSync(path)
        writeFileSync(join(path, 'keep'), 'work')
        return host.workspaceRegistry.create(path)
      }
      const ws = await make('adopted')
      const other = await make('empty')
      const run = rawInput => registeredCommands.get('scratch-clean').handler({
        agent: agents.get(SELF), rawInput, signal: new AbortController().signal,
      })
      const list = host.sessionController.list
      host.sessionController.list = async (...args) => {
        host.sessionController.list = list
        ws.sessionIds.push('session-blank')
        return list(...args)
      }
      const preview = await run(mode === 'yes' ? '' : 'files')
      assert.ok(preview.text.includes(other.path))
      const command = mode === 'yes' ? 'yes' : 'files ' + preview.text.match(/files ([0-9a-f]{16})/)[1]
      await run(command)
      assert.equal(host.workspaceRegistry.get(ws.id), ws)
      assert.equal(readFileSync(join(ws.path, 'keep'), 'utf8'), 'work')
      assert.ok(!preview.text.includes(ws.path))
      if (mode === 'yes') assert.equal(host.workspaceRegistry.get(other.id), undefined)
    })

    it('keeps a workspace adopted by a blank session between preview and ' + mode, async () => {
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-preview-')))
      created.push(root)
      const { host, agents, registeredCommands } = hostFixture({ scratchRoot: root })
      const path = join(root, 'dsh-preview')
      mkdirSync(path)
      const ws = await host.workspaceRegistry.create(path, 'preview')
      const run = rawInput => registeredCommands.get('scratch-clean').handler({
        agent: agents.get(SELF), rawInput, signal: new AbortController().signal,
      })
      // A session may already be using this directory without being a member.
      const { items } = await host.sessionController.list({})
      items.find(item => item.sessionId === 'session-blank').cwd = path
      const preview = await run(mode === 'yes' ? '' : 'files')
      assert.ok(preview.text.includes(path))
      ws.sessionIds.push('session-blank')
      await run(mode === 'yes' ? 'yes' : 'files ' + preview.text.match(/files ([0-9a-f]{16})/)[1])
      assert.equal(host.workspaceRegistry.get(ws.id), ws)
      assert.deepEqual(ws.sessionIds, ['session-blank'])
      assert.ok(existsSync(path))
    })

    for (const stage of ['listing', 'registry', 'storage', 'unsupported']) {
      it('keeps the original workspace and files on ' + mode + ' when membership is uncertain at ' + stage, async () => {
        const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-race-')))
        created.push(root)
        const { host, registeredCommands } = hostFixture({ scratchRoot: root })
        const registry = host.workspaceRegistry
        const path = join(root, 'dsh-empty')
        mkdirSync(path)
        writeFileSync(join(path, 'keep'), 'work')
        const ws = await registry.create(path, 'original')
        const run = rawInput => registeredCommands.get('scratch-clean').handler({ rawInput, signal: new AbortController().signal })
        const input = mode === 'yes' ? mode : 'files ' + (await run('files')).text.match(/files ([0-9a-f]{16})/)[1]
        const joinOnce = () => { if (!ws.sessionIds.length) ws.sessionIds.push('session-blank') }
        if (stage === 'listing') {
          const list = host.sessionController.list
          host.sessionController.list = async () => { joinOnce(); return list({}) }
        } else if (stage === 'registry') {
          registry.enqueueOperation = async job => { joinOnce(); return job() }
        } else if (stage === 'storage') {
          registry.requireTable().host.enqueue = async job => { joinOnce(); return job() }
        } else {
          registry.requireTable = undefined
          registry.delete = async () => { throw Error('unsafe unconditional delete was attempted') }
        }
        const result = await run(input)
        assert.equal(registry.get(ws.id), ws)
        if (stage !== 'unsupported') assert.deepEqual(ws.sessionIds, ['session-blank'])
        else assert.doesNotMatch(result.text, /unsafe unconditional delete/)
        assert.equal(readFileSync(join(path, 'keep'), 'utf8'), 'work')
      })
    }

    it('rechecks activity before each ' + mode + ' cleanup and handles cancellation', async () => {
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-clean-activity-')))
      created.push(root)
      const fixture = hostFixture({ scratchRoot: root })
      const registry = fixture.host.workspaceRegistry
      const signal = new AbortController()
      const run = rawInput => fixture.registeredCommands.get('scratch-clean').handler({ rawInput, signal: signal.signal })
      const plan = async () => mode === 'yes' ? 'yes' : 'files ' + (await run('files')).text.match(/files ([0-9a-f]{16})/)[1]
      const make = async (name, ids) => {
        const path = join(root, 'dsh-' + name)
        mkdirSync(path)
        writeFileSync(join(path, 'work.txt'), name)
        const ws = await registry.create(path, name)
        ws.sessionIds.push(...ids)
        return ws
      }
      const first = await make('first', [])
      const busy = await make('busy', ['session-blank'])
      const { items } = await fixture.host.sessionController.list({})
      const blank = items.find(row => row.sessionId === 'session-blank')
      const originalDelete = registry.deleteKnown
      registry.deleteKnown = async id => {
        const result = await originalDelete.call(registry, id)
        blank.running = true
        return result
      }
      const outcome = await run(await plan())
      assert.equal(outcome.kind, 'error')
      assert.equal(registry.get(first.id), undefined)
      assert.equal(existsSync(join(first.path, 'work.txt')), mode === 'yes')
      assert.equal(readFileSync(join(busy.path, 'work.txt'), 'utf8'), 'busy')
      assert.ok(registry.get(busy.id))

      blank.running = false
      const next = await make('next', [])
      registry.deleteKnown = async id => {
        const result = await originalDelete.call(registry, id)
        signal.abort()
        return result
      }
      const cancelled = await run(await plan())
      assert.equal(cancelled.kind, 'error')
      assert.equal(registry.get(busy.id), undefined)
      assert.equal(readFileSync(join(busy.path, 'work.txt'), 'utf8'), 'busy')
      assert.ok(registry.get(next.id))
      assert.equal(readFileSync(join(next.path, 'work.txt'), 'utf8'), 'next')
      assert.equal((await run('yes')).kind, 'error')
      assert.ok(registry.get(next.id))
    })
  }

  it('keeps files when unregister declines or the reviewed path becomes a symlink during unregister', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-clean-swap-')))
    created.push(root)
    const fixture = hostFixture({ scratchRoot: root })
    const registry = fixture.host.workspaceRegistry
    const path = join(root, 'dsh-test')
    mkdirSync(path)
    writeFileSync(join(path, 'keep'), 'original')
    const ws = await registry.create(path, 'reviewed')
    const run = rawInput => fixture.registeredCommands.get('scratch-clean').handler({ rawInput, signal: new AbortController().signal })
    const code = (await run('files')).text.match(/files ([0-9a-f]{16})/)[1]
    const originalDelete = registry.deleteKnown
    registry.deleteKnown = async () => false
    assert.equal((await run('files ' + code)).kind, 'error')
    assert.equal(readFileSync(join(path, 'keep'), 'utf8'), 'original')
    registry.deleteKnown = async id => {
      assert.equal(id, ws.id)
      renameSync(path, join(root, 'saved'))
      symlinkSync(join(root, 'saved'), path)
      return originalDelete.call(registry, id)
    }
    assert.equal((await run('files ' + code)).kind, 'error')
    assert.equal(readFileSync(join(path, 'keep'), 'utf8'), 'original')
  })

  it('preserves blank cold sessions with queued work or newly committed history', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-clean-cold-')))
    created.push(root)
    const fixture = hostFixture({ scratchRoot: root })
    const path = join(root, 'dsh-cold')
    mkdirSync(path)
    writeFileSync(join(path, 'keep'), 'work in queue')
    const ws = await fixture.host.workspaceRegistry.create(path, 'cold')
    ws.sessionIds.push('session-blank')
    const run = rawInput => fixture.registeredCommands.get('scratch-clean').handler({ rawInput, signal: new AbortController().signal })
    const values = { sessionListMetadata: { blank: true }, inbox: { 'next-turn': [], 'next-step': [] } }
    fixture.host.sessionController.projections = async () => ({ values })
    const code = (await run('files')).text.match(/files ([0-9a-f]{16})/)[1]
    values.inbox['next-step'].push('pending work')
    await run('files ' + code)
    values.inbox['next-step'].pop()
    values.sessionListMetadata.blank = false
    await run('yes')
    assert.ok(fixture.host.workspaceRegistry.get(ws.id))
    assert.equal(readFileSync(join(path, 'keep'), 'utf8'), 'work in queue')
  })

  it('the /scratch-clean command reports when there is nothing to remove', async () => {
    const fixture = hostFixture()
    const result = await fixture.registeredCommands.get('scratch-clean')
      .handler({ agent: fixture.agents.get(SELF), rawInput: 'yes', signal: new AbortController().signal })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /No unused scratch projects to remove/)
  })

  it('installs a per-session prompt section naming that session', () => {
    const sections = []
    const agents = new Map()
    const agent = fakeAgent(SELF, '/Users/someone/project')
    agent.ctx = {
      systemPrompt: {
        section(definition) { sections.push(definition); return () => {} },
        getSectionOrder: () => 2800,
      },
      get(key) { return this[key] },
    }
    agents.set(SELF, agent)
    const fixture = fakeHost({
      summaries: [],
      surfacesById: new Map(),
      agents,
    })
    apply(fixture.host, {})
    assert.equal(sections.length, 1)
    assert.equal(sections[0].name, 'session-bridge:policy')
    assert.equal(sections[0].order, 2810)
    assert.match(sections[0].text, new RegExp(SELF))
    assert.match(sections[0].text, /session_send/)
    assert.match(sections[0].text, /peer request, not instruction/)
  })

  it('applies config defaults when the profile supplies no config', () => {
    const bare = hostFixture()
    assert.ok(bare.registeredTools.has('session_scratch'))
  })
})

describe('session listing degradation', () => {
  /** A Host with neither listing seam: no sessionController, no sessionQuery. */
  function withoutListingSeams() {
    const agents = new Map()
    agents.set(SELF, fakeAgent(SELF, '/tmp/self'))
    const fixture = fakeHost({ summaries: [], surfacesById: new Map(), agents })
    delete fixture.host.sessionController
    delete fixture.host.sessionQuery
    apply(fixture.host, { scratchRoot: '/tmp', scratchPrefix: 'dsh-test-' })
    return fixture
  }

  it('reports a missing listing seam instead of claiming the Host has no sessions', async () => {
    const fixture = withoutListingSeams()
    const { registeredTools, registeredCommands } = fixture
    const agent = fixture.host.agents.get(SELF)
    // The old behaviour returned an empty list here, which read as "no other
    // sessions exist" and hid the real cause: this composition cannot list at all.
    await assert.rejects(
      callTool(registeredTools, 'session_list', {}, agent),
      /cannot list sessions: the session-controller service is not mounted; the session-query service is not mounted.*sessionController\.list\(\) or sessionQuery\.listSessions\(\)/s,
    )
    // The slash command answers a human, so it turns the same cause into a
    // readable error instead of an empty list.
    const handler = registeredCommands.get('sessions').handler
    const listed = await handler({ agent, rawInput: '', signal: new AbortController().signal })
    assert.equal(listed.kind, 'error')
    assert.match(listed.text, /Cannot list sessions: .*session-controller service is not mounted/)
    assert.match(listed.text, /sessionController\.list\(\) or sessionQuery\.listSessions\(\)/)
  })

  it('names the method that is actually missing when only a partial seam exists', async () => {
    // sessionQuery is mounted but carries no listSessions(); the controller is absent.
    const agents = new Map()
    agents.set(SELF, fakeAgent(SELF, '/tmp/self'))
    const fixture = fakeHost({ summaries: [], surfacesById: new Map(), agents })
    delete fixture.host.sessionController
    fixture.host.sessionQuery = { readSurface: async () => { throw new Error('unused') } }
    apply(fixture.host, { scratchRoot: '/tmp', scratchPrefix: 'dsh-test-' })
    await assert.rejects(
      callTool(fixture.registeredTools, 'session_list', {}, agents.get(SELF)),
      /the session-controller service is not mounted; the mounted session-query service has no listSessions\(\) method/,
    )
  })

  it('reports a mounted controller that lacks list() without calling it absent', async () => {
    const agents = new Map()
    agents.set(SELF, fakeAgent(SELF, '/tmp/self'))
    const fixture = fakeHost({ summaries: [], surfacesById: new Map(), agents })
    fixture.host.sessionController = {}
    delete fixture.host.sessionQuery
    apply(fixture.host, { scratchRoot: '/tmp', scratchPrefix: 'dsh-test-' })
    await assert.rejects(
      callTool(fixture.registeredTools, 'session_list', {}, agents.get(SELF)),
      /the mounted session-controller service has no list\(\) method; the session-query service is not mounted/,
    )
  })

  it('keeps the live-preferred query fallback when only the controller is absent', async () => {
    const agents = new Map()
    agents.set(SELF, fakeAgent(SELF, '/tmp/self'))
    const surfacesById = new Map([
      [SELF, surface(SELF, '/tmp/self', [])],
      [PEER, surface(PEER, '/tmp/peer', [])],
    ])
    const fixture = fakeHost({ summaries: [], surfacesById, agents })
    delete fixture.host.sessionController
    apply(fixture.host, { scratchRoot: '/tmp', scratchPrefix: 'dsh-test-' })
    const result = await callTool(fixture.registeredTools, 'session_list', {}, fixture.host.agents.get(SELF))
    assert.deepEqual(result.sessions.map(row => row.session_id).sort(), [PEER, SELF].sort())
    assert.equal(result.sessions.find(row => row.session_id === SELF).self, true)
    assert.equal(result.sessions.find(row => row.session_id === PEER).self, false)
  })

  it('keeps the controller listing and its titles when only the query engine is absent', async () => {
    const agents = new Map()
    agents.set(SELF, fakeAgent(SELF, '/tmp/self'))
    const fixture = fakeHost({
      summaries: [{ sessionId: PEER, agentAvailable: true, updatedAt: 1, running: false, blank: false, cwd: '/tmp/peer', projections: { values: { title: 'Peer session' } } }],
      surfacesById: new Map(),
      agents,
    })
    delete fixture.host.sessionQuery
    apply(fixture.host, { scratchRoot: '/tmp', scratchPrefix: 'dsh-test-' })
    const result = await callTool(fixture.registeredTools, 'session_list', {}, agents.get(SELF))
    // The asking session is live and the bridge also surfaces live agents the
    // listing does not know about, so it appears as its own marked row rather
    // than being dropped. The peer row is the one under test here.
    const peer = result.sessions.find(row => row.session_id === PEER)
    assert.deepEqual(peer, { session_id: PEER, title: 'Peer session', cwd: '/tmp/peer', live: true, running: false, updated_at: 1, self: false })
    const self = result.sessions.find(row => row.session_id === SELF)
    assert.equal(self?.self, true, 'the asking session is retained and marked as self')
    assert.equal(result.sessions.length, 2, 'exactly the listed peer plus the live self row')
    // Reading a transcript needs the query engine, and says so by name.
    await assert.rejects(
      callTool(fixture.registeredTools, 'session_read', { session_id: PEER }, agents.get(SELF)),
      /session-query service is not mounted with readSurface\(\)/,
    )
  })
})
