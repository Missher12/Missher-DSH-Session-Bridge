import { lstat, realpath } from 'node:fs/promises';
import { digest, patchLifecycleMethod, REVIEWED_PLACEMENT } from "./session-lifecycle-host.js";
/** Own the journal and Workspace projections for in-package moves. */
export class SessionWorkspaceMoves {
    deps;
    records = new Map();
    placements = new Map();
    ready = false;
    constructor(deps) {
        this.deps = deps;
    }
    get available() { return this.ready; }
    isPending(id) { return this.records.get(id)?.done === false; }
    completedWorkspace(id) {
        const record = this.records.get(id);
        return record?.done ? this.deps.workspace.get(record.target) : undefined;
    }
    *pendingMoves() {
        for (const record of this.records.values())
            if (!record.done)
                yield record;
    }
    async initialize(ctx) {
        const controller = ctx.get('sessionController');
        const expected = this.deps.directoryEvent === 'workspace-root/change'
            ? REVIEWED_PLACEMENT.profileOwner : REVIEWED_PLACEMENT.controllerOwner;
        if (controller.agents === undefined
            || digest(Object.getPrototypeOf(controller.agents).constructor.toString()) !== expected)
            return;
        const { workspace, journal, restoreWith } = this.deps;
        for await (const record of journal.openMoves()) {
            // Attach can be durable even when its completion receipt was interrupted.
            const attached = workspace.requireTable().get(record.target)?.sessionIds.includes(record.id);
            const placement = record.done || attached ? record.target : record.previous;
            if (placement !== undefined)
                this.placements.set(record.id, placement);
            this.records.set(record.id, record);
        }
        const host = workspace.host;
        restoreWith(patchLifecycleMethod(host, 'candidateMatches', original => (id, path) => {
            const placement = this.placements.get(id);
            return placement === undefined ? Reflect.apply(original, host, [id, path]) : workspace.get(placement)?.path === path;
        }, REVIEWED_PLACEMENT.candidateMatches));
        restoreWith(patchLifecycleMethod(host, 'readSessionHeader', original => async (id) => {
            const header = await Reflect.apply(original, host, [id]);
            const placement = this.placements.get(id);
            const cwd = placement === undefined ? undefined : workspace.get(placement)?.path;
            return cwd === undefined ? header : { ...header, cwd };
        }, REVIEWED_PLACEMENT.readSessionHeader));
        this.ready = true;
    }
    async forget(id) {
        if (!this.ready || !this.records.has(id))
            return;
        await this.deps.journal.forgetMove(id);
        this.records.delete(id);
        this.placements.delete(id);
    }
    async complete(id, targetId) {
        const handle = await this.deps.openWriter(id).catch(error => {
            if (error instanceof Error && error.name === 'SessionPersistenceNotFoundError')
                throw new Error('session/move-not-found');
            throw error;
        });
        try {
            await this.deps.assertIdle(id);
            await this.deps.workspace.enqueueOperation(async () => {
                const target = this.deps.workspace.get(targetId);
                const valid = target && await realpath(target.path)
                    .then(async (path) => path === target.path && (await lstat(path)).isDirectory()).catch(() => false);
                if (!target || !valid)
                    throw new Error('session/move-target-missing');
                const previous = this.placements.get(id);
                const record = { version: 1, id, target: targetId, previous, done: false };
                try {
                    await this.deps.journal.writeMove(record);
                    this.records.set(id, record);
                    const { events } = await handle.read();
                    // A move is durable only when the active Host projection can replay it.
                    // On retry an already flushed event must not be appended twice.
                    const type = this.deps.directoryEvent;
                    const change = events.findLast(event => event.type === type);
                    if ((change?.data?.cwd ?? handle.header.cwd) !== target.path) {
                        await handle.append([{ type, seq: events.length, time: Date.now(), data: { cwd: target.path } }]);
                        await handle.flush();
                    }
                    const source = this.deps.workspace.list().find(entity => this.deps.workspace.requireTable().get(entity.id)?.sessionIds.includes(id));
                    if (source?.id !== targetId)
                        await source?.detachSession(id);
                    this.placements.set(id, targetId);
                    try {
                        await target.attachSession(id);
                    }
                    catch (error) {
                        if (!this.deps.workspace.requireTable().get(targetId)?.sessionIds.includes(id)) {
                            if (previous === undefined)
                                this.placements.delete(id);
                            else
                                this.placements.set(id, previous);
                            // Preserve the old sidebar row when target accounting fails. The
                            // durable intent lets a retry finish without duplicating events.
                            await source?.attachSession(id);
                        }
                        throw error;
                    }
                    const completed = { ...record, done: true };
                    await this.deps.journal.writeMove(completed);
                    this.records.set(id, completed);
                }
                catch (error) {
                    throw new Error('session/move-cleanup-pending', { cause: error });
                }
            });
        }
        finally {
            await handle.close();
        }
    }
}
