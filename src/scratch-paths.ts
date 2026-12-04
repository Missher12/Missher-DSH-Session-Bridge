import { join, resolve } from 'node:path'

export const FIXED_SCRATCH_NAME = 'dsh-scratch'

export function fixedScratchPath(root: string): string {
  return join(resolve(root), FIXED_SCRATCH_NAME)
}
