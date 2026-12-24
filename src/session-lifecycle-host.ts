/** Admit only the lifecycle service implementations covered by the compatibility checks. */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { HostContext } from './dsh.ts'

// These private seams are deliberately narrower than Bridge's other features.
// Compare the raw prototype, not Cordis's traced `service.constructor` wrapper.
const REVIEWED = {
  sessionPersistence: '3b266ac3f592216e5967eedce615630e07024c68637fe9f86ba152419805c3f7',
  workspaceRegistry: '0f77c69b0ba7304ca545382ff28a54223b676ae3b11dd7f98931be92fd070c09',
  sessionProjectionCache: 'd2be1d374a7320e09e837ea912a40aadf4e34e532f7b3e7826ab994948b5a83b',
  sessionQuery: '442848396e7bcd64362ce13ee0322bb2c38ca8153d73ead968c806c67c98eb58',
} as const
// The 0.3 JSONL catalog includes revision metadata. Bind the whole service
// set together so an unreviewed mix cannot inherit permanent deletion.
const RC2_JSONL = {
  sessionPersistence: 'fb961f309048536f1da02a0bdad38855c38961e0e2c62f17198810f8b08c372b',
  workspaceRegistry: '8f5fa65760fdd52b769c6e70fa6a35847d98add054a3268e78014bee8f48096b',
  sessionProjectionCache: '92ba8b8109f09a37e9f980fc38db94e6e37cafc78864b29e58a94bbcaa44e139',
  sessionQuery: '870fcc88be7f03c25e4386bbd4bba603eb7786c132f43b0037d59dba85d82055',
  sessions: '460f2b1ce226e51ccdd774fe4a224a8492cca58bd5ac53ade7222709708562f4',
  agents: 'bb33d650b032a21586b99c349c6ead58c097a5f3a18870bb074bdb391426a984',
  sessionController: 'ee0d1bbe55c9533a9a2e4fab3a3fca1d2e37d05dae2f370550b11449cd8e3e33',
  owner: '48839d32ccab5e3f96f6ea474e0fb6a119e98d24e1aaf313347e11c99139bfb1',
  commands: 'cfd08c60b7847c4651bd4900ca0af0b50d22842743c59a1addb25c80be13a1f9',
} as const
// The API controller may already have open sessions when Bridge is hot-loaded.
// Only that exact controller's own per-session teardown can release its writer.
const RC2_OWNER = {
  fiber: 'dc90107e6fff72a54e92ce3cf6158e76cec23fd11c631856f693a15479802c85',
  factory: '019e728cd09412e77d7e63485409fc8f9453780cdde3ef4d10132761902bf4c3',
  agent: 'e1d2654e78f55a08e9c7c641c8e94b96e9f42b5bfe798c303524dcae7d7dfbed',
}

/** The first generation is unnumbered. Reject mixed encodings and unknown generations. */
export function isRc2SessionFile(name: string, compression?: string): boolean {
  if (compression !== 'none' && compression !== 'zstd') return false
  if (name.includes('.jsonl.zstd') !== (compression === 'zstd')) return false
  return /^session(?:\.v[1-4])?\.jsonl(?:\.zstd)?$/u.test(name)
    || /^session\.migration\.[a-f0-9]{16}\.jsonl(?:\.zstd)?\.tmp$/u.test(name)
    || /^session\.v4\.jsonl(?:\.zstd)?\.[a-f0-9]{12}\.tmp$/u.test(name)
}

export const REVIEWED_PLACEMENT = {
  profileOwner: RC2_JSONL.owner,
  workingDirectory: 'fa1f32c3a197be743b381febe6cbbaff12b2247fa417d640f4fd74e72f8f1ef3',
  controllerOwner: '7c5074f7b7c455ec7c0903f43cbb37381190b7bd554bccbff74296a3e329a6e7',
  candidateMatches: 'b5d795301ea6097279d6823691924c40bb491efc042237708199a60da268a375',
  readSessionHeader: '041207d502053392281e4e21775f42b1458acec9cfe2df00667576b92abd53d3',
} as const
// The installed 0.1.0 persistence/workspace pair has native lifecycle locks
// and move overrides. Its controller deletion method is unsafe and is bypassed.
export const LEGACY = {
  sessionPersistence: '26d5c499ca2781c8f02604a727cb0f2b376a48a8fd56e5de939f8194592a1063',
  workspaceRegistry: '924f5bcc2e7fe8e71eddf306781a7797aac9b96c4dd4dd59f514548765e6b59c',
  lease: '4299bd33a2590fe367b40e9b0129ce89a402464b2764d14633c59ba88e9acc0c',
  owner: 'c5339e44a6d5930d8d46afb70490c9d842b6de99440ee25131fac4c65ca52126',
  registry: 'c91556bb3126a811df40e319ccb98ffba75a119c79d8c97c33999f4c478da0f2',
  deleteSession: '703ae11c5b1f96b83f379b5c70325a4d7be7a90af627aed8116358fb33de57d5',
  deleteArchivedSession: '1c887f0de84ecab08d155d7a220da542a812ff9b329af3c7f84111307ff271ed',
} as const

export interface Header { id: string; cwd?: string; parentSession?: string }
export interface Lease { release(): Promise<void> }
export interface LeaseClass { acquire(directory: string, id: string, filename: string): Promise<Lease> }
export interface Handle { flush(): Promise<void>; close(): Promise<void> }
export type DirectoryEvent = 'working-directory/change' | 'workspace-root/change'
interface WorkingDirectoryChange { type: DirectoryEvent; seq: number; time: number; data: { cwd: string } }
export interface MoveHandle extends Handle {
  header: Header
  read(): Promise<{ events: readonly { type: string; data?: { cwd?: string } }[] }>
  append(events: readonly WorkingDirectoryChange[]): Promise<void>
}
export interface Persistence {
  readonly compression?: string
  root: string
  tracker: { claimWrite(id: string): void; releaseClaim(id: string): void }
  coldLogMemo: Map<string, unknown>
  migrationPreparations: Map<string, unknown>
  acquireLease(id: string, cwd: undefined, dir: string): Promise<Lease>
  findLog(id: string, signal?: AbortSignal): Promise<{ currentPath: string } | undefined>
  list(): Promise<{ header: Header }[]>
  stat(id: string): Promise<{ header: Header } | undefined>
  open(id: string, access: 'read' | 'write'): Promise<MoveHandle>
  writeDeletionTombstone?(directory: string, id: string): Promise<void>
}
export interface WorkspaceEntity {
  id: string
  path: string
  sessionIds: readonly string[]
  attachSession(id: string): Promise<void>
  detachSession(id: string): Promise<void>
}
export interface Workspace {
  headers: Map<string, Header>
  sessionPaths: Map<string, string>
  missingSessionPaths: Set<string>
  invalidSessionPaths: Map<string, string>
  list(): WorkspaceEntity[]
  get(id: string): WorkspaceEntity | undefined
  requireTable(): { get(id: string): { sessionIds: readonly string[] } | undefined }
  host: {
    candidateMatches(id: string, path: string): boolean
    readSessionHeader(id: string): Promise<Header>
  }
  enqueueOperation<T>(operation: () => Promise<T>): Promise<T>
  requireState(): { archivedSessionIds: string[]; pinnedSessionIds: string[] }
  setState(state: ReturnType<Workspace['requireState']>): Promise<void>
  detachSession?(id: string): Promise<void>
}
export interface Query {
  config: { path: string }
  observeSession(id: string): Promise<{
    events: readonly { type: string }[]
    projections?: { values: { inbox?: { 'next-turn': readonly unknown[]; 'next-step': readonly unknown[] } } }
    [Symbol.dispose](): void
  }>
  _db?: unknown
  _observations: { cache: Map<string, unknown> }
  _serialized<T>(signal: undefined, operation: () => Promise<T>): Promise<T>
  _ensureReady(signal?: AbortSignal): Promise<void>
  _reconcile(signal?: AbortSignal): Promise<void>
}
export interface Cache { requireTable(): { delete(id: string): Promise<unknown> } }
export interface Agent {
  id: string
  status: string
  inbox: { nextTurn: readonly unknown[]; nextStep: readonly unknown[] }
  session: { header: Header }
}
export interface AgentHandle { agent: Agent; dispose(): Promise<void> }
export interface Agents { get(id: string): Agent | undefined; list(): Agent[] }
/** Refusals are stable across HTTP and the native adapter verification. */
export function refuse(reason: string): never { throw new Error(`session/delete-${reason}`) }
export function missing(error: unknown): boolean { return (error as NodeJS.ErrnoException)?.code === 'ENOENT' }
export const digest = (value: string): string => createHash('sha256').update(value).digest('hex')

type Cleanup = (() => Promise<void> | void) & { [symbol: symbol]: { label?: string } | undefined }
interface ApiOwner { ctx: { fiber: { _disposables: Iterable<Cleanup> } } }

/** Resolve an existing idle API owner without detaching a foreign Agent or disposing the controller. */
export function controllerHandle(ctx: HostContext, agent: Agent): AgentHandle | undefined {
  const controller = ctx.get('sessionController') as { agents: ApiOwner; commands: ApiOwner }
  const agents = ctx.get('agents') as Agents & { factory?: { target: object } }
  const fiber = controller.agents.ctx.fiber
  const factory = agents.factory?.target
  if (fiber !== controller.commands.ctx.fiber || !factory
    || digest(Object.getPrototypeOf(fiber).constructor.toString()) !== RC2_OWNER.fiber
    || digest(Object.getPrototypeOf(factory).constructor.toString()) !== RC2_OWNER.factory
    || digest(Object.getPrototypeOf(agent).constructor.toString()) !== RC2_OWNER.agent) return
  const effects = () => Array.from(fiber._disposables).filter(fn =>
    fn[Symbol.for('cordis.effect')]?.label === `agentLoop.lifecycle(${agent.id})`)
  const [release, ...others] = effects()
  if (!release || others.length) return
  return { agent, async dispose() {
    const current = effects()
    if (agents.get(agent.id) !== agent || current.length !== 1 || current[0] !== release) refuse('owned')
    await release()
  } }
}

/** Do not advertise the known 0.1.0 controller while the safe adapter is absent. */
export function hasLegacyDeletion(controller: object): boolean {
  return (['deleteSession', 'deleteArchivedSession'] as const).some(key => {
    const value: unknown = Object.getOwnPropertyDescriptor(controller, key)?.value
    return typeof value === 'function' && digest(value.toString()) === LEGACY[key]
  })
}

export function admitLifecycleHost(ctx: HostContext) {
  const storage = ctx.get('sessionPersistence')
  const legacy = storage !== undefined
    && digest(Object.getPrototypeOf(storage).constructor.toString()) === LEGACY.sessionPersistence
  const rc2 = storage !== undefined
    && digest(Object.getPrototypeOf(storage).constructor.toString()) === RC2_JSONL.sessionPersistence
  const controller = ctx.get('sessionController') as { agents?: object; commands?: object }
  for (const [name, fingerprint] of Object.entries(rc2 ? RC2_JSONL : REVIEWED)) {
    const service = name === 'owner' ? controller.agents : name === 'commands' ? controller.commands : ctx.get(name)
    if (!rc2 && name === 'sessionProjectionCache' && service === undefined) continue
    const expected = legacy && (name === 'sessionPersistence' || name === 'workspaceRegistry') ? LEGACY[name] : fingerprint
    if (service === undefined || digest(Object.getPrototypeOf(service).constructor.toString()) !== expected) refuse('unsupported')
  }
  return {
    legacy, rc2,
    persistence: storage as Persistence,
    workspace: ctx.get('workspaceRegistry') as Workspace,
    query: ctx.get('sessionQuery') as Query,
    cache: ctx.get('sessionProjectionCache') as Cache | undefined,
    agents: ctx.get('agents') as Agents,
  }
}

export async function supportsBundledMovement(ctx: HostContext, rc2 = false): Promise<boolean> {
  const profile = ctx.get('profileContext') as { installAnchor?: unknown } | undefined
  if (typeof profile?.installAnchor !== 'string') refuse('unsupported')
  const host = JSON.parse(await readFile(profile.installAnchor, 'utf8')) as { version?: string }
  if (rc2) {
    if (host.version !== '0.3.0-rc.2' && host.version !== '0.3.0-rc.3' && host.version !== '0.3.0-rc.4') refuse('unsupported')
    // 0.3 ignores legacy directory events. Require the reviewed projection,
    // in addition to the exact controller and JSONL services admitted above.
    const directory = ctx.get('workingDirectory')
    return host.version === '0.3.0-rc.4' && directory != null
      && digest(Object.getPrototypeOf(directory)?.constructor?.toString() ?? '') === REVIEWED_PLACEMENT.workingDirectory
  }
  const supportsMove = host.version === '0.2.2-rc.4' || host.version === '0.2.2-rc.5'
  if (!supportsMove && host.version !== '0.2.2-rc.3') refuse('unsupported')
  return supportsMove
}

/** Preserve the caller's traced `this`; never bind registry methods to our scope. */
export function patchLifecycleMethod<T extends object, K extends keyof T>(target: T, key: K,
  wrap: (original: (...args: never[]) => unknown) => (...args: never[]) => unknown, reviewedWrapper?: string): () => void {
  const previous = Object.getOwnPropertyDescriptor(target, key)
  // Only the exact reviewed lifecycle wrappers may be layered. Unknown
  // extensions and another Bridge adapter still refuse, without replacing them.
  if (previous !== undefined && (reviewedWrapper === undefined || typeof previous.value !== 'function'
    || digest(previous.value.toString()) !== reviewedWrapper)) refuse('unsupported')
  let owner: object | null = target
  let descriptor: PropertyDescriptor | undefined = previous
  while (descriptor === undefined && (owner = Object.getPrototypeOf(owner)) !== null) {
    descriptor = Object.getOwnPropertyDescriptor(owner, key)
  }
  if (typeof descriptor?.value !== 'function') refuse('unsupported')
  const value = wrap(descriptor.value as (...args: never[]) => unknown)
  Object.defineProperty(target, key, { configurable: true, writable: true, enumerable: previous?.enumerable ?? false, value })
  return () => {
    if (Object.getOwnPropertyDescriptor(target, key)?.value !== value) return
    if (previous !== undefined) Object.defineProperty(target, key, previous)
    else Reflect.deleteProperty(target, key)
  }
}
