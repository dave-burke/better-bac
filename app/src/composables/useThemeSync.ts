import { watch } from 'vue'
import { useTheme } from 'vuetify'

import { useDomainStore } from '../stores/domain'

/**
 * Keep Vuetify's active theme aligned with the persisted appearance
 * preference. Unknown theme names are ignored so a stored theme that is not
 * registered yet does not break startup.
 */
export function useThemeSync() {
  const theme = useTheme()
  const domain = useDomainStore()

  watch(
    () => domain.prefs.theme,
    (name) => {
      if (name === 'system' || theme.themes.value[name]) {
        void theme.change(name)
      }
    },
    { immediate: true },
  )

  return theme
}
