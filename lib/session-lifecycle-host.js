/** Admit only the lifecycle service implementations covered by the compatibility checks. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
// These private seams are deliberately narrower than Bridge's other features.
// Compare the raw prototype, not Cordis's traced `service.constructor` wrapper.
const REVIEWED = {
    sessionPersistence: '3b266ac3f592216e5967eedce615630e07024c68637fe9f86ba152419805c3f7',
    workspaceRegistry: '0f77c69b0ba7304ca545382ff28a54223b676ae3b11dd7f98931be92fd070c09',
    sessionProjectionCache: 'd2be1d374a7320e09e837ea912a40aadf4e34e532f7b3e7826ab994948b5a83b',
    sessionQuery: '442848396e7bcd64362ce13ee0322bb2c38ca8153d73ead968c806c67c98eb58',
};
export const REVIEWED_PLACEMENT = {
    controllerOwner: '7c5074f7b7c455ec7c0903f43cbb37381190b7bd554bccbff74296a3e329a6e7',
    candidateMatches: 'b5d795301ea6097279d6823691924c40bb491efc042237708199a60da268a375',
    readSessionHeader: '041207d502053392281e4e21775f42b1458acec9cfe2df00667576b92abd53d3',
};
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
};
/** Refusals are stable across HTTP and the native adapter verification. */
export function refuse(reason) { throw new Error(`session/delete-${reason}`); }
export function missing(error) { return error?.code === 'ENOENT'; }
export const digest = (value) => createHash('sha256').update(value).digest('hex');
/** Do not advertise the known 0.1.0 controller while the safe adapter is absent. */
export function hasLegacyDeletion(controller) {
    return ['deleteSession', 'deleteArchivedSession'].some(key => {
        const value = Object.getOwnPropertyDescriptor(controller, key)?.value;
        return typeof value === 'function' && digest(value.toString()) === LEGACY[key];
    });
}
export function admitLifecycleHost(ctx) {
    const storage = ctx.get('sessionPersistence');
    const legacy = storage !== undefined
        && digest(Object.getPrototypeOf(storage).constructor.toString()) === LEGACY.sessionPersistence;
    for (const [name, fingerprint] of Object.entries(REVIEWED)) {
        const service = ctx.get(name);
        if (name === 'sessionProjectionCache' && service === undefined)
            continue;
        const expected = legacy && (name === 'sessionPersistence' || name === 'workspaceRegistry') ? LEGACY[name] : fingerprint;
        if (service === undefined || digest(Object.getPrototypeOf(service).constructor.toString()) !== expected)
            refuse('unsupported');
    }
    return {
        legacy,
        persistence: storage,
        workspace: ctx.get('workspaceRegistry'),
        query: ctx.get('sessionQuery'),
        cache: ctx.get('sessionProjectionCache'),
        agents: ctx.get('agents'),
    };
}
export async function supportsBundledMovement(ctx) {
    const profile = ctx.get('profileContext');
    if (typeof profile?.installAnchor !== 'string')
        refuse('unsupported');
    const host = JSON.parse(await readFile(profile.installAnchor, 'utf8'));
    const supportsMove = host.version === '0.2.2-rc.4' || host.version === '0.2.2-rc.5';
    if (!supportsMove && host.version !== '0.2.2-rc.3')
        refuse('unsupported');
    return supportsMove;
}
/** Preserve the caller's traced `this`; never bind registry methods to our scope. */
export function patchLifecycleMethod(target, key, wrap, reviewedWrapper) {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    // Only the exact reviewed lifecycle wrappers may be layered. Unknown
    // extensions and another Bridge adapter still refuse, without replacing them.
    if (previous !== undefined && (reviewedWrapper === undefined || typeof previous.value !== 'function'
        || digest(previous.value.toString()) !== reviewedWrapper))
        refuse('unsupported');
    let owner = target;
    let descriptor = previous;
    while (descriptor === undefined && (owner = Object.getPrototypeOf(owner)) !== null) {
        descriptor = Object.getOwnPropertyDescriptor(owner, key);
    }
    if (typeof descriptor?.value !== 'function')
        refuse('unsupported');
    const value = wrap(descriptor.value);
    Object.defineProperty(target, key, { configurable: true, writable: true, enumerable: previous?.enumerable ?? false, value });
    return () => {
        if (Object.getOwnPropertyDescriptor(target, key)?.value !== value)
            return;
        if (previous !== undefined)
            Object.defineProperty(target, key, previous);
        else
            Reflect.deleteProperty(target, key);
    };
}
