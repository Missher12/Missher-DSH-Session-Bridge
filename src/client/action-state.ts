/** One client action's synchronous snapshot and lifetime. */
export function createActionState<T>(initial: T) {
  const listeners = new Set<() => void>()
  let state = initial
  let disposed = false
  return {
    getSnapshot: () => state,
    isDisposed: () => disposed,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    publish(next: T) {
      if (disposed) return
      state = next
      for (const listener of listeners) listener()
    },
    dispose() {
      disposed = true
      listeners.clear()
      state = initial
    },
  }
}
