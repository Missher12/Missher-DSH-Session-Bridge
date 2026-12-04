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
export const REVIEWED_PLACEMENT = {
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
interface WorkingDirectoryChange { type: 'working-directory/change'; seq: number; time: number; data: { cwd: string } }
export interface MoveHandle extends Handle {
  header: Header
  read(): Promise<{ events: readonly { type: string; data?: { cwd?: string } }[] }>
  append(events: readonly WorkingDirectoryChange[]): Promise<void>
}
export interface Persistence {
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
  for (const [name, fingerprint] of Object.entries(REVIEWED)) {
    const service = ctx.get(name)
    if (name === 'sessionProjectionCache' && service === undefined) continue
    const expected = legacy && (name === 'sessionPersistence' || name === 'workspaceRegistry') ? LEGACY[name] : fingerprint
    if (service === undefined || digest(Object.getPrototypeOf(service).constructor.toString()) !== expected) refuse('unsupported')
  }
  return {
    legacy,
    persistence: storage as Persistence,
    workspace: ctx.get('workspaceRegistry') as Workspace,
    query: ctx.get('sessionQuery') as Query,
    cache: ctx.get('sessionProjectionCache') as Cache | undefined,
    agents: ctx.get('agents') as Agents,
  }
}

export async function supportsBundledMovement(ctx: HostContext): Promise<boolean> {
  const profile = ctx.get('profileContext') as { installAnchor?: unknown } | undefined
  if (typeof profile?.installAnchor !== 'string') refuse('unsupported')
  const host = JSON.parse(await readFile(profile.installAnchor, 'utf8')) as { version?: string }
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
