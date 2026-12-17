import { randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readFile, readdir, realpath, rename, unlink } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { digest, missing, refuse } from './session-lifecycle-host.ts'

export interface DeletionRecord { version: 1; id: string; directory: string; done: boolean }
export interface MoveRecord { version: 1; id: string; target: string; previous?: string; done: boolean }

const JOURNAL_DIRECTORY = '.session-bridge-deletion'
const RECORD_NAME = /^[a-f0-9]{64}\.json$/u
const recordName = (id: string): string => digest(id) + '.json'

export async function syncDirectory(path: string): Promise<void> {
  if (process.platform === 'win32') return
  const handle = await open(path, 'r')
  try { await handle.sync() } finally { await handle.close() }
}

async function ensureDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 })
  if (!(await lstat(path)).isDirectory()) refuse('unsupported')
}

async function readRecord(directory: string, name: string): Promise<Partial<DeletionRecord & MoveRecord>> {
  const path = join(directory, name)
  if (!(await lstat(path)).isFile()) refuse('unsupported')
  const value = JSON.parse(await readFile(path, 'utf8')) as Partial<DeletionRecord & MoveRecord>
  if (value.version !== 1 || typeof value.id !== 'string' || recordName(value.id) !== name
    || typeof value.done !== 'boolean') refuse('unsupported')
  return value
}

async function writeRecord(directory: string, record: DeletionRecord | MoveRecord): Promise<void> {
  const path = join(directory, recordName(record.id))
  const temporary = `${path}.${randomUUID()}.tmp`
  const file = await open(temporary, 'wx', 0o600)
  try {
    try { await file.writeFile(JSON.stringify(record)); await file.sync() } finally { await file.close() }
    await rename(temporary, path)
    await syncDirectory(directory)
  } finally {
    await unlink(temporary).catch(error => { if (!missing(error)) throw error })
  }
}

/** Keeps the existing directory layout and version-1 journal files. */
export class LifecycleJournal {
  private readonly directory: string
  private readonly records: string
  private readonly moves: string
  readonly lockDirectory: string

  private constructor(readonly root: string) {
    this.directory = join(root, JOURNAL_DIRECTORY)
    this.records = join(this.directory, 'records')
    this.moves = join(this.directory, 'moves')
    this.lockDirectory = join(this.directory, 'lock')
  }

  static async open(root: string): Promise<LifecycleJournal> {
    await mkdir(root, { recursive: true })
    const journal = new LifecycleJournal(await realpath(root))
    for (const path of [journal.directory, journal.records, journal.lockDirectory]) await ensureDirectory(path)
    await syncDirectory(journal.directory)
    await syncDirectory(journal.root)
    return journal
  }

  private async readDeletion(name: string, expectedId?: string): Promise<DeletionRecord> {
    const value = await readRecord(this.records, name)
    if (typeof value.directory !== 'string' || (expectedId !== undefined && value.id !== expectedId)) refuse('unsupported')
    return value as DeletionRecord
  }

  async deletion(id: string): Promise<DeletionRecord | undefined> {
    try { return await this.readDeletion(recordName(id), id) }
    catch (error) { if (missing(error)) return undefined; throw error }
  }

  // One directory snapshot per catalog read, independent of session count.
  async deletionFilter(): Promise<((id: string) => boolean) | undefined> {
    const records = new Set((await readdir(this.records)).filter(name => RECORD_NAME.test(name)))
    if (records.size) return id => records.has(recordName(id))
  }

  async *deletions(): AsyncIterable<DeletionRecord> {
    for (const name of await readdir(this.records)) {
      if (RECORD_NAME.test(name)) yield await this.readDeletion(name)
    }
  }

  writeDeletion(record: DeletionRecord): Promise<void> { return writeRecord(this.records, record) }

  async *openMoves(): AsyncIterable<MoveRecord> {
    await ensureDirectory(this.moves)
    await syncDirectory(this.directory)
    for (const name of await readdir(this.moves)) {
      if (!RECORD_NAME.test(name)) continue
      const value = await readRecord(this.moves, name)
      if (typeof value.target !== 'string' || (value.previous !== undefined && typeof value.previous !== 'string')) refuse('unsupported')
      yield value as MoveRecord
    }
  }

  writeMove(record: MoveRecord): Promise<void> { return writeRecord(this.moves, record) }

  async forgetMove(id: string): Promise<void> {
    await unlink(join(this.moves, recordName(id))).catch(error => { if (!missing(error)) throw error })
    await syncDirectory(this.moves)
  }

  async sessionDirectory(path: string): Promise<string> {
    const parts = path.split(sep)
    if (parts.length !== 2 || parts.some(part => !part || part === '.' || part === '..') || parts[0] === JOURNAL_DIRECTORY) refuse('unsupported')
    const absolute = resolve(this.root, path)
    if (relative(this.root, absolute) !== path) refuse('unsupported')
    for (const directory of [dirname(absolute), absolute]) {
      if (!(await lstat(directory)).isDirectory() || await realpath(directory) !== directory) refuse('unsupported')
    }
    return absolute
  }
}
