import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { workspaceRegistryOf } from "./dsh.js";
import { captureMembership } from "./scratch-unregister.js";
import { identity, inspectScratch, scope } from "./scratch-clean-plan.js";
// A session may resume with a new Agent object. Keep its latest reviewed
// scope across retries, without sharing confirmations between plugin instances.
const sidebarPreviews = new WeakMap();
function errorText(error) {
    return error instanceof Error ? error.message : String(error);
}
// Claim the name by rename, then verify the object that actually moved. Recursive
// removal never resolves the original name again, even if someone recreates it.
async function deleteReviewedDirectory(path, expected, signal) {
    const staging = await mkdtemp(join(dirname(path), '.scratch-clean-'));
    const held = join(staging, 'reviewed');
    let moved = false;
    try {
        if (await identity(path) !== expected)
            throw new Error('Directory changed; files kept');
        signal.throwIfAborted();
        await rename(path, held);
        moved = true;
        if (await identity(held) !== expected)
            throw new Error('Directory changed during rename');
        if (signal.aborted) {
            // Reserve the original name without replacing anyone's new file. If
            // either step fails, the catch reports the private recovery location.
            await mkdir(path, { mode: 0o700 });
            await rename(held, path);
            moved = false;
            signal.throwIfAborted();
        }
        // Finish a recursive removal already in flight before starting another.
        await rm(held, { recursive: true });
        moved = false;
    }
    catch (error) {
        if (moved)
            throw new Error(`${errorText(error)}. Retained contents: ${held}`);
        throw error;
    }
    finally {
        if (!moved)
            await rmdir(staging);
    }
}
export async function cleanScratch(ctx, configuredRoot, invocation) {
    const registry = workspaceRegistryOf(ctx);
    if (!registry)
        return { kind: 'error', text: 'This Host exposes no workspace registry.' };
    const { signal } = invocation;
    const input = invocation.rawInput.trim().toLowerCase();
    const files = /^files(?:\s|$)/u.test(input);
    let removed = 0;
    const problems = [];
    try {
        signal.throwIfAborted();
        const caller = invocation.agent?.id;
        let previews = sidebarPreviews.get(ctx);
        if (!previews) {
            previews = new Map();
            sidebarPreviews.set(ctx, previews);
        }
        // A direct yes still works without a preview. While a preview is in
        // flight, an empty selection blocks yes until this caller sees the plan.
        const reviewed = input === 'yes' ? previews.get(caller) : undefined;
        const pending = !files && !reviewed ? new Set() : undefined;
        if (pending)
            previews.set(caller, pending);
        let changed = false;
        const { unchanged, unregister } = captureMembership(registry);
        const root = await realpath(resolve(configuredRoot));
        const { snapshot, inspect } = inspectScratch(ctx, registry, root, files, invocation);
        const initial = await snapshot();
        const plan = [];
        for (const workspace of initial.owners) {
            signal.throwIfAborted();
            const target = await inspect(workspace, initial);
            if (!target)
                continue;
            // A new blank member can already look idle by the time list() returns.
            if (unchanged(workspace))
                plan.push(target);
            else
                changed = true;
        }
        signal.throwIfAborted();
        // A slower, older request must not replace a more recent preview.
        if (pending && input !== 'yes' && previews.get(caller) === pending) {
            previews.set(caller, new Set(plan.map(scope)));
        }
        // A direct yes temporarily blocks concurrent retries. Only release that
        // guard after a clean pass. A race requires a fresh, explicit review.
        const finishDirect = () => {
            if (pending && input === 'yes' && !changed && previews.get(caller) === pending)
                previews.delete(caller);
        };
        if (!plan.length) {
            finishDirect();
            return { kind: 'success', text: files ? 'No unused scratch directories with confirmed paths to delete.' : 'No unused scratch projects to remove.' };
        }
        const lines = plan.map(target => {
            const count = target.sessions.length;
            const held = count === 0 ? '' : `  (${count} blank session${count === 1 ? '' : 's'})`;
            return `  ${JSON.stringify(target.title)}  →  ${JSON.stringify(target.path)}${held}`;
        });
        if (files) {
            const code = createHash('sha256').update(JSON.stringify(plan.map(scope).sort())).digest('hex').slice(0, 16);
            if (input !== `files ${code}`)
                return { kind: 'success', text: [
                        ...(input === 'files' ? [] : ['Confirmation did not match. No changes made.']),
                        'Review these directories for permanent deletion, including all files inside:', ...lines,
                        `Run /scratch-clean files ${code} to confirm this exact plan.`,
                    ].join('\n') };
        }
        else if (input !== 'yes') {
            return { kind: 'success', text: [
                    `${plan.length} unused scratch project(s) would be removed:`, ...lines,
                    'Run /scratch-clean yes to remove these projects from the sidebar and keep their files.',
                    'Run /scratch-clean files to preview permanent folder deletion.',
                ].join('\n') };
        }
        for (const target of plan) {
            signal.throwIfAborted();
            let unregistered = false;
            try {
                if (reviewed && !reviewed.has(scope(target)))
                    throw new Error('Workspace changed since preview. Workspace kept. Run /scratch-clean to review again.');
                const state = await snapshot();
                const workspace = registry.get(target.id);
                const current = workspace && await inspect(workspace, state);
                if (!current || scope(current) !== scope(target) || await realpath(configuredRoot) !== root)
                    throw new Error('Workspace or activity changed');
                signal.throwIfAborted();
                if (!await unregister(target.id, signal))
                    throw new Error('Workspace was already unregistered');
                unregistered = true;
                if (target.directory) {
                    signal.throwIfAborted();
                    const remaining = await snapshot();
                    if (registry.get(target.id))
                        throw new Error('Workspace was registered again');
                    const checked = await inspect({ ...target, sessionIds: target.members }, remaining);
                    if (!checked || scope(checked) !== scope(target) || await realpath(configuredRoot) !== root)
                        throw new Error('Directory, registration or activity changed; files kept');
                    await deleteReviewedDirectory(target.path, target.directory, signal);
                }
                removed++;
            }
            catch (error) {
                const retained = registry.get(target.id);
                if (retained && !unchanged(retained))
                    changed = true;
                problems.push(`${target.path}${unregistered ? ' (removed from sidebar)' : ''}: ${errorText(error)}`);
            }
        }
        finishDirect();
    }
    catch (error) {
        problems.push(errorText(error));
    }
    const summary = files ? `Deleted ${removed} scratch folder(s) and removed their workspaces.`
        : `Removed ${removed} scratch project(s) from the sidebar. Files kept.`;
    return { kind: problems.length ? 'error' : 'success', text: [summary, ...problems].join('\n') };
}
