import { inject, onScopeDispose, type ComputedRef, type InjectionKey } from 'vue'

/** A view-contributed action shown in the shared app-bar overflow menu. */
export interface OverflowMenuItem {
  id: string
  title: string
  disabled?: boolean
  onSelect: () => void
}

export interface OverflowMenuRegistry {
  register: (items: ComputedRef<OverflowMenuItem[]>) => () => void
}

export const overflowMenuRegistryKey: InjectionKey<OverflowMenuRegistry> =
  Symbol('overflowMenuRegistry')

/**
 * Register route-scoped overflow-menu items for the lifetime of the calling
 * component. App.vue owns the menu; the view keeps its dialogs and handlers.
 */
export function useOverflowMenu(items: ComputedRef<OverflowMenuItem[]>) {
  const registry = inject(overflowMenuRegistryKey, null)
  if (!registry) {
    return
  }

  const unregister = registry.register(items)
  onScopeDispose(unregister)
}
