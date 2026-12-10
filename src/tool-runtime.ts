import type { ToolDefinitionLike, ToolExecutionLike } from './dsh.ts'

/** One declared tool parameter, in the JSON Schema subset the Host accepts. */
export interface SchemaNode {
  readonly type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null'
  readonly description?: string
  readonly enum?: readonly string[]
  readonly items?: SchemaNode
  readonly properties?: Readonly<Record<string, SchemaNode>>
  readonly required?: readonly string[]
}

/** Build a registry-ready definition that renders its canonical value as compact JSON. */
export function tool<Value>(definition: {
  readonly name: string
  readonly description: string
  readonly parameters: SchemaNode
  readonly output: SchemaNode
  readonly presentationMeta?: (value: Value) => Readonly<Record<string, unknown>>
  readonly execute: (args: Record<string, unknown>, exec: ToolExecutionLike) => Promise<Value>
}): ToolDefinitionLike {
  const { presentationMeta } = definition
  return {
    name: definition.name,
    description: definition.description,
    parameters: definition.parameters,
    output: {
      schema: definition.output,
      render: (_args, value) => [{ type: 'text', text: renderValue(value) }],
      ...(presentationMeta && {
        presentationMeta: (_args: unknown, value: unknown) => presentationMeta(value as Value),
      }),
    },
    execute: (args, exec) => definition.execute(asRecord(args), exec),
  }
}

/** Render one canonical value for the model: pretty JSON, bounded. */
function renderValue(value: unknown): string {
  const text = JSON.stringify(value, null, 2)
  return text.length > 60_000 ? `${text.slice(0, 60_000)}\n… (truncated)` : text
}

/** Narrow decoded tool arguments to a record. */
function asRecord(args: unknown): Record<string, unknown> {
  return args !== null && typeof args === 'object' ? args as Record<string, unknown> : {}
}

/** Require one non-empty string argument. */
export function requireString(args: Record<string, unknown>, key: string): string {
  const value = args[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`invalid arguments: "${key}" must be a non-empty string`)
  }
  return value
}

/** Read one optional positive integer argument, clamped to a bound. */
export function optionalCount(args: Record<string, unknown>, key: string, fallback: number, max: number): number {
  const value = args[key]
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
    throw new Error(`invalid arguments: "${key}" must be a positive number`)
  }
  return Math.min(Math.floor(value), max)
}

/** Read one optional boolean argument. */
export function optionalBoolean(args: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = args[key]
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'boolean') throw new Error(`invalid arguments: "${key}" must be a boolean`)
  return value
}

/** Read one optional string argument. */
export function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key]
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') throw new Error(`invalid arguments: "${key}" must be a string`)
  return value
}

/** Read one optional enum argument. */
export function optionalEnum<T extends string>(
  args: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = args[key]
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new Error(`invalid arguments: "${key}" must be one of ${allowed.join(', ')}`)
  }
  return value as T
}

/** Recover the exact calling Agent, which every bridge tool requires. */
export function callerOf(exec: ToolExecutionLike, toolName: string): NonNullable<ToolExecutionLike['agent']> {
  if (exec.agent === undefined) {
    throw new Error(`${toolName} requires a calling session; it is only available to a live Agent`)
  }
  return exec.agent
}
