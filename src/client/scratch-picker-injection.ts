import type { ClientContextLike } from './context.js'
import type { ScratchPickerInjected } from './ScratchWorkspacePicker.js'
import { SCRATCH_PATH, scratchWorkspace } from '../scratch-wire.js'
import type { ScratchResult } from '../scratch-wire.js'

/** Call the plugin's browser JSON route through the authenticated /api carrier. */
export function scratchPickerInjected(ctx: ClientContextLike): ScratchPickerInjected {
  return {
    createWorkspace: input => ctx.workspaces.create(input),
    pickDirectory: () => ctx.uiWorkspace.pickDirectory(),
    findScratchWorkspace: async (signal) => {
      const response = await fetch(SCRATCH_PATH.slice(1), { credentials: 'same-origin', cache: 'no-store', signal })
      if (!response.ok) throw new Error(`scratch lookup failed: HTTP ${response.status}`)
      const result: ScratchResult<unknown> = await response.json()
      if (!result.ok) throw new Error(result.error.message)
      return result.value === null ? null : scratchWorkspace(result.value).workspaceId
    },
    startScratchSession: async (title) => {
      const response = await fetch(SCRATCH_PATH.slice(1), {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }),
      })
      if (!response.ok) throw new Error(`scratch request failed: HTTP ${response.status}`)
      const result: ScratchResult<unknown> = await response.json()
      if (!result.ok) throw new Error(result.error.message)
      const workspace = scratchWorkspace(result.value)
      // The store's idempotent create adopts the canonical registration and
      // commits its local projection before the owner's onPick reads it.
      return await ctx.workspaces.create({ path: workspace.path })
    },
  }
}
