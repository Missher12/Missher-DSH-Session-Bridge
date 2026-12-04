import { defaultScratchRoot } from './scratch.ts'

/** User-tunable bridge policy. */
export interface Config {
  /** Parent directory scratch workspaces are minted under. @default '/tmp' on POSIX, the platform temp directory on Windows */
  scratchRoot?: string
  /** Name prefix `mkdtemp` extends with six random characters. @default 'dsh-session-' */
  scratchPrefix?: string
  /** Register each scratch directory as a durable Workspace so it appears in the sidebar. @default true */
  registerScratchWorkspace?: boolean
  /** Maximum sessions `session_list` returns in one call. @default 40 */
  maxListedSessions?: number
  /** Maximum conversation turns `session_read` retains, newest kept. @default 20 */
  maxTranscriptTurns?: number
  /** Maximum characters `session_send` and `/bridge` accept in one body. @default 8000 */
  maxMessageChars?: number
  /** Resume a cold receiving session so it can take the message. @default true */
  wakeColdSessions?: boolean
  /** Tell each session its own id and the cross-session tools in the system prompt. @default true */
  announceSessionId?: boolean
}

/** Fully resolved, defaulted bridge policy. */
export type ResolvedConfig = Required<Config>

/** Defaults applied when a caller omits a field, or when no schema ran. */
export function resolveConfig(config: Config | undefined): ResolvedConfig {
  return {
    scratchRoot: config?.scratchRoot ?? defaultScratchRoot(),
    scratchPrefix: config?.scratchPrefix ?? 'dsh-session-',
    registerScratchWorkspace: config?.registerScratchWorkspace ?? true,
    maxListedSessions: config?.maxListedSessions ?? 40,
    maxTranscriptTurns: config?.maxTranscriptTurns ?? 20,
    maxMessageChars: config?.maxMessageChars ?? 8_000,
    wakeColdSessions: config?.wakeColdSessions ?? true,
    announceSessionId: config?.announceSessionId ?? true,
  }
}

/** One Standard Schema issue. */
interface SchemaIssue {
  readonly message: string
  readonly path?: readonly (string | number)[]
}

/**
 * The plugin's configuration schema, written directly against the
 * [Standard Schema](https://standardschema.dev) v1 interface.
 *
 * Cordis validates a plugin's exported `Config` through that interface, which
 * is why a plain object is rejected while a real schema is accepted. Declaring
 * it by hand — instead of depending on Schemastery — is what lets this plugin
 * ship with zero runtime dependencies. Validation deliberately only
 * type-checks and bounds: every field has a safe default, so a partially
 * specified row still loads.
 */
export const Config = {
  '~standard': {
    version: 1 as const,
    vendor: 'dsh-session-bridge',
    validate(value: unknown): { readonly value: ResolvedConfig } | { readonly issues: readonly SchemaIssue[] } {
      const issues: SchemaIssue[] = []
      const raw = (value ?? {}) as Record<string, unknown>

      const stringField = (key: keyof Config): string | undefined => {
        const candidate = raw[key]
        if (candidate === undefined || candidate === null) return undefined
        if (typeof candidate !== 'string' || candidate.trim().length === 0) {
          issues.push({ message: `${key} must be a non-empty string`, path: [key] })
          return undefined
        }
        return candidate
      }
      const booleanField = (key: keyof Config): boolean | undefined => {
        const candidate = raw[key]
        if (candidate === undefined || candidate === null) return undefined
        if (typeof candidate !== 'boolean') {
          issues.push({ message: `${key} must be a boolean`, path: [key] })
          return undefined
        }
        return candidate
      }
      const countField = (key: keyof Config, min: number, max: number): number | undefined => {
        const candidate = raw[key]
        if (candidate === undefined || candidate === null) return undefined
        if (typeof candidate !== 'number' || !Number.isSafeInteger(candidate) || candidate < min || candidate > max) {
          issues.push({ message: `${key} must be an integer between ${min} and ${max}`, path: [key] })
          return undefined
        }
        return candidate
      }

      const resolved = resolveConfig({
        scratchRoot: stringField('scratchRoot'),
        scratchPrefix: stringField('scratchPrefix'),
        registerScratchWorkspace: booleanField('registerScratchWorkspace'),
        maxListedSessions: countField('maxListedSessions', 1, 500),
        maxTranscriptTurns: countField('maxTranscriptTurns', 1, 500),
        maxMessageChars: countField('maxMessageChars', 1, 200_000),
        wakeColdSessions: booleanField('wakeColdSessions'),
        announceSessionId: booleanField('announceSessionId'),
      })
      if (issues.length > 0) return { issues }
      return { value: resolved }
    },
  },
}
