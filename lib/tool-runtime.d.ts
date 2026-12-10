import type { ToolDefinitionLike, ToolExecutionLike } from './dsh.ts';
/** One declared tool parameter, in the JSON Schema subset the Host accepts. */
export interface SchemaNode {
    readonly type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';
    readonly description?: string;
    readonly enum?: readonly string[];
    readonly items?: SchemaNode;
    readonly properties?: Readonly<Record<string, SchemaNode>>;
    readonly required?: readonly string[];
}
/** Build a registry-ready definition that renders its canonical value as compact JSON. */
export declare function tool<Value>(definition: {
    readonly name: string;
    readonly description: string;
    readonly parameters: SchemaNode;
    readonly output: SchemaNode;
    readonly presentationMeta?: (value: Value) => Readonly<Record<string, unknown>>;
    readonly execute: (args: Record<string, unknown>, exec: ToolExecutionLike) => Promise<Value>;
}): ToolDefinitionLike;
/** Require one non-empty string argument. */
export declare function requireString(args: Record<string, unknown>, key: string): string;
/** Read one optional positive integer argument, clamped to a bound. */
export declare function optionalCount(args: Record<string, unknown>, key: string, fallback: number, max: number): number;
/** Read one optional boolean argument. */
export declare function optionalBoolean(args: Record<string, unknown>, key: string, fallback: boolean): boolean;
/** Read one optional string argument. */
export declare function optionalString(args: Record<string, unknown>, key: string): string | undefined;
/** Read one optional enum argument. */
export declare function optionalEnum<T extends string>(args: Record<string, unknown>, key: string, allowed: readonly T[], fallback: T): T;
/** Recover the exact calling Agent, which every bridge tool requires. */
export declare function callerOf(exec: ToolExecutionLike, toolName: string): NonNullable<ToolExecutionLike['agent']>;
