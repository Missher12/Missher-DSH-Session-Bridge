import type { CommandInvocationLike, CommandResultLike, HostContext } from './dsh.ts';
export declare function cleanScratch(ctx: HostContext, configuredRoot: string, invocation: CommandInvocationLike): Promise<CommandResultLike>;
