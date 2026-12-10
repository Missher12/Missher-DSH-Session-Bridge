/** Build a registry-ready definition that renders its canonical value as compact JSON. */
export function tool(definition) {
    const { presentationMeta } = definition;
    return {
        name: definition.name,
        description: definition.description,
        parameters: definition.parameters,
        output: {
            schema: definition.output,
            render: (_args, value) => [{ type: 'text', text: renderValue(value) }],
            ...(presentationMeta && {
                presentationMeta: (_args, value) => presentationMeta(value),
            }),
        },
        execute: (args, exec) => definition.execute(asRecord(args), exec),
    };
}
/** Render one canonical value for the model: pretty JSON, bounded. */
function renderValue(value) {
    const text = JSON.stringify(value, null, 2);
    return text.length > 60_000 ? `${text.slice(0, 60_000)}\n… (truncated)` : text;
}
/** Narrow decoded tool arguments to a record. */
function asRecord(args) {
    return args !== null && typeof args === 'object' ? args : {};
}
/** Require one non-empty string argument. */
export function requireString(args, key) {
    const value = args[key];
    if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(`invalid arguments: "${key}" must be a non-empty string`);
    }
    return value;
}
/** Read one optional positive integer argument, clamped to a bound. */
export function optionalCount(args, key, fallback, max) {
    const value = args[key];
    if (value === undefined || value === null)
        return fallback;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
        throw new Error(`invalid arguments: "${key}" must be a positive number`);
    }
    return Math.min(Math.floor(value), max);
}
/** Read one optional boolean argument. */
export function optionalBoolean(args, key, fallback) {
    const value = args[key];
    if (value === undefined || value === null)
        return fallback;
    if (typeof value !== 'boolean')
        throw new Error(`invalid arguments: "${key}" must be a boolean`);
    return value;
}
/** Read one optional string argument. */
export function optionalString(args, key) {
    const value = args[key];
    if (value === undefined || value === null || value === '')
        return undefined;
    if (typeof value !== 'string')
        throw new Error(`invalid arguments: "${key}" must be a string`);
    return value;
}
/** Read one optional enum argument. */
export function optionalEnum(args, key, allowed, fallback) {
    const value = args[key];
    if (value === undefined || value === null)
        return fallback;
    if (typeof value !== 'string' || !allowed.includes(value)) {
        throw new Error(`invalid arguments: "${key}" must be one of ${allowed.join(', ')}`);
    }
    return value;
}
/** Recover the exact calling Agent, which every bridge tool requires. */
export function callerOf(exec, toolName) {
    if (exec.agent === undefined) {
        throw new Error(`${toolName} requires a calling session; it is only available to a live Agent`);
    }
    return exec.agent;
}
