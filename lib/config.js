import { defaultScratchRoot } from "./scratch.js";
/** Defaults applied when a caller omits a field, or when no schema ran. */
export function resolveConfig(config) {
    return {
        scratchRoot: config?.scratchRoot ?? defaultScratchRoot(),
        scratchPrefix: config?.scratchPrefix ?? 'dsh-session-',
        registerScratchWorkspace: config?.registerScratchWorkspace ?? true,
        maxListedSessions: config?.maxListedSessions ?? 40,
        maxTranscriptTurns: config?.maxTranscriptTurns ?? 20,
        maxMessageChars: config?.maxMessageChars ?? 8_000,
        wakeColdSessions: config?.wakeColdSessions ?? true,
        announceSessionId: config?.announceSessionId ?? true,
    };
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
        version: 1,
        vendor: 'dsh-session-bridge',
        validate(value) {
            const issues = [];
            const raw = (value ?? {});
            const stringField = (key) => {
                const candidate = raw[key];
                if (candidate === undefined || candidate === null)
                    return undefined;
                if (typeof candidate !== 'string' || candidate.trim().length === 0) {
                    issues.push({ message: `${key} must be a non-empty string`, path: [key] });
                    return undefined;
                }
                return candidate;
            };
            const booleanField = (key) => {
                const candidate = raw[key];
                if (candidate === undefined || candidate === null)
                    return undefined;
                if (typeof candidate !== 'boolean') {
                    issues.push({ message: `${key} must be a boolean`, path: [key] });
                    return undefined;
                }
                return candidate;
            };
            const countField = (key, min, max) => {
                const candidate = raw[key];
                if (candidate === undefined || candidate === null)
                    return undefined;
                if (typeof candidate !== 'number' || !Number.isSafeInteger(candidate) || candidate < min || candidate > max) {
                    issues.push({ message: `${key} must be an integer between ${min} and ${max}`, path: [key] });
                    return undefined;
                }
                return candidate;
            };
            const resolved = resolveConfig({
                scratchRoot: stringField('scratchRoot'),
                scratchPrefix: stringField('scratchPrefix'),
                registerScratchWorkspace: booleanField('registerScratchWorkspace'),
                maxListedSessions: countField('maxListedSessions', 1, 500),
                maxTranscriptTurns: countField('maxTranscriptTurns', 1, 500),
                maxMessageChars: countField('maxMessageChars', 1, 200_000),
                wakeColdSessions: booleanField('wakeColdSessions'),
                announceSessionId: booleanField('announceSessionId'),
            });
            if (issues.length > 0)
                return { issues };
            return { value: resolved };
        },
    },
};
