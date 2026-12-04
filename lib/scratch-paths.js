import { join, resolve } from 'node:path';
export const FIXED_SCRATCH_NAME = 'dsh-scratch';
export function fixedScratchPath(root) {
    return join(resolve(root), FIXED_SCRATCH_NAME);
}
